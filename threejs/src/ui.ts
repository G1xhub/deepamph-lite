// DOM UI: HUD bars, hotbar, windows (inventory, crafting, skill tree, map,
// furnace, help, pause), toasts, banners, floating combat text, death screen.

import { PlayerState, FurnaceState, ItemStack, Npc, QuestDef, AchievementDef, GameStats } from './types';
import { ITEM_DEFS, SKILL_INFO, itemName, Recipe, RECIPES, NPC_DEFS } from './constants';
import { Atlas } from './atlas';
import { Minimap } from './minimap';
import type { QuestSave } from './save';
import { playSound } from './sound';
import { installIcons } from './icons';
import type { IconName } from './icons';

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
  /** False in multiplayer modes: no local save/load/new-world buttons. */
  canSave: () => boolean;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** One of the ASCII pixel icons (icons.ts) as an inline element. */
const icon = (name: IconName, cls = '') => `<i class="px-icon px-icon-${name}${cls ? ' ' + cls : ''}"></i>`;

const LOW_HP = 0.25;             // below this share of max health the HP bar warns
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isNight = (timeStr: string) => {
  const [h, m] = timeStr.split(':').map(Number);
  const t = (h || 0) * 60 + (m || 0);
  return t < 300 || t >= 1100;   // before dawn, after dusk (lighting.ts dayFactor)
};

/** Signs that slide in at the top of the screen, one at a time. */
const BANNERS = {
  level: { kicker: 'LEVEL UP', icon: 'heart', sound: 'fanfare' },
  quest: { kicker: 'QUEST COMPLETE', icon: 'scroll', sound: 'quest' },
  achievement: { kicker: 'ACHIEVEMENT', icon: 'trophy', sound: 'achievement' },
  boss: { kicker: 'BOSS', icon: 'boss', sound: 'boss' },
} as const;
type BannerKind = keyof typeof BANNERS;

/** The skill tree: a column per branch, skills below each other. */
const SKILL_BRANCHES: { name: string; skills: string[] }[] = [
  { name: 'Mining', skills: ['miningSpeed', 'miningLuck'] },
  { name: 'Combat', skills: ['strength', 'defense'] },
  { name: 'Movement', skills: ['agility'] },
];
const SKILL_ICON: Record<string, IconName> = {
  miningSpeed: 'pick', miningLuck: 'ore', strength: 'sword', defense: 'shield', agility: 'boot',
};
/** What a skill does at a level. Mirrors the game logic, so tooltips tell the truth. */
const SKILL_EFFECT: Record<string, (lv: number) => string> = {
  miningSpeed: lv => `-${lv * 50} ms mining delay`,
  miningLuck: lv => `+${lv * 10}% double-drop chance`,
  strength: lv => `+${lv * 2} melee damage`,
  defense: lv => `-${lv * 2}% damage taken`,
  agility: lv => `+${lv * 10}% movement speed`,
};

/** A bar in the main menu's look: dark border -> light wood -> track (+ label). */
const barHtml = (id: string) => `
        <div class="px-shadow bar" id="${id}"><div class="px-frame px-frame--bar"><div class="px-wood px-wood--bar">
          <div class="px-track"><div class="px-fill fill"></div></div>
        </div></div><div class="label"></div></div>`;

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
  private bannerRoot!: HTMLElement;
  private flashEl!: HTMLElement;
  private stampEl!: HTMLElement;
  private flyLayer!: HTMLElement;
  private deathEl: HTMLElement | null = null;
  private furnaceRefresh: (() => void) | null = null;
  // feedback state
  private bannerQueue: { kind: BannerKind; title: string; sub: string; hold: number }[] = [];
  private bannerBusy = false;
  private xpHold = false;             // level-up: keep the XP bar at the brim for a moment
  private shownShards: number | null = null;
  private bossAnnounced: string | null = null;
  private slotsSeen: (string | null)[] = [];
  private hotbarSeen = false;         // first refresh only records the hotbar
  private lastPopSound = 0;
  private stampTimer = 0;

  constructor(atlas: Atlas, private cbs: UICallbacks) {
    this.atlas = atlas;
    this.uiRoot = document.getElementById('ui-root')!;
    this.root = this.uiRoot;
    installIcons();
    this.buildStatic();
  }

  // ---------- static scaffolding ----------
  private buildStatic(): void {
    this.root.insertAdjacentHTML('beforeend', `
      <div class="hud-topleft">
        ${barHtml('hp-bar')}
        ${barHtml('xp-bar')}
        ${barHtml('mana-bar')}
        <div id="boss-bar-wrap" style="display:none">${barHtml('boss-bar')}</div>
      </div>
      <div class="hud-topright">
        <div class="hud-stats" id="hud-stats"></div>
        <div id="minimap-wrap" class="px-shadow"><div class="px-frame px-frame--bar"><div class="px-wood px-wood--bar">
          <canvas id="minimap" width="200" height="132"></canvas>
        </div></div></div>
      </div>
      <div id="hotbar"></div>
      <div id="toasts"></div>
      <div id="tooltip"><div class="t-name"></div><div class="t-desc"></div></div>
      <div id="fly-layer"></div>
      <div id="stamp">${icon('save')}<span></span></div>
      <div id="banner-root" aria-live="polite"></div>
      <div id="flash"></div>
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
    this.bannerRoot = this.root.querySelector('#banner-root')!;
    this.flashEl = this.root.querySelector('#flash')!;
    this.stampEl = this.root.querySelector('#stamp')!;
    this.flyLayer = this.root.querySelector('#fly-layer')!;
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('div');
      d.className = 'slot';
      d.innerHTML = `<span class="keybind">${i + 1}</span><div class="icon" style="display:none"></div><span class="count"></span><span class="gain"></span>`;
      d.addEventListener('mousedown', (e) => { e.preventDefault(); this.cbs.onSelectSlot(i); });
      this.hotbarEl.appendChild(d);
    }
    // windows wear the main menu's frame: dark border -> wood -> panel
    this.windowEl = document.createElement('div');
    this.windowEl.className = 'window px-shadow';
    this.windowEl.style.display = 'none';
    this.windowEl.innerHTML = '<div class="px-frame"><div class="px-wood"><div class="px-inner"></div></div></div>';
    this.uiRoot.appendChild(this.windowEl);
    this.windowBody = this.windowEl.querySelector('.px-inner')!;
  }

  // ---------- player refresh ----------
  refreshPlayer(p: PlayerState, fps: number, timeStr: string): void {
    this.player = p;
    const hpPct = Math.max(0, p.health / p.maxHealth * 100);
    this.hpFill.style.width = `${hpPct}%`;
    this.hpLabel.textContent = `${Math.ceil(p.health)} / ${p.maxHealth}`;
    this.hpFill.closest('.bar')!.classList.toggle('is-low', p.health > 0 && p.health / p.maxHealth < LOW_HP);
    const xpPct = Math.min(100, p.xp / p.xpToNextLevel * 100);
    if (!this.xpHold) this.xpFill.style.width = `${xpPct}%`;
    this.xpLabel.textContent = `LV ${p.level} · ${Math.floor(p.xp)} / ${p.xpToNextLevel} XP`;
    // the shard counter counts up towards the real value; spending drops at once
    if (this.shownShards === null || p.shards < this.shownShards) this.shownShards = p.shards;
    else if (this.shownShards < p.shards) {
      this.shownShards = Math.min(p.shards, this.shownShards + Math.max(1, Math.ceil((p.shards - this.shownShards) / 6)));
    }
    const def = this.totalDefense(p);
    this.statsEl.classList.toggle('is-night', isNight(timeStr));
    this.statsEl.innerHTML = `
      <div class="stat-row"><span class="stat">${icon('sun', 'px-icon-sm')}${icon('moon', 'px-icon-sm')}<b>${timeStr}</b></span><span class="stat">FPS <b>${fps}</b></span></div>
      <div class="stat-row"><span class="stat">LV <b>${p.level}</b></span><span class="stat is-shards"><i class="px-shard"></i><b>${this.shownShards}</b></span><span class="stat">DEF <b>${def}</b></span></div>
      <div class="stat-row"><span class="stat"><i class="px-spell"></i><b>${esc(this.cbs.getSpell())}</b></span></div>`;
    this.manaFill.style.width = `${(p.mana / p.maxMana) * 100}%`;
    this.manaLabel.textContent = `${Math.floor(p.mana)} / ${p.maxMana}`;
    const boss = this.cbs.getBoss();
    this.bossWrap.style.display = boss ? 'block' : 'none';
    if (boss) {
      this.bossFill.style.width = `${boss.frac * 100}%`;
      this.bossLabel.textContent = boss.name;
      // a boss entering the scene announces itself once (summoned or loaded)
      if (this.bossAnnounced !== boss.name) {
        this.bossAnnounced = boss.name;
        this.banner('boss', boss.name, 'HAS AWAKENED');
      }
    } else {
      this.bossAnnounced = null;
    }
    for (let i = 0; i < 9; i++) {
      const el = this.hotbarEl.children[i] as HTMLElement;
      const stack = p.inventory[i];
      const wasSelected = el.classList.contains('selected');
      el.classList.toggle('selected', p.selectedSlot === i);
      if (p.selectedSlot === i && !wasSelected && this.hotbarSeen) this.pulse(el, 'is-hop', 300);
      const iconEl = el.querySelector('.icon') as HTMLElement;
      const count = el.querySelector('.count')!;
      if (stack) {
        iconEl.style.display = 'block';
        iconEl.style.backgroundImage = `url(${this.atlas!.iconURL(stack.id)})`;
        count.textContent = stack.count > 1 ? String(stack.count) : '';
        this.bindTooltip(el, stack);
      } else {
        iconEl.style.display = 'none';
        count.textContent = '';
        el.onmouseenter = null; el.onmousemove = null; el.onmouseleave = null;
      }
      // a newly gained stack makes its slot pop: items "arrive" in the hotbar
      const key = stack ? `${stack.id}:${stack.count}` : null;
      const prev = this.slotsSeen[i];
      if (this.hotbarSeen && stack && key !== prev) {
        const [prevId, prevCount] = (prev ?? ':0').split(':');
        if (prev === null || (Number(prevId) === stack.id && stack.count > Number(prevCount))) {
          this.slotGain(el, prev === null ? stack.count : stack.count - Number(prevCount));
        }
      }
      this.slotsSeen[i] = key;
    }
    this.hotbarSeen = true;
    if (this.open === 'skills') this.renderSkills();
    if (this.open === 'crafting') this.renderCrafting();
    if (this.open === 'furnace') this.furnaceRefresh?.();
    if (this.open === 'inventory') this.renderInventory();
  }

  // ---------- feedback: pulses, gains, flash, stamp, banners ----------
  /** Restart a short CSS animation (`cls` is removed again after `ms`). */
  private pulse(el: Element, cls: string, ms: number): void {
    el.classList.remove(cls);
    void (el as HTMLElement).offsetWidth;
    el.classList.add(cls);
    window.setTimeout(() => el.classList.remove(cls), ms);
  }

  private slotGain(el: HTMLElement, n: number): void {
    this.pulse(el, 'is-pop', 350);
    const gain = el.querySelector('.gain') as HTMLElement;
    gain.textContent = `+${n}`;
    this.pulse(gain, 'is-gain', 750);
    const now = performance.now();
    if (now - this.lastPopSound > 120) { this.lastPopSound = now; playSound('pop'); }
  }

  /** Brief full-screen flash (level-up, big moments). */
  flash(): void {
    this.pulse(this.flashEl, 'is-on', 260);
  }

  /** A small notice at the top right, e.g. "SAVED" after saving. */
  stamp(text: string): void {
    (this.stampEl.querySelector('span') as HTMLElement).textContent = text;
    this.pulse(this.stampEl, 'is-shown', 1700);
  }

  /**
   * Level-up feedback on the HUD: the XP bar flashes at the brim and then
   * drains to the new value, the newest HP segment lights up, the screen
   * flashes and three shards fly from the player (`from`, screen pixels) to
   * the shard counter.
   */
  levelUpFx(from: { sx: number; sy: number }): void {
    const xp = this.xpFill.closest('.bar') as HTMLElement;
    this.xpHold = true;
    this.xpFill.style.width = '100%';
    xp.classList.remove('is-drain');
    xp.classList.add('is-levelup');
    window.setTimeout(() => {
      xp.classList.remove('is-levelup');
      xp.classList.add('is-drain');
      this.xpHold = false;          // the next refresh drains the bar in steps
    }, 320);
    window.setTimeout(() => xp.classList.remove('is-drain'), 1000);
    this.pulse(this.hpFill.closest('.bar')!, 'is-levelup', 900);
    this.flash();
    const counter = this.statsEl.querySelector('.is-shards');
    if (counter && !reduceMotion()) for (let i = 0; i < 3; i++) this.flyGlyph(counter, from, i * 110);
  }

  /** A shard travels in a steppy arc from a screen position to an element. */
  private flyGlyph(to: Element, from: { sx: number; sy: number }, delay: number): void {
    const el = document.createElement('i');
    el.className = 'px-shard fly-glyph';
    this.flyLayer.appendChild(el);
    const r = to.getBoundingClientRect();
    const dx = r.left + r.width / 2 - from.sx;
    const dy = r.top + r.height / 2 - from.sy;
    const anim = el.animate([
      { transform: `translate(${from.sx}px, ${from.sy}px)` },
      { transform: `translate(${from.sx + dx * 0.5}px, ${Math.min(from.sy, from.sy + dy) - 60}px)`, offset: 0.45 },
      { transform: `translate(${from.sx + dx}px, ${from.sy + dy}px)` },
    ], { duration: 720, delay, easing: 'steps(16, end)', fill: 'both' });
    anim.onfinish = () => {
      el.remove();
      this.pulse(this.statsEl, 'is-pop', 220);
      playSound('tick');
    };
  }

  /**
   * Queue a sign that slides in at the top of the screen. Banners play one
   * after another; `sub` is trusted HTML (icons plus escaped text).
   */
  banner(kind: BannerKind, title: string, sub = ''): void {
    this.bannerQueue.push({ kind, title, sub, hold: kind === 'level' ? 2600 : 2200 });
    this.nextBanner();
  }

  private nextBanner(): void {
    if (this.bannerBusy) return;
    const b = this.bannerQueue.shift();
    if (!b) { this.toastsEl.classList.remove('has-banner'); return; }
    this.bannerBusy = true;
    this.toastsEl.classList.add('has-banner');   // toasts make room below the sign
    const spec = BANNERS[b.kind];
    const el = document.createElement('div');
    el.className = `banner banner--${b.kind}`;
    el.style.setProperty('--banner-hold', `${b.hold}ms`);
    el.innerHTML = `<div class="px-shadow"><div class="px-frame"><div class="px-wood"><div class="px-inner banner-inner">
        <div class="banner-kicker">${icon(spec.icon)}<span>${spec.kicker}</span></div>
        <div class="banner-title">${esc(b.title)}</div>
        ${b.sub ? `<div class="banner-sub">${b.sub}</div>` : ''}
      </div></div></div></div>`;
    this.bannerRoot.appendChild(el);
    playSound(spec.sound);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      el.remove();
      this.bannerBusy = false;
      this.nextBanner();
    };
    // the animation reports back; a timer covers the reduced-motion case
    el.addEventListener('animationend', (e) => { if (e.animationName === 'banner-out') finish(); });
    window.setTimeout(finish, b.hold + 700);
  }

  // ---------- player 2 panel (local co-op) ----------
  private p2Wrap: HTMLElement | null = null;
  private p2HpFill: HTMLElement | null = null;
  private p2HpLabel: HTMLElement | null = null;
  private p2XpFill: HTMLElement | null = null;

  /** Update the compact second-player HUD; pass null to hide it. */
  refreshPlayer2(p: PlayerState | null): void {
    if (!this.p2Wrap) {
      if (!p) return;
      const wrap = document.createElement('div');
      wrap.id = 'p2-panel';
      wrap.innerHTML = `
        <div class="p2-tag">P2</div>
        ${barHtml('p2-hp-bar')}
        ${barHtml('p2-xp-bar')}`;
      (this.root.querySelector('.hud-topleft') as HTMLElement).appendChild(wrap);
      this.p2Wrap = wrap;
      this.p2HpFill = wrap.querySelector('#p2-hp-bar .fill')!;
      this.p2HpLabel = wrap.querySelector('#p2-hp-bar .label')!;
      this.p2XpFill = wrap.querySelector('#p2-xp-bar .fill')!;
    }
    if (!p) {
      this.p2Wrap.style.display = 'none';
      return;
    }
    this.p2Wrap.style.display = 'flex';
    this.p2HpFill!.style.width = `${Math.max(0, p.health / p.maxHealth * 100)}%`;
    this.p2HpLabel!.textContent = `${Math.ceil(p.health)} / ${p.maxHealth}`;
    this.p2XpFill!.style.width = `${Math.min(100, p.xp / p.xpToNextLevel * 100)}%`;
  }

  // ---------- floating name/health labels (P2 + remote players) ----------
  private labelEls = new Map<number, HTMLElement>();

  /**
   * Reposition the persistent labels above players (co-op P2 and online
   * remote players). Entries use screen coordinates; ids are arbitrary but
   * must be stable across frames (use negative ids for local co-op tags).
   */
  updatePlayerLabels(entries: { id: number; text: string; sub: string; sx: number; sy: number }[]): void {
    const seen = new Set<number>();
    for (const e of entries) {
      seen.add(e.id);
      let el = this.labelEls.get(e.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'player-label';
        el.innerHTML = `<span class="pl-name"></span><span class="pl-sub"></span>`;
        this.uiRoot.appendChild(el);
        this.labelEls.set(e.id, el);
      }
      el.style.left = `${e.sx}px`;
      el.style.top = `${e.sy}px`;
      (el.querySelector('.pl-name') as HTMLElement).textContent = e.text;
      (el.querySelector('.pl-sub') as HTMLElement).textContent = e.sub;
    }
    for (const [id, el] of this.labelEls) {
      if (!seen.has(id)) {
        el.remove();
        this.labelEls.delete(id);
      }
    }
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
    const def = ITEM_DEFS[stack.id];
    if (!def) return;
    const bits: string[] = [];
    if (def.damage) bits.push(`${def.damage} damage`);
    if (def.toolPower) bits.push(`${def.toolPower} power`);
    if (def.defense) bits.push(`${def.defense} defense`);
    if (def.emission) bits.push('emits light');
    this.bindTip(el, `<div class="t-name">${esc(def.name)}</div><div class="t-desc">${esc(bits.join(' · '))}</div>`);
  }

  /** Show `html` in the tooltip while the pointer is over `el`. */
  private bindTip(el: HTMLElement, html: string): void {
    el.onmouseenter = () => {
      this.tooltipEl.innerHTML = html;
      this.tooltipEl.style.display = 'block';
    };
    el.onmousemove = (e) => {
      this.tooltipEl.style.left = `${Math.min(e.clientX + 14, window.innerWidth - 314)}px`;
      this.tooltipEl.style.top = `${Math.min(e.clientY + 16, window.innerHeight - 70)}px`;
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

  /** `kind`: 'crit' prints large, 'xp' is the green reward colour. */
  floatText(sx: number, sy: number, text: string, color: string, kind: '' | 'crit' | 'xp' = ''): void {
    const d = document.createElement('div');
    d.className = 'floating-text' + (kind ? ` is-${kind}` : '');
    d.textContent = text;
    d.style.left = `${sx}px`;
    d.style.top = `${sy}px`;
    d.style.color = kind === 'xp' ? 'var(--px-accent)' : color;
    this.uiRoot.appendChild(d);
    d.animate(
      [{ transform: 'translate(-50%,-50%) translateY(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) translateY(-46px)', opacity: 0 }],
      { duration: 1300, easing: 'steps(13, end)' }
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
      case 'skills': this.renderSkills(true); break;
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
    this.windowBody.innerHTML = `<h2>${esc(title)}<span class="close-btn" data-close>X</span></h2>`;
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
      <div class="hint-line" style="margin-top:10px">Click armor to equip · click item to move to hotbar · right-click armor slot to unequip</div>`;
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
      const station = r.requiresStation ? ` <span class="station">(${itemName(r.requiresStation)} nearby)</span>` : '';
      html += `<div class="recipe">
        <div class="icon" style="background-image:url(${this.atlas!.iconURL(r.result.id)})"></div>
        <div class="r-info"><div class="r-name">${itemName(r.result.id)} ×${r.result.count}</div>
        <div class="r-ing">${ings}${station}</div></div>
        <button class="btn" data-craft="${RECIPES.indexOf(r)}" ${ok ? '' : 'disabled'}>Craft</button>
      </div>`;
    }
    listEl.innerHTML = html || '<div class="note">No recipes in this category.</div>';
    listEl.querySelectorAll('[data-craft]').forEach(el => {
      (el as HTMLElement).onclick = () => {
        this.cbs.onCraft(RECIPES[Number((el as HTMLElement).dataset.craft)]);
        this.fillRecipeList();
      };
    });
  }

  // ---------- skill tree ----------
  private skillsSig = '';   // last rendered "levels|shards"; the tree only rebuilds when it changes

  private renderSkills(force = false): void {
    const p = this.player;
    if (!p) return;
    const sig = Object.keys(SKILL_INFO).map(k => (p.skills as any)[k] ?? 0).join(',') + `|${p.shards}`;
    if (!force && sig === this.skillsSig) return;
    this.skillsSig = sig;
    this.windowBody.innerHTML = `
      <h2>Skills<span class="h2-right"><span class="shards"><i class="px-shard"></i><b>${p.shards}</b></span><span class="close-btn" data-close>X</span></span></h2>
      <div class="skill-tree">${SKILL_BRANCHES.map(b => `
        <div class="skill-branch">
          <div class="branch-name">${b.name}</div>
          ${b.skills.map((key, i) => {
            const parent = i > 0 ? b.skills[i - 1] : null;
            const link = parent ? `<div class="skill-link${((p.skills as any)[parent] ?? 0) > 0 ? ' is-open' : ''}"><i></i></div>` : '';
            return link + this.skillNode(key, p);
          }).join('')}
        </div>`).join('')}
      </div>`;
    this.windowBody.querySelector('[data-close]')!.addEventListener('click', () => this.closeWindows());
    this.windowBody.querySelectorAll<HTMLElement>('.skill-node').forEach(node => {
      const key = node.dataset.skill!;
      const buy = () => { this.cbs.onBuySkill(key); this.renderSkills(true); };
      node.addEventListener('click', buy);
      node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); buy(); } });
      this.bindTip(node, this.skillTip(key, p));
    });
  }

  /** One skill as a node: portrait, name, level pips and the buy button (or its state). */
  private skillNode(key: string, p: PlayerState): string {
    const info = SKILL_INFO[key];
    const level = (p.skills as any)[key] ?? 0;
    const locked = !!info.requires && !((p.skills as any)[info.requires] > 0);
    const maxed = level >= info.maxLevel;
    const cost = info.baseCost * (level + 1);
    const state = locked ? 'is-locked' : maxed ? 'is-maxed' : 'is-open';
    const pips = Array.from({ length: info.maxLevel }, (_, i) => `<i class="pip${i < level ? ' is-on' : ''}"></i>`).join('');
    const action = locked
      ? `<div class="skill-note">REQUIRES ${esc(SKILL_INFO[info.requires!].name)}</div>`
      : maxed
        ? '<div class="skill-note is-max">MAX</div>'
        : `<button class="btn" data-buy ${p.shards >= cost ? '' : 'disabled'}><i class="px-shard"></i>${cost}</button>`;
    return `<div class="skill-node ${state}" data-skill="${key}" tabindex="0" role="button" aria-label="${esc(info.name)}">
        <div class="skill-portrait">${icon(SKILL_ICON[key], 'px-icon-lg')}</div>
        <div class="s-name">${esc(info.name)}</div>
        <div class="skill-pips">${pips}</div>
        <div class="skill-action">${action}</div>
      </div>`;
  }

  /** Tooltip: the effect now and at the next level (numbers follow the game logic). */
  private skillTip(key: string, p: PlayerState): string {
    const info = SKILL_INFO[key];
    const level = (p.skills as any)[key] ?? 0;
    const effect = SKILL_EFFECT[key];
    const next = level < info.maxLevel ? `<div class="t-next">NEXT ${esc(effect(level + 1))}</div>` : '';
    const need = info.requires && !((p.skills as any)[info.requires] > 0)
      ? `<div class="t-desc is-locked">Requires ${esc(SKILL_INFO[info.requires].name)}</div>`
      : '';
    return `<div class="t-name">${esc(info.name)} <span class="t-lv">LV ${level}/${info.maxLevel}</span></div>
      <div class="t-desc">NOW ${esc(effect(level))}</div>${next}${need}`;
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
        const icon = s ? `<div class="icon" style="width:40px;height:40px;background-image:url(${this.atlas!.iconURL(s.id)})"></div><div class="eq-label">${s.count}</div>` : '<div class="empty">empty</div>';
        return `<div class="furnace-col"><div class="slot" style="width:52px;height:52px">${icon}</div><div class="eq-label">${label}</div></div>`;
      };
      const canTake = f.output ? true : false;
      const canInsert = f.input === null;
      const canFuel = f.fuel === null || f.fuel.count < 99;
      this.windowBody.innerHTML = `<h2>Furnace<span class="close-btn" data-close>X</span></h2>
        <div class="furnace-layout">
          ${slotHtml('Input', f.input)}
          <div class="furnace-col">
            <div class="furnace-progress"><div class="fill" style="width:${f.progress * 100}%"></div></div>
            <div class="hint-line">fuel: ${f.fuelRemaining > 0 ? `${f.fuelRemaining} left` : 'none'}</div>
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
      <b>1-9</b><span>Select hotbar slot</span>
      <b>Mouse wheel</b><span>Zoom in / out</span>
      <b>E</b><span>Inventory & equipment</span>
      <b>C</b><span>Crafting</span>
      <b>K</b><span>Skills</span>
      <b>M</b><span>World map</span>
      <b>F</b><span>Use held consumable</span>
      <b>R / T</b><span>Cast spell / next spell</span>
      <b>ESC</b><span>Pause menu (save / load)</span>
    </div>
    <h3>Player 2 (Co-op)</h3>
    <div class="help-grid">
      <b>Left / Right</b><span>Move left / right</span>
      <b>Up</b><span>Jump</span>
      <b>I / J / K / L</b><span>Move aim cursor</span>
      <b>U</b><span>Mine block / attack (hold)</span>
      <b>O</b><span>Place block / interact</span>
      <b>Y · H · N</b><span>Consume item · cast spell · next spell</span>
      <b>NUM 1-9</b><span>Select hotbar slot</span>
    </div>`);
  }

  // ---------- pause ----------
  private renderPause(): void {
    this.header('Paused');
    const saveButtons = this.cbs.canSave()
      ? `<button class="btn secondary" data-save>Save game</button>
         <button class="btn secondary" data-load>Load game</button>
         <button class="btn danger" data-new>New world</button>`
      : '';
    this.windowBody.insertAdjacentHTML('beforeend', `<div class="pause-menu">
      <button class="btn" data-resume>Continue</button>
      ${saveButtons}
      <button class="btn secondary" data-help>Controls</button>
    </div>`);
    this.windowBody.querySelector('[data-resume]')!.addEventListener('click', () => this.closeWindows());
    this.windowBody.querySelector('[data-save]')?.addEventListener('click', () => { this.cbs.onSave(); this.closeWindows(); });
    this.windowBody.querySelector('[data-load]')?.addEventListener('click', () => this.cbs.onLoad());
    this.windowBody.querySelector('[data-new]')?.addEventListener('click', () => this.cbs.onNewWorld());
    this.windowBody.querySelector('[data-help]')?.addEventListener('click', () => this.showWindow('help'));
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
        rows += `<div class="skill-row${a.unlocked ? '' : ' is-locked'}">
          <div style="flex:1"><div class="s-name">${esc(a.def.name)}</div>
          <div class="s-desc">${esc(a.def.desc)} — reward ${a.def.shards} shards${a.def.items ? ' + items' : ''}</div></div>
          <div class="s-lv">${a.unlocked ? 'DONE' : 'LOCKED'}</div>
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
        rows += `<div class="skill-row${q.done ? ' is-locked' : ''}">
          <div style="flex:1"><div class="s-name">${esc(q.def.title)}</div>
          <div class="s-desc">${esc(q.def.desc)} — reward ${q.def.shards} shards${q.def.items ? ' + items' : ''}</div></div>
          <div class="s-lv">${q.done ? 'DONE' : `${Math.min(q.progress, q.def.count)}/${q.def.count}`}</div>
        </div>`;
      }
      listEl.innerHTML = rows || '<div class="note">Nothing here yet.</div>';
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
    let html = `<div class="greeting">“${esc(greeting)}”</div>`;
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
    listEl.innerHTML = rows || '<div class="note">No trades right now.</div>';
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
    // the letters drop in one after another
    const letters = 'YOU DIED'.split('').map((ch, i) =>
      ch === ' ' ? '<span class="gap"></span>' : `<span style="animation-delay:${i * 70}ms">${ch}</span>`).join('');
    const level = this.player ? this.player.level : 1;
    d.innerHTML = `<h1 aria-label="You died">${letters}</h1>
      <p class="death-note">LEVEL ${level} REACHED</p>
      <button class="btn" id="respawn-btn">Respawn</button>`;
    this.uiRoot.appendChild(d);
    d.querySelector('#respawn-btn')!.addEventListener('click', () => this.cbs.onRespawn());
    this.deathEl = d;
  }

  hideDeath(): void {
    this.deathEl?.remove();
    this.deathEl = null;
  }
}
