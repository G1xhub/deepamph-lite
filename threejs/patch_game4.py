# One-off patcher for game.ts (part 4 of the content port).
import io

p = 'src/game.ts'
s = io.open(p, encoding='utf-8').read()
applied = []

def rep(old, new, tag):
    global s
    if old in s:
        s = s.replace(old, new, 1)
        applied.append(tag)
    else:
        applied.append('MISS: ' + tag)

anchor = "  // ------------------------------------------------------------------ combat & xp"
methods = """  // ------------------------------------------------- content: quests & achievements
  private tradeNpcIndex = 0;

  private activeQuests(): { def: QuestDef; progress: number; done: boolean }[] {
    const out: { def: QuestDef; progress: number; done: boolean }[] = [];
    for (const def of TUTORIAL_QUESTS) {
      const done = this.questState.done.includes(def.id);
      out.push({ def, progress: this.questState.progress[def.id] ?? 0, done });
    }
    for (const def of [...EXPLORATION_QUESTS, ...BOUNTY_QUESTS]) {
      const done = this.questState.done.includes(def.id);
      out.push({ def, progress: this.questState.progress[def.id] ?? 0, done });
    }
    return out;
  }

  private questData() {
    const quests = this.activeQuests();
    const achievements = ACHIEVEMENTS.map(def => ({ def, unlocked: this.achievements.has(def.id) }));
    return { quests, achievements, stats: this.stats };
  }

  private progressQuest(type: string, targetId: number | string | undefined, n: number): void {
    const all = [...TUTORIAL_QUESTS, ...EXPLORATION_QUESTS, ...BOUNTY_QUESTS];
    for (const def of all) {
      if (def.type !== type) continue;
      if (def.targetId !== undefined && def.targetId !== targetId) continue;
      if (this.questState.done.includes(def.id)) continue;
      // tutorial chain: only the first undone tutorial quest is active
      if (TUTORIAL_QUESTS.includes(def)) {
        const firstUndone = TUTORIAL_QUESTS.find(q => !this.questState.done.includes(q.id));
        if (firstUndone && firstUndone.id !== def.id) continue;
      }
      const pr = (this.questState.progress[def.id] ?? 0) + n;
      this.questState.progress[def.id] = pr;
      if (pr >= def.count) {
        this.questState.done.push(def.id);
        this.addXp(50);
        this.player.shards += def.shards;
        if (def.items) for (const it of def.items) addItemSafe(this.player.inventory, it.id, it.count);
        playSound('levelup');
        this.ui.toast(`Quest complete: ${def.title} (\\u25c6${def.shards})`, 'gold');
        this.uiRefresh = 1000;
      } else {
        this.uiRefresh = 1000;
      }
    }
  }

  private checkAchievements(): void {
    const p = this.player;
    for (const def of ACHIEVEMENTS) {
      if (this.achievements.has(def.id)) continue;
      let ok = false;
      switch (def.type) {
        case 'gather': ok = (this.stats.gathered[def.targetId ?? 0] ?? 0) >= def.count; break;
        case 'craft': ok = this.stats.crafted >= def.count; break;
        case 'build': ok = this.stats.built >= def.count; break;
        case 'kill': ok = this.stats.kills >= def.count; break;
        case 'boss': ok = this.stats.bossesKilled >= def.count; break;
        case 'level': ok = p.level >= def.count; break;
        case 'biome': ok = this.stats.biomes.length >= def.count; break;
        case 'item': ok = countItemSafe(p.inventory, def.targetId ?? 0) >= def.count; break;
      }
      if (ok) {
        this.achievements.add(def.id);
        p.shards += def.shards;
        if (def.items) for (const it of def.items) addItemSafe(p.inventory, it.id, it.count);
        this.ui.toast(`Achievement: ${def.name} (\\u25c6${def.shards})`, 'gold');
        playSound('levelup');
        this.uiRefresh = 1000;
      }
    }
  }

  private onGathered(id: number, n: number): void {
    this.stats.gathered[id] = (this.stats.gathered[id] ?? 0) + n;
    this.progressQuest('gather', id, n);
    this.checkAchievements();
  }

  private onPlaced(blockId: number, tx: number, ty: number): void {
    this.stats.built++;
    this.progressQuest('build', blockId, 1);
    this.checkAchievements();
    // boss summoning (original behavior)
    if (this.bossSys.bosses.length === 0) {
      if (blockId === B.CRYSTAL && ty > this.world.h * 0.6) {
        this.bossSys.spawn('cave_guardian', tx, ty - 1);
        this.ui.toast('BOSS: Cave Guardian has awakened!', 'red');
        playSound('death');
      } else if (blockId === B.GLOW_TULIP && ty < this.world.h * 0.3) {
        this.bossSys.spawn('forest_king', tx, ty - 1);
        this.ui.toast('BOSS: The Forest King has awakened!', 'red');
        playSound('death');
      }
    }
  }

  private killBoss(boss: Boss): void {
    this.bossSys.remove(boss);
    const stats = BOSS_STATS[boss.type];
    this.addXp(500);
    for (const l of stats.loot) {
      addItemSafe(this.player.inventory, l.id, l.count);
      this.floatTextAtWorld(boss.x + 1.5, boss.y, `+${l.count} ${itemName(l.id)}`, '#ffd700');
    }
    this.stats.bossesKilled++;
    this.progressQuest('boss', undefined, 1);
    this.checkAchievements();
    this.ui.toast(`${stats.name} defeated!`, 'gold');
    this.particles.burst(boss.x + 1.5, boss.y + 1.5, '#ffd700', 30, 0.6);
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------- farming
  private hoeUsed(tx: number, ty: number): boolean {
    const t = this.world.getSafe(tx, ty);
    if (t !== B.GRASS && t !== B.DIRT) return false;
    this.world.set(tx, ty, B.FARMLAND);
    return true;
  }

  private plantSeed(tx: number, ty: number, seedId: number): boolean {
    if (this.world.getSafe(tx, ty) !== B.AIR) return false;
    if (this.world.getSafe(tx, ty + 1) !== B.FARMLAND) return false;
    if (this.crops.some(c => c.x === tx && c.y === ty)) return false;
    const type = seedId === B.WHEAT_SEEDS ? B.WHEAT : seedId === B.CARROT_SEEDS ? B.CARROT : B.POTATO;
    this.crops.push({ x: tx, y: ty, type, stage: 0, timer: 0 });
    return true;
  }

  private harvestCrop(tx: number, ty: number): boolean {
    const idx = this.crops.findIndex(c => c.x === tx && c.y === ty);
    if (idx < 0) return false;
    const c = this.crops[idx];
    if (c.stage < 3) return false;
    const def = CROP_DEFS[c.type];
    const yieldN = 1 + Math.floor(Math.random() * 2);
    addItemSafe(this.player.inventory, def.item, yieldN);
    addItemSafe(this.player.inventory, def.seeds, 1 + Math.floor(Math.random() * 2));
    this.crops.splice(idx, 1);
    this.floatTextAtWorld(tx + 0.5, ty, `+${yieldN} ${def.name}`, '#ffd700');
    this.onGathered(def.item, yieldN);
    return true;
  }

  // ------------------------------------------------- fishing
  private updateFishing(): void {
    const p = this.player;
    const rod = p.inventory[p.selectedSlot];
    const targetWater = this.interaction.targetBlock === B.WATER;
    const canFish = !!rod && rod.id === B.FISHING_ROD && targetWater;
    if (canFish && !this.fishing) {
      this.fishing = { timer: 0, duration: 180 + Math.floor(Math.random() * 120) };
    } else if (!canFish && this.fishing) {
      this.fishing = null;
    } else if (this.fishing) {
      this.fishing.timer++;
      if (this.fishing.timer >= this.fishing.duration) {
        const roll = Math.random();
        let acc = 0;
        for (const f of FISH_TABLE) {
          acc += f.chance;
          if (roll <= acc) {
            addItemSafe(p.inventory, f.id, 1);
            this.floatTextAtWorld(p.x + 0.75, p.y - 0.5, `Caught: ${f.name}`, '#7ec8ff');
            this.onGathered(f.id, 1);
            break;
          }
        }
        playSound('craft');
        this.fishing = null;
      }
    }
  }

  // ------------------------------------------------- spells
  private castSpell(): void {
    const p = this.player;
    if (this.dead || this.ui.anyWindowOpen()) return;
    if (p.spellCooldown > 0) return;
    const spell = SPELLS[p.spellIndex];
    if (p.mana < spell.mana) {
      this.ui.toast('Not enough mana', 'red');
      return;
    }
    p.mana -= spell.mana;
    p.spellCooldown = spell.cd;
    if (spell.id === 'heal') {
      p.health = Math.min(p.maxHealth, p.health + (spell.heal ?? 30));
      this.floatTextAtWorld(p.x + 0.75, p.y, `+${spell.heal} HP`, '#69f0ae');
      this.particles.burst(p.x, p.y, '#69f0ae', 14, 0.4);
      playSound('drink');
    } else if (spell.id === 'teleport') {
      const dir = p.facing ? 1 : -1;
      const startY = p.y;
      let bestX = p.x;
      for (let d = 2; d <= (spell.range ?? 10); d += 1) {
        const nx = p.x + dir * d;
        let free = true;
        for (let yy = 0; yy < 3 && free; yy++) {
          for (let xx = 0; xx < 2 && free; xx++) {
            if (isSolid(this.world.get(Math.floor(nx + xx), Math.floor(startY + yy)))) free = false;
          }
        }
        if (free) bestX = nx; else break;
      }
      this.particles.burst(p.x, p.y, '#b388ff', 16, 0.5);
      p.x = Math.max(0, Math.min(this.world.w - 1.5, bestX));
      this.particles.burst(p.x, p.y, '#b388ff', 16, 0.5);
      playSound('jump');
    } else {
      const px = p.x + 0.75, py = p.y + 1.4;
      const tx = this.screenToWorldX(this.mouse.x), ty = this.screenToWorldY(this.mouse.y);
      const dx = tx - px, dy = ty - py;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 0.55;
      this.projectiles.push({
        x: px, y: py,
        vx: (dx / d) * speed, vy: (dy / d) * speed,
        life: Math.ceil((spell.range ?? 24) / speed),
      });
      playSound('jump');
    }
    this.uiRefresh = 1000;
  }

  // ------------------------------------------------- npc trade
  private doTrade(npcIndex: number, tradeIndex: number): void {
    const npc = this.npcSys.npcs[npcIndex];
    if (!npc) return;
    const trade = NPC_DEFS[npc.type].trades[tradeIndex];
    if (!trade) return;
    if (countItemSafe(this.player.inventory, trade.give.id) < trade.give.count) {
      this.ui.toast('Not enough items', 'red');
      return;
    }
    removeItemSafe(this.player.inventory, trade.give.id, trade.give.count);
    addItemSafe(this.player.inventory, trade.receive.id, trade.receive.count);
    playSound('craft');
    this.ui.toast(`Traded for ${itemName(trade.receive.id)}`, 'gold');
    this.uiRefresh = 1000;
  }

  private biomeAt(x: number): string | null {
    const r = x / this.world.w;
    if (r < 0.08) return 'Desert';
    if (r < 0.15) return 'Snow';
    if (r < 0.30) return 'Jungle';
    if (r < 0.40) return 'Ocean';
    if (r < 0.90) return 'Forest';
    if (r < 0.95) return 'Nether';
    return 'Forest';
  }

  // ------------------------------------------------------------------ combat & xp"""

rep(anchor, methods, 'methods')

rep("""  private onMobKilled(mob: Mob): void {
    this.mobs.remove(mob);
    this.addXp(XP_KILL_MOB);""",
"""  private onMobKilled(mob: Mob): void {
    this.mobs.remove(mob);
    this.addXp(XP_KILL_MOB);
    this.stats.kills++;
    this.progressQuest('kill', mob.type, 1);
    this.checkAchievements();""", 'kill-count')

rep("""    for (const ing of r.ingredients) removeLocal(p.inventory, ing.id, ing.count);
    addToInvLocal(p.inventory, r.result.id, r.result.count);
    playSound('craft');""",
"""    for (const ing of r.ingredients) removeLocal(p.inventory, ing.id, ing.count);
    addToInvLocal(p.inventory, r.result.id, r.result.count);
    this.stats.crafted += r.result.count;
    this.progressQuest('craft', r.result.id, r.result.count);
    this.checkAchievements();
    playSound('craft');""", 'craft-count')

rep("""      this.ui.toast(`Level ${p.level}! +10 Max HP, +3 shards`, 'gold');
      this.particles.burst(p.x - 1, p.y, '#ffd700', 24, 0.5);""",
"""      this.ui.toast(`Level ${p.level}! +10 Max HP, +3 shards`, 'gold');
      this.particles.burst(p.x - 1, p.y, '#ffd700', 24, 0.5);
      this.checkAchievements();""", 'level-ach')

rep("""  private doSave(): void {
    const ok = saveGame(this.world, this.player, this.furnaces);""",
"""  private doSave(): void {
    const ok = saveGame(this.world, this.player, this.furnaces, {
      npcs: this.npcSys.npcs,
      crops: this.crops,
      quests: this.questState,
      achievements: [...this.achievements],
      stats: this.stats,
    });""", 'save-v2')

rep("""    this.world = worldFromSave(data);
    this.player = data.player;
    this.furnaces = new Map(Object.entries(data.furnaces || {}));""",
"""    this.world = worldFromSave(data);
    this.player = data.player;
    if (this.player.mana === undefined) {
      this.player.mana = 50; this.player.maxMana = 50;
      this.player.spellIndex = 0; this.player.spellCooldown = 0;
    }
    this.furnaces = new Map(Object.entries(data.furnaces || {}));
    this.npcSys.npcs = data.npcs ?? buildVillages(this.world, mulberry32(this.world.seed));
    this.crops = data.crops ?? [];
    this.questState = data.quests ?? { progress: {}, done: [] };
    this.achievements = new Set(data.achievements ?? []);
    this.stats = data.stats ?? { gathered: {}, crafted: 0, built: 0, kills: 0, bossesKilled: 0, biomes: [] };""", 'load-v2')

io.open(p, 'w', encoding='utf-8').write(s)
print('applied:', applied)
