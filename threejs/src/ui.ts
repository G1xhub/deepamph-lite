// DOM UI: HUD bars, hotbar, windows (inventory, crafting, skills, map,
// furnace, help, pause), toasts, floating combat text, death screen.

import { PlayerState, FurnaceState, ItemStack, Npc, QuestDef, AchievementDef, GameStats } from './types';
import { ITEM_DEFS, SKILL_INFO, itemName, Recipe, RECIPES, NPC_DEFS } from './constants';
import { Atlas } from './atlas';
import { Minimap } from './minimap';
import type { QuestSave } from './save';

export type WindowKind = 'inventory' | 'crafting' | 'skills' | 'map' | 'furnace' | 'help' | 'pause' | 'quests' | 'trade' | null;

export interface UICallbacks {
  canCraft: (r: Recipe) => boolean;
  onCraft: (r: Recipe) => void;
  onBuySkill: (skill: string) => void;
  onSlotClick: (index: number) => void;
  onSelectSlot: (slot: number) => void;
  onFurnaceInsert: (what: 'input' | 'fuel') => void;
  onFurnaceTake: () => void;
  onSave: () => void;
  onLoad: () => void;
  onNewWorld: () => void;
  onRespawn: () => void;
  getFurnace: () => FurnaceState | null;
  getMinimap: () => Minimap | null;
  getQuestData: () => { quests: { def: QuestDef; progress: number; done: boolean }[]; achievements: { def: AchievementDef; unlocked: boolean }[]; stats: GameStats };
  onTrade: (npcIndex: number, tradeIndex: number) => void;
  getTradeNpc: () => { npc: Npc; index: number } | null;
  getBoss: () => { name: string; frac: number } | null;
  getSpell: () => string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export class UI {
  private root: HTMLElement;
  private uiRoot: HTMLElement;
  private atlas: Atlas | null = null;
  private player: PlayerState | null = null;
  private open: WindowKind = null;
  private craftTab = 'All';
  private hpFill!: HTMLElement;
  private xpFill!: HTMLElement;
  private hpLabel!: HTMLElement;
  private xpLabel!: HTMLElement;
  private manaFill!: HTMLElement;
  private manaLabel!: HTMLElement;
  private bossWrap!: HTMLElement;
  private bossFill!: HTMLElement;
  private bossLabel!: HTMLElement;
  private statsEl!: HTMLElement;
  private hotbarEl!: HTMLElement;
  private minimapCanvas!: HTMLCanvasElement;
  private windowEl!: HTMLElement;
  private windowBody!: HTMLElement;
  private toastsEl!: HTMLElement;
  private tooltipEl!: HTMLElement;
  private deathEl: HTMLElement | null = null;
  private furnaceRefresh: (() => void) | null = null;

  constructor(atlas: Atlas, private cbs: UICallbacks) {
    this.atlas = atlas;
    this.uiRoot = document.getElementById('ui-root')!;
    this.root = this.uiRoot;
    this.buildStatic();
  }

  // ---------- static scaffolding ----------
  private buildStatic(): void {
    this.root.insertAdjacentHTML('beforeend', `
      <div class="hud-topleft">
        <div class="bar" id="hp-bar"><div class="fill"></div><div class="label"></div></div>
        <div class="bar" id="xp-bar"><div class="fill"></div><div class="label"></div></div>
        <div class="bar" id="mana-bar"><div class="fill"></div><div class="label"></div></div>
        <div id="boss-bar-wrap" style="display:none">
          <div class="bar" id="boss-bar"><div class="fill"></div><div class="label"></div></div>
        </div>
      </div>
      <div class="hud-topright">
        <div class="hud-stats" id="hud-stats"></div>
        <div id="minimap-wrap"><canvas id="minimap" width="200" height="132"></canvas></div>
      </div>
      <div id="hotbar"></div>
      <div id="toasts"></div>
      <div id="tooltip"><div class="t-name"></div><div class="t-desc"></div></div>
    `);
    this.hpFill = this.root.querySelector('#hp-bar .fill')!;
    this.hpLabel = this.root.querySelector('#hp-bar .label')!;
    this.xpFill = this.root.querySelector('#xp-bar .fill')!;
    this.xpLabel = this.root.querySelector('#xp-bar .label')!;
    this.manaFill = this.root.querySelector('#mana-bar .fill')!;
    this.manaLabel = this.root.querySelector('#mana-bar .label')!;
    this.bossWrap = this.root.querySelector('#boss-bar-wrap')!;
    this.bossFill = this.root.querySelector('#boss-bar .fill')!;
    this.bossLabel = this.root.querySelector('#boss-bar .label')!;
    this.statsEl = this.root.querySelector('#hud-stats')!;
    this.hotbarEl = this.root.querySelector('#hotbar')!;
    this.minimapCanvas = this.root.querySelector('#minimap')!;
    this.toastsEl = this.root.querySelector('#toasts')!;
    this.tooltipEl = this.root.querySelector('#tooltip')!;
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('div');
      d.className = 'slot';
      d.innerHTML = `<span class="keybind">${i + 1}</span><div class="icon" style="display:none"></div><span class="count"></span>`;
      d.addEventListener('mousedown', (e) => { e.preventDefault(); this.cbs.onSelectSlot(i); });
      this.hotbarEl.appendChild(d);
    }
    this.windowEl = document.createElement('div');
    this.windowEl.className = 'window';
    this.windowEl.style.display = 'none';
    this.uiRoot.appendChild(this.windowEl);
    this.windowBody = this.windowEl;
  }

  // ---------- player refresh ----------
  refreshPlayer(p: PlayerState, fps: number, timeStr: string): void {
    this.player = p;
    const hpPct = Math.max(0, p.health / p.maxHealth * 100);
    this.hpFill.style.width = `${hpPct}%`;
    this.hpLabel.textContent = `❤ ${Math.ceil(p.health)} / ${p.maxHealth}`;
    const xpPct = Math.min(100, p.xp / p.xpToNextLevel * 100);
    this.xpFill.style.width = `${xpPct}%`;
    this.xpLabel.textContent = `Lv ${p.level} — ${Math.floor(p.xp)} / ${p.xpToNextLevel} XP`;
    const def = this.totalDefense(p);
    this.statsEl.innerHTML = `
      <span class="stat">⏱ <b>${timeStr}</b></span>
      <span class="stat">FPS <b>${fps}</b></span>
      <span class="stat">Lv <b>${p.level}</b></span>
      <span class="stat">◆ <b>${p.shards}</b></span>
      <span class="stat">🛡 <b>${def}</b></span>
      <span class="stat">✦ <b>${this.cbs.getSpell()}</b> <span style="color:#7788aa">(R/T)</span></span>`;
    this.manaFill.style.width = `${(p.mana / p.maxMana) * 100}%`;
    this.manaLabel.textContent = `✦ ${Math.floor(p.mana)} / ${p.maxMana}`;
    const boss = this.cbs.getBoss();
    this.bossWrap.style.display = boss ? 'block' : 'none';
    if (boss) {
      this.bossFill.style.width = `${boss.frac * 100}%`;
      this.bossLabel.textContent = boss.name;
    }
    for (let i = 0; i < 9; i++) {
      const el = this.hotbarEl.children[i] as HTMLElement;
      const stack = p.inventory[i];
      el.classList.toggle('selected', p.selectedSlot === i);
      const icon = el.querySelector('.icon') as HTMLElement;
      const count = el.querySelector('.count')!;
      if (stack) {
        icon.style.display = 'block';
        icon.style.backgroundImage = `url(${this.atlas!.iconURL(stack.id)})`;
        count.textContent = stack.count > 1 ? String(stack.count) : '';
        this.bindTooltip(el, stack);
      } else {
        icon.style.display = 'none';
        count.textContent = '';
        el.onmousemove = null; el.onmouseleave = null;
      }
    }
    if (this.open === 'skills') this.renderSkills();
    if (this.open === 'crafting') this.renderCrafting();
    if (this.open === 'furnace') this.furnaceRefresh?.();
    if (this.open === 'inventory') this.renderInventory();
  }

  private totalDefense(p: PlayerState): number {
    let d = 0;
    for (const k of ['head', 'body', 'legs'] as const) {
      const it = p.equipment[k];
      if (it) d += ITEM_DEFS[it.id]?.defense ?? 0;
    }
    return d;
  }

  private bindTooltip(el: HTMLElement, stack: ItemStack): void {
    el.onmousemove = (e) => {
      const def = ITEM_DEFS[stack.id];
      if (!def) return;
      this.tooltipEl.style.display = 'block';
      this.tooltipEl.querySelector('.t-name')!.textContent = def.name;
      const bits: string[] = [];
      if (def.damage) bits.push(`${def.damage} damage`);
      if (def.toolPower) bits.push(`${def.toolPower} power`);
      if (def.defense) bits.push(`${def.defense} defense`);
      if (def.emission) bits.push('emits light');
      this.tooltipEl.querySelector('.t-desc')!.textContent = bits.join(' · ');
      this.tooltipEl.style.left = `${Math.min(e.clientX + 14, window.innerWidth - 270)}px`;
      this.tooltipEl.style.top = `${e.clientY + 14}px`;
    };
    el.onmouseleave = () => { this.tooltipEl.style.display = 'none'; };
  }

  // ---------- toasts / floating text ----------
  toast(text: string, cls = ''): void {
    const d = document.createElement('div');
    d.className = `toast ${cls}`;
    d.textContent = text;
    this.toastsEl.appendChild(d);
    setTimeout(() => d.remove(), 3500);
  }

  floatText(sx: number, sy: number, text: string, color: string): void {
    const d = document.createElement('div');
    d.className = 'floating-text';
    d.textContent = text;
    d.style.left = `${sx}px`;
    d.style.top = `${sy}px`;
    d.style.color = color;
    this.uiRoot.appendChild(d);
    d.animate(
      [{ transform: 'translate(-50%,-50%) translateY(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) translateY(-46px)', opacity: 0 }],
      { duration: 1300, easing: 'ease-out' }
    ).onfinish = () => d.remove();
  }

  // ---------- minimap ----------
  drawMinimap(mm: Minimap, px: number, py: number, zoomTiles: number): void {
    const ctx = this.minimapCanvas.getContext('2d')!;
    mm.drawWindow(ctx, px, py, this.minimapCanvas.width, this.minimapCanvas.height, Math.max(80, zoomTiles * 1.4));
  }

  // ---------- windows ----------
  isOpen(): WindowKind { return this.open; }
  anyWindowOpen(): boolean { return this.open !== null; }

  toggleWindow(kind: Exclude<WindowKind, null>): void {
    if (this.open === kind) this.closeWindows();
    else this.showWindow(kind);
  }

  showWindow(kind: Exclude<WindowKind, null>): void {
    this.open = kind;
    this.windowEl.style.display = 'block';
    this.tooltipEl.style.display = 'none';
    switch (kind) {
      case 'inventory': this.renderInventory(); break;
      case 'crafting': this.renderCrafting(); break;
      case 'skills': this.renderSkills(); break;
      case 'map': this.renderMap(); break;
      case 'furnace': this.renderFurnace(); break;
      case 'help': this.renderHelp(); break;
      case 'pause': this.renderPause(); break;
      case 'quests': this.renderQuests(); break;
      case 'trade': this.renderTrade(); break;
    }
  }

  closeWindows(): void {
    this.open = null;
    this.windowEl.style.display = 'none';
    this.furnaceRefresh = null;
    this.tooltipEl.style.display = 'none';
  }

  private header(title: string): void {
    this.windowBody.innerHTML = `<h2>${esc(title)}<span class="close-btn" data-close>✕</span></h2>`;
    this.windowBody.querySelector('[data-close]')!.addEventListener('click', () => this.closeWindows());
  }

  // ---------- inventory ----------
  private renderInventory(): void {
    const p = this.player;
    if (!p) return;
    this.header('Inventory');
    const eq = (slot: 'head' | 'body' | 'legs', label: string) => {
      const it = p.equipment[slot];
      const icon = it ? `<div class="icon" style="background-image:url(${this.atlas!.iconURL(it.id)})"></div>` : '<div class="icon"></div>';
      return `<div><div class="slot" data-unequip="${slot}">${icon}</div><div class="eq-label">${label}</div></div>`;
    };
    let html = `<div class="equip-row">${eq('head', 'Head')}${eq('body', 'Body')}${eq('legs', 'Legs')}</div>`;
    html += `<div class="inv-grid">`;
    for (let i = 0; i < p.inventory.length; i++) {
      const s = p.inventory[i];
      html += s
        ? `<div class="slot" data-inv="${i}"><div class="icon" style="background-image:url(${this.atlas!.iconURL(s.id)})"></div><span class="count">${s.count > 1 ? s.count : ''}</span></div>`
        : `<div class="slot"></div>`;
    }
    html += `</div>
      <div style="font-size:11px;color:#8fa3c8">Click armor to equip · click item to move to hotbar · right-click armor slot to unequip</div>`;
    this.windowBody.insertAdjacentHTML('beforeend', html);

    this.windowBody.querySelectorAll('[data-inv]').forEach(el => {
      const i = Number((el as HTMLElement).dataset.inv);
      (el as HTMLElement).onclick = () => this.cbs.onSlotClick(i);
      const s = p.inventory[i];
      if (s) this.bindTooltip(el as HTMLElement, s);
    });
    this.windowBody.querySelectorAll('[data-unequip]').forEach(el => {
      (el as HTMLElement).oncontextmenu = (e) => {
        e.preventDefault();
        this.cbs.onSlotClick(-1 - ['head', 'body', 'legs'].indexOf((el as HTMLElement).dataset.unequip as string));
      };
    });
  }

  // ---------- crafting ----------
  private renderCrafting(): void {
    const p = this.player;
    if (!p) return;
    this.header('Crafting');
    const tabs = ['All', 'Building', 'Furniture', 'Tools', 'Armor', 'Alchemy'];
    let html = `<div class="tabs">${tabs.map(t => `<div class="tab ${t === this.craftTab ? 'active' : ''}" data-tab="${t}">${t}</div>`).join('')}</div>`;
    html += `<div class="recipe-list" id="recipe-list"></div>`;
    this.windowBody.insertAdjacentHTML('beforeend', html);
    this.windowBody.querySelectorAll('[data-tab]').forEach(el => {
      (el as HTMLElement).onclick = () => { this.craftTab = (el as HTMLElement).dataset.tab!; this.renderCrafting(); };
    });
    this.fillRecipeList();
  }

  private fillRecipeList(): void {
    const listEl = this.windowBody.querySelector('#recipe-list') as HTMLElement;
    if (!listEl) return;
    const p = this.player!;
    const filtered = this.craftTab === 'All' ? RECIPES : RECIPES.filter(r => r.category === this.craftTab);
    let html = '';
    for (let i = 0; i < filtered.length; i++) {
      const r = filtered[i];
      const ok = this.cbs.canCraft(r);
      const ings = r.ingredients.map(ing => {
        const have = p.inventory.filter(s => s && s.id === ing.id).reduce((a, s) => a + s!.count, 0);
        const cls = have >= ing.count ? 'ok' : 'missing';
        return `<span class="${cls}">${itemName(ing.id)} ${have}/${ing.count}</span>`;
      }).join(', ');
      const station = r.requiresStation ? ` <span style="color:#ff9800">(${itemName(r.requiresStation)} nearby)</span>` : '';
      html += `<div class="recipe">
        <div class="icon" style="background-image:url(${this.atlas!.iconURL(r.result.id)})"></div>
        <div class="r-info"><div class="r-name">${itemName(r.result.id)} ×${r.result.count}</div>
        <div class="r-ing">${ings}${station}</div></div>
        <button data-craft="${RECIPES.indexOf(r)}" ${ok ? '' : 'disabled'}>Craft</button>
      </div>`;
    }
    listEl.innerHTML = html || '<div style="color:#8fa3c8;padding:8px">No recipes in this category.</div>';
    listEl.querySelectorAll('[data-craft]').forEach(el => {
      (el as HTMLElement).onclick = () => {
        this.cbs.onCraft(RECIPES[Number((el as HTMLElement).dataset.craft)]);
        this.fillRecipeList();
      };
    });
  }

  // ---------- skills ----------
  private renderSkills(): void {
    const p = this.player;
    if (!p) return;
    this.header(`Skills — ◆ ${p.shards} Wisdom Shards`);
    let html = '';
    for (const [key, info] of Object.entries(SKILL_INFO)) {
      const level = (p.skills as any)[key] ?? 0;
      const reqOk = !info.requires || ((p.skills as any)[info.requires] ?? 0) > 0;
      const cost = info.baseCost * (level + 1);
      const maxed = level >= info.maxLevel;
      const canBuy = !maxed && reqOk && p.shards >= cost;
      html += `<div class="skill-row">
        <div style="flex:1"><div class="s-name">${info.name} <span class="s-lv">Lv ${level}/${info.maxLevel}</span></div>
        <div class="s-desc">${info.desc}${info.requires && !reqOk ? ` — <span style="color:#ff6d6d">requires ${SKILL_INFO[info.requires].name}</span>` : ''}</div></div>
        <button class="btn" data-skill="${key}" ${canBuy ? '' : 'disabled'}>${maxed ? 'MAX' : `◆${cost}`}</button>
      </div>`;
    }
    this.windowBody.insertAdjacentHTML('beforeend', html);
    this.windowBody.querySelectorAll('[data-skill]').forEach(el => {
      (el as HTMLElement).onclick = () => { this.cbs.onBuySkill((el as HTMLElement).dataset.skill!); this.renderSkills(); };
    });
  }

  // ---------- map ----------
  private renderMap(): void {
    this.header('World Map');
    this.windowEl.id = 'map-window';
    this.windowBody.insertAdjacentHTML('beforeend', `<div class="map-container"><canvas id="fullmap" width="640" height="640"></canvas></div>`);
    const mm = this.cbs.getMinimap();
    const p = this.player;
    if (mm && p) {
      const cv = this.windowBody.querySelector('#fullmap') as HTMLCanvasElement;
      const ctx = cv.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mm.canvas, 0, 0, cv.width, cv.height);
      // tile -> minimap px (×0.25) -> fullmap px (× cv/mm size)
      const mx = p.x * 0.25 * (cv.width / mm.canvas.width);
      const my = p.y * 0.25 * (cv.height / mm.canvas.height);
      ctx.fillStyle = '#fff';
      ctx.fillRect(mx - 3, my - 3, 7, 7);
      ctx.strokeStyle = '#000';
      ctx.strokeRect(mx - 3.5, my - 3.5, 8, 8);
    }
  }

  // ---------- furnace ----------
  private renderFurnace(): void {
    this.header('Furnace');
    this.furnaceRefresh = () => {
      const f = this.cbs.getFurnace();
      if (!f) { this.closeWindows(); return; }
      const slotHtml = (label: string, s: ItemStack | null) => {
        const icon = s ? `<div class="icon" style="width:40px;height:40px;background-image:url(${this.atlas!.iconURL(s.id)})"></div><div class="count" style="text-align:center">${s.count}</div>` : '<div style="color:#556">empty</div>';
        return `<div class="furnace-col"><div class="slot" style="width:52px;height:52px">${icon}</div><div class="eq-label">${label}</div></div>`;
      };
      const canTake = f.output ? true : false;
      const canInsert = f.input === null;
      const canFuel = f.fuel === null || f.fuel.count < 99;
      this.windowBody.innerHTML = `<h2>Furnace<span class="close-btn" data-close>✕</span></h2>
        <div class="furnace-layout">
          ${slotHtml('Input', f.input)}
          <div class="furnace-col">
            <div class="furnace-progress"><div class="fill" style="width:${f.progress * 100}%"></div></div>
            <div style="font-size:11px;color:#8fa3c8">fuel: ${f.fuelRemaining > 0 ? `${f.fuelRemaining} left` : 'none'}</div>
          </div>
          ${slotHtml('Output', f.output)}
        </div>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:14px">
          <button class="btn secondary" data-fi="input" ${canInsert ? '' : 'disabled'}>Insert smeltable</button>
          <button class="btn secondary" data-fi="fuel" ${canFuel ? '' : 'disabled'}>Insert coal</button>
          <button class="btn" data-take ${canTake ? '' : 'disabled'}>Take all</button>
        </div>`;
      this.windowBody.querySelector('[data-close]')!.addEventListener('click', () => this.closeWindows());
      this.windowBody.querySelectorAll('[data-fi]').forEach(el => {
        (el as HTMLElement).onclick = () => { this.cbs.onFurnaceInsert((el as HTMLElement).dataset.fi as 'input' | 'fuel'); };
      });
      this.windowBody.querySelector('[data-take]')!.addEventListener('click', () => this.cbs.onFurnaceTake());
    };
    this.furnaceRefresh();
  }

  // ---------- help ----------
  private renderHelp(): void {
    this.header('Controls');
    this.windowBody.insertAdjacentHTML('beforeend', `<div class="help-grid">
      <b>A / D</b><span>Move left / right</span>
      <b>W / SPACE</b><span>Jump (swim up in water)</span>
      <b>LMB</b><span>Mine block / attack mob</span>
      <b>RMB</b><span>Place block / open furnace & doors</span>
      <b>1–9</b><span>Select hotbar slot</span>
      <b>Mouse wheel</b><span>Zoom in / out</span>
      <b>E</b><span>Inventory & equipment</span>
      <b>C</b><span>Crafting</span>
      <b>K</b><span>Skills</span>
      <b>M</b><span>World map</span>
      <b>F</b><span>Use held consumable</span>
      <b>ESC</b><span>Pause menu (save / load)</span>
    </div>`);
  }

  // ---------- pause ----------
  private renderPause(): void {
    this.header('Paused');
    this.windowBody.insertAdjacentHTML('beforeend', `<div class="pause-menu">
      <button class="btn" data-resume>Continue</button>
      <button class="btn secondary" data-save>Save game</button>
      <button class="btn secondary" data-load>Load game</button>
      <button class="btn secondary" data-help>Controls</button>
      <button class="btn danger" data-new>New world</button>
    </div>`);
    this.windowBody.querySelector('[data-resume]')!.addEventListener('click', () => this.closeWindows());
    this.windowBody.querySelector('[data-save]')!.addEventListener('click', () => { this.cbs.onSave(); this.closeWindows(); });
    this.windowBody.querySelector('[data-load]')!.addEventListener('click', () => this.cbs.onLoad());
    this.windowBody.querySelector('[data-help]')!.addEventListener('click', () => this.showWindow('help'));
    this.windowBody.querySelector('[data-new]')!.addEventListener('click', () => this.cbs.onNewWorld());
  }

  // ---------- quests & achievements ----------
  private questTab = 'Tutorial';

  private renderQuests(): void {
    const p = this.player;
    if (!p) return;
    this.header('Quests & Achievements');
    const tabs = ['Tutorial', 'Exploration', 'Bounty', 'Achievements'];
    let html = `<div class="tabs">${tabs.map(t => `<div class="tab ${t === this.questTab ? 'active' : ''}" data-qtab="${t}">${t}</div>`).join('')}</div>`;
    html += `<div id="quest-list"></div>`;
    this.windowBody.insertAdjacentHTML('beforeend', html);
    this.windowBody.querySelectorAll('[data-qtab]').forEach(el => {
      (el as HTMLElement).onclick = () => { this.questTab = (el as HTMLElement).dataset.qtab!; this.renderQuests(); };
    });
    const data = this.cbs.getQuestData();
    const listEl = this.windowBody.querySelector('#quest-list') as HTMLElement;
    if (this.questTab === 'Achievements') {
      let rows = '';
      for (const a of data.achievements) {
        rows += `<div class="skill-row" style="${a.unlocked ? '' : 'opacity:0.55'}">
          <div style="flex:1"><div class="s-name">${a.unlocked ? '🏆' : '🔒'} ${esc(a.def.name)}</div>
          <div class="s-desc">${esc(a.def.desc)} — reward ◆${a.def.shards}${a.def.items ? ' + items' : ''}</div></div>
          <div class="s-lv">${a.unlocked ? 'DONE' : ''}</div>
        </div>`;
      }
      listEl.innerHTML = rows;
    } else {
      const list = this.cbs.getQuestData().quests.filter(q => {
        const tabOf = (id: string) => id.startsWith('q') ? 'Tutorial' : id.startsWith('exp') ? 'Exploration' : 'Bounty';
        return tabOf(q.def.id) === this.questTab;
      });
      let rows = '';
      for (const q of list) {
        rows += `<div class="skill-row" style="${q.done ? 'opacity:0.55' : ''}">
          <div style="flex:1"><div class="s-name">${q.done ? '✔' : '•'} ${esc(q.def.title)}</div>
          <div class="s-desc">${esc(q.def.desc)} — reward ◆${q.def.shards}${q.def.items ? ' + items' : ''}</div></div>
          <div class="s-lv">${q.done ? 'DONE' : `${Math.min(q.progress, q.def.count)}/${q.def.count}`}</div>
        </div>`;
      }
      listEl.innerHTML = rows || '<div style="color:#8fa3c8;padding:8px">Nothing here yet.</div>';
    }
  }

  // ---------- npc trade ----------
  private renderTrade(): void {
    const t = this.cbs.getTradeNpc();
    if (!t) { this.closeWindows(); return; }
    const p = this.player!;
    this.header(`${t.npc.name} — ${t.npc.type.charAt(0).toUpperCase() + t.npc.type.slice(1)}`);
    const def = NPC_DEFS[t.npc.type];
    const greeting = def?.greeting ?? 'Welcome!';
    let html = `<div style="font-size:12px;color:#9aa8c4;margin-bottom:10px;font-style:italic">“${esc(greeting)}”</div>`;
    html += `<div class="recipe-list" id="trade-list"></div>`;
    this.windowBody.insertAdjacentHTML('beforeend', html);
    const trades = def?.trades ?? [];
    const listEl = this.windowBody.querySelector('#trade-list') as HTMLElement;
    let rows = '';
    trades.forEach((tr: any, i: number) => {
      const have = p.inventory.filter(s => s && s.id === tr.give.id).reduce((a, s) => a + s!.count, 0);
      const ok = have >= tr.give.count;
      rows += `<div class="recipe">
        <div class="icon" style="background-image:url(${this.atlas!.iconURL(tr.give.id)})"></div>
        <div class="r-info"><div class="r-name">${tr.give.count}× ${itemName(tr.give.id)}</div>
        <div class="r-ing">→ ${tr.receive.count}× ${itemName(tr.receive.id)}</div></div>
        <button data-trade="${i}" ${ok ? '' : 'disabled'}>Trade</button>
      </div>`;
    });
    listEl.innerHTML = rows || '<div style="color:#8fa3c8;padding:8px">No trades right now.</div>';
    listEl.querySelectorAll('[data-trade]').forEach(el => {
      (el as HTMLElement).onclick = () => {
        this.cbs.onTrade(t.index, Number((el as HTMLElement).dataset.trade));
        this.renderTrade();
      };
    });
  }

  // ---------- death ----------
  showDeath(): void {
    if (this.deathEl) return;
    const d = document.createElement('div');
    d.id = 'death-screen';
    d.innerHTML = `<h1>YOU DIED</h1><button class="btn" id="respawn-btn">Respawn</button>`;
    this.uiRoot.appendChild(d);
    d.querySelector('#respawn-btn')!.addEventListener('click', () => this.cbs.onRespawn());
    this.deathEl = d;
  }

  hideDeath(): void {
    this.deathEl?.remove();
    this.deathEl = null;
  }
}
