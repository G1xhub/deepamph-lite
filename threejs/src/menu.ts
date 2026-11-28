// Main menu. The drafted artwork (1280x720, src/assets/menu-bg.png) is the
// backdrop of a fixed-size "stage" that is scaled uniformly to fit the
// viewport, so the composition matches the draft at any window size (bands
// beyond the 16:9 area continue the artwork's outermost pixel rows). On large
// screens an anti-aliased 2x rendering of the artwork (menu-bg@2x.webp) keeps
// the pixels from turning into big hard blocks. The HP bar and the menu panel
// are drawn live on top of their baked-in versions: the bar reflects the
// saved game, Continue is disabled without a save, and sub-screens (new game,
// online, settings) replace the panel contents. Mouse and keyboard share one
// selection.

import bgUrl from './assets/menu-bg.png';
import bgUrl2x from './assets/menu-bg@2x.webp';
import { DEFAULT_SERVER_URL } from './net/protocol';
import { loadSave, deleteSave } from './save';
import type { SaveData } from './save';
import { initAudio, playSound } from './sound';
import { loadSettings, saveSettings, applySettings } from './settings';
import type { Settings } from './settings';
import { installIcons } from './icons';

export interface MenuChoice {
  mode: 'single' | 'coop' | 'online';
  /** Local modes: generate a fresh world instead of loading the save. */
  fresh?: boolean;
  address?: string;   // online
  name?: string;      // online
}

const STAGE_W = 1280;
const STAGE_H = 720;
const HP_SEGMENTS = 9;
const ERR_KEY = 'deepamph_menu_error';
const ADDR_KEY = 'deepamph_last_server';
const NAME_KEY = 'deepamph_last_name';

/** Any size works: only used to load the menu's font face before the first paint. */
const FONT = '400 16px Silkscreen';

export function consumeMenuError(): string {
  const e = sessionStorage.getItem(ERR_KEY) ?? '';
  sessionStorage.removeItem(ERR_KEY);
  return e;
}

export function stashMenuError(msg: string): void {
  try { sessionStorage.setItem(ERR_KEY, msg); } catch { /* ignore */ }
}

// ------------------------------------------------------------------ storage helpers
const store = {
  get(key: string): string {
    try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
  },
  set(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
  },
};

const isFullscreen = (): boolean => document.fullscreenElement !== null;

function toggleFullscreen(): void {
  if (isFullscreen()) void document.exitFullscreen().catch(() => undefined);
  else void document.documentElement.requestFullscreen().catch(() => undefined);
}

// ------------------------------------------------------------------ screens
interface FieldSpec {
  placeholder: string;
  maxlength: number;
  get: () => string;
  set: (v: string) => void;
  /** Enter inside the input (click/Enter on the row only focuses it). */
  submit: () => void;
}

interface Item {
  id: string;
  label: string;
  /** Shown in the caption line while this item is selected. */
  hint?: string;
  disabled?: boolean;
  run?: () => void;          // action
  value?: () => boolean;     // toggle (with toggle)
  toggle?: () => void;
  field?: FieldSpec;         // text input row
}

interface Screen {
  id: string;
  /** Smaller rows: fits more items into the same panel. */
  compact?: boolean;
  /** Caption when the selected item has no hint. */
  caption?: string;
  /** Item to select first (default: first usable item). */
  select?: string;
  items: Item[];
}

class Menu {
  private root!: HTMLElement;
  private backdrop!: HTMLCanvasElement;
  private stage!: HTMLElement;
  private panel!: HTMLElement;
  private list!: HTMLElement;
  private caption!: HTMLElement;
  private toastEl!: HTMLElement;
  private flies!: HTMLCanvasElement;
  private flyRaf = 0;
  private flyFrame = -1;
  private swarm: { x: number; y: number; dir: number; speed: number; phase: number }[] = [];

  private save: SaveData | null = null;
  private settings: Settings = { music: true, sound: true };
  private errorMessage = '';
  private screen: Screen | null = null;
  private stack: string[] = [];
  private currentId: string | null = null;
  private selected = new Map<string, string>();   // screen id -> item id
  private resolveChoice: ((c: MenuChoice) => void) | null = null;
  private toastTimer = 0;
  private lastStepAt = 0;
  private audioStarted = false;
  private done = true;

  // ------------------------------------------------------------------ lifecycle
  show(errorMessage: string): Promise<MenuChoice> {
    if (!this.root) this.build();
    this.save = loadSave();
    this.settings = loadSettings();
    applySettings(this.settings);
    this.errorMessage = errorMessage;
    this.done = false;
    this.stack = [];
    this.selected.clear();
    this.renderHp();
    this.root.classList.remove('is-hidden', 'is-gone', 'is-busy');
    // flush the hidden state first so the fade-in transition actually runs
    void this.root.offsetWidth;
    this.root.classList.add('is-ready');
    this.showScreen(this.screenDefs().main());
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('resize', this.layout);
    document.addEventListener('fullscreenchange', this.refreshValues);
    this.layout();
    this.startFlies();
    return new Promise(resolve => { this.resolveChoice = resolve; });
  }

  /** Fade the menu out once the game is ready. */
  hide(): void {
    this.root.classList.remove('is-ready');
    this.root.classList.add('is-hidden');
    window.removeEventListener('resize', this.layout);
    this.stopFlies();
    setTimeout(() => this.root.classList.add('is-gone'), 600);
  }

  // ------------------------------------------------------------------ fireflies
  /** Fireflies wander over the cave while the menu is up. */
  private startFlies(): void {
    if (this.flyRaf || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!this.swarm.length) {
      for (let i = 0; i < 14; i++) {
        this.swarm.push({
          x: Math.random() * STAGE_W, y: 20 + Math.random() * (STAGE_H - 60),
          dir: Math.random() * Math.PI * 2, speed: 0.5 + Math.random() * 0.9, phase: Math.random() * Math.PI * 2,
        });
      }
    }
    this.flyRaf = requestAnimationFrame(this.drawFlies);
  }

  private stopFlies(): void {
    cancelAnimationFrame(this.flyRaf);
    this.flyRaf = 0;
    this.flies.getContext('2d')?.clearRect(0, 0, this.flies.width, this.flies.height);
  }

  private drawFlies = (now: number): void => {
    if (!this.flyRaf) return;                 // stopped since the frame was requested
    const frame = Math.floor(now / 80);       // about 12 drawings a second: they move in steps
    if (frame !== this.flyFrame) {
      this.flyFrame = frame;
      const f = stageFit();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.flies.width !== Math.round(f.vw * dpr) || this.flies.height !== Math.round(f.vh * dpr)) {
        this.flies.width = Math.round(f.vw * dpr);
        this.flies.height = Math.round(f.vh * dpr);
      }
      const ctx = this.flies.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, f.vw, f.vh);
        for (const fly of this.swarm) {
          fly.dir += (Math.random() - 0.5) * 0.9;
          fly.x += Math.cos(fly.dir) * fly.speed * 2.4;
          fly.y += Math.sin(fly.dir) * fly.speed * 1.5;
          if (fly.x < -12 || fly.x > STAGE_W + 12 || fly.y < -12 || fly.y > STAGE_H + 12) {
            fly.x = Math.random() * STAGE_W; fly.y = 20 + Math.random() * (STAGE_H - 60);
          }
          // blink in three steps, bright core inside a soft square of light
          const glow = Math.sin(frame * 0.09 * fly.speed + fly.phase);
          const level = glow > 0.45 ? 2 : glow > -0.25 ? 1 : 0;
          if (!level) continue;
          const px = Math.round((f.x + fly.x * f.s) * 2) / 2;
          const py = Math.round((f.y + fly.y * f.s) * 2) / 2;
          const halo = Math.max(4, Math.round(7 * f.s)), core = Math.max(2, Math.round(3 * f.s));
          ctx.fillStyle = level === 2 ? 'rgba(166, 201, 122, 0.24)' : 'rgba(166, 201, 122, 0.1)';
          ctx.fillRect(px - halo / 2, py - halo / 2, halo, halo);
          ctx.fillStyle = level === 2 ? '#fffde4' : 'rgba(255, 253, 228, 0.5)';
          ctx.fillRect(px - core / 2, py - core / 2, core, core);
        }
      }
    }
    this.flyRaf = requestAnimationFrame(this.drawFlies);
  };

  private build(): void {
    this.root = document.createElement('div');
    this.root.id = 'main-menu';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'DeepAmph — Digging Game');
    this.root.innerHTML = `
      <canvas class="menu-backdrop" aria-hidden="true"></canvas>
      <div class="menu-shade" aria-hidden="true"></div>
      <canvas class="menu-fireflies" aria-hidden="true"></canvas>
      <div class="menu-stage">
        <div class="px-shadow menu-hp" aria-hidden="true">
          <div class="px-frame px-frame--bar"><div class="px-wood px-wood--bar">
            <div class="px-track"><div class="px-segments"></div></div>
          </div></div>
        </div>
        <div class="px-shadow menu-panel">
          <div class="px-frame"><div class="px-wood">
            <div class="px-inner">
              <div class="menu-list" role="menu"></div>
              <p class="menu-caption"></p>
            </div>
          </div></div>
        </div>
        <div class="menu-toast"></div>
      </div>`;
    this.backdrop = this.root.querySelector('.menu-backdrop')!;
    this.flies = this.root.querySelector('.menu-fireflies')!;
    this.stage = this.root.querySelector('.menu-stage')!;
    // pixel icons and the pickaxe pointer for the whole interface
    installIcons();
    this.panel = this.root.querySelector('.menu-panel')!;
    this.list = this.root.querySelector('.menu-list')!;
    this.caption = this.root.querySelector('.menu-caption')!;
    this.toastEl = this.root.querySelector('.menu-toast')!;
    // first click/keypress unlocks WebAudio so the menu can tick
    this.root.addEventListener('pointerdown', () => this.ensureAudio());
    document.getElementById('app')!.appendChild(this.root);
  }

  /** Input is locked once a game starts; the resize listener stays until hide(). */
  private teardown(): void {
    window.removeEventListener('keydown', this.onKey);
    document.removeEventListener('fullscreenchange', this.refreshValues);
  }

  // ------------------------------------------------------------------ screen definitions
  private screenDefs(): Record<string, () => Screen> {
    const hasSave = this.save !== null;
    const readAddress = () => store.get(ADDR_KEY) || DEFAULT_SERVER_URL;
    const readName = () => store.get(NAME_KEY);
    const connect = () => this.start({
      mode: 'online',
      address: readAddress(),
      name: readName() || 'Player',
    });
    const toggle = (key: keyof Settings, hint: string): Item => ({
      id: key,
      label: key.toUpperCase(),
      hint,
      value: () => this.settings[key],
      toggle: () => this.setSetting(key, !this.settings[key]),
    });
    return {
      main: () => ({
        id: 'main',
        caption: this.errorMessage || undefined,
        items: [
          { id: 'new', label: 'NEW GAME', run: () => this.go('new') },
          { id: 'continue', label: 'CONTINUE', disabled: !hasSave, run: () => this.start({ mode: 'single' }) },
          { id: 'settings', label: 'SETTINGS', run: () => this.go('settings') },
          { id: 'exit', label: 'EXIT', run: () => this.exit() },
        ],
      }),
      new: () => ({
        id: 'new',
        compact: true,
        items: [
          {
            id: 'single', label: 'SOLO', hint: 'DIG ALONE. SAVE IN THE PAUSE MENU.',
            run: () => (hasSave ? this.go('confirm') : this.start({ mode: 'single', fresh: true })),
          },
          {
            id: 'coop', label: 'LOCAL CO-OP', hint: 'TWO PLAYERS ON ONE KEYBOARD.',
            run: () => this.start({ mode: 'coop', fresh: true }),
          },
          { id: 'online', label: 'ONLINE', hint: 'JOIN A GAME OVER THE NETWORK.', run: () => this.go('online') },
          { id: 'back', label: 'BACK', run: () => this.back() },
        ],
      }),
      confirm: () => ({
        id: 'confirm',
        compact: true,
        caption: 'A NEW GAME REPLACES YOUR SAVED WORLD.',
        select: 'no',
        items: [
          {
            id: 'yes', label: 'YES, NEW GAME',
            run: () => { deleteSave(); this.start({ mode: 'single', fresh: true }); },
          },
          { id: 'no', label: 'CANCEL', run: () => this.back() },
        ],
      }),
      online: () => ({
        id: 'online',
        compact: true,
        select: readName() ? 'connect' : undefined,
        items: [
          {
            id: 'address', label: 'SERVER',
            field: {
              placeholder: 'WS://HOST:PORT', maxlength: 64,
              get: readAddress, set: v => store.set(ADDR_KEY, v),
              submit: () => this.select('name', false),
            },
          },
          {
            id: 'name', label: 'NAME',
            field: {
              placeholder: 'PLAYER', maxlength: 16,
              get: readName, set: v => store.set(NAME_KEY, v),
              submit: connect,
            },
          },
          { id: 'connect', label: 'CONNECT', run: connect },
          { id: 'back', label: 'BACK', run: () => this.back() },
        ],
      }),
      settings: () => ({
        id: 'settings',
        compact: true,
        items: [
          toggle('music', 'GENERATIVE BACKGROUND MUSIC.'),
          toggle('sound', 'EFFECTS AND MENU SOUNDS.'),
          ...(document.fullscreenEnabled ? [{
            id: 'fullscreen', label: 'FULLSCREEN', hint: 'FILL THE WHOLE SCREEN.',
            value: isFullscreen, toggle: toggleFullscreen,
          }] : []),
          { id: 'back', label: 'BACK', run: () => this.back() },
        ],
      }),
    };
  }

  // ------------------------------------------------------------------ navigation
  private go(id: string): void {
    if (id !== 'main') this.errorMessage = '';
    if (this.screen) this.stack.push(this.screen.id);
    this.showScreen(this.screenDefs()[id]());
  }

  private back(): void {
    const prev = this.stack.pop();
    if (prev) this.showScreen(this.screenDefs()[prev]());
  }

  private showScreen(s: Screen): void {
    this.screen = s;
    // restore the last selection of this screen, else the first usable row
    const remembered = this.selected.get(s.id);
    const usable = s.items.filter(i => !i.disabled);
    const pick = usable.find(i => i.id === remembered)?.id
      ?? usable.find(i => i.id === s.select)?.id
      ?? usable[0]?.id ?? null;
    this.currentId = null;      // force a selection update
    this.renderList();
    this.select(pick, true);
  }

  private select(id: string | null, silent: boolean): void {
    const item = this.screen?.items.find(i => i.id === id && !i.disabled);
    if (!item || this.done) return;
    const changed = id !== this.currentId;
    this.currentId = id;
    this.selected.set(this.screen!.id, id!);
    for (const row of Array.from(this.list.children) as HTMLElement[]) {
      row.classList.toggle('is-selected', row.dataset.id === id);
    }
    this.updateCaption();
    if (!silent && changed) this.stepSound();
    // keep DOM focus on the selection so Enter and typing always act on it
    const row = this.rowEl(id!);
    const input = row.querySelector('input');
    if (input) { input.focus({ preventScroll: true }); input.select(); }
    else row.focus({ preventScroll: true });
  }

  private activate(id: string): void {
    const item = this.screen?.items.find(i => i.id === id);
    if (!item || this.done) return;
    if (item.disabled) {
      playSound('hit');
      this.toast(id === 'continue' ? 'NO SAVED GAME YET' : 'NOT AVAILABLE');
      return;
    }
    if (item.field) {
      this.select(id, true);
      return;
    }
    if (item.toggle) {
      playSound('craft');
      item.toggle();
      this.refreshValues();
      return;
    }
    playSound('build');
    item.run?.();
  }

  private start(choice: MenuChoice): void {
    this.done = true;
    this.teardown();
    this.root.classList.add('is-busy');
    (document.activeElement as HTMLElement | null)?.blur();
    this.resolveChoice?.(choice);
  }

  private exit(): void {
    window.close();
    // browsers only let a page close windows it opened itself
    setTimeout(() => { if (!this.done) this.toast('CLOSE THIS TAB TO EXIT THE GAME'); }, 200);
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.done || e.metaKey || e.ctrlKey || e.altKey) return;
    this.ensureAudio();
    const inInput = e.target instanceof HTMLInputElement;
    const k = e.key;
    // everything except the navigation keys belongs to the text field
    if (inInput && k !== 'ArrowUp' && k !== 'ArrowDown' && k !== 'Enter' && k !== 'Tab' && k !== 'Escape') return;
    const usable = (this.screen?.items ?? []).filter(i => !i.disabled);
    const index = usable.findIndex(i => i.id === this.currentId);
    const up = k === 'ArrowUp' || k === 'w' || k === 'W' || (k === 'Tab' && e.shiftKey);
    const down = k === 'ArrowDown' || k === 's' || k === 'S' || k === 'Tab';
    if (up || down) {
      e.preventDefault();
      if (usable.length) this.select(usable[(index + (up ? -1 : 1) + usable.length) % usable.length].id, false);
    } else if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      const item = this.screen?.items.find(i => i.id === this.currentId);
      if (inInput && item?.field) item.field.submit();
      else if (this.currentId) this.activate(this.currentId);
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      // cycles toggles; otherwise let browser caret/scroll keys through
      const item = this.screen?.items.find(i => i.id === this.currentId);
      if (item?.toggle) { e.preventDefault(); this.activate(item.id); }
    } else if (k === 'Escape' || k === 'Backspace') {
      if (this.stack.length) { e.preventDefault(); playSound('step'); this.back(); }
    }
  };

  private layout = (): void => {
    const f = stageFit();
    applyFit(this.stage, f);
    fitLoadingScreen();
    if (artwork) {
      const [bandR, bandB] = drawBackdrop(this.backdrop, artwork, f);
      // fade the letterbox bands towards the screen edges
      this.root.style.setProperty('--band-x', `${Math.max(f.x, bandR)}px`);
      this.root.style.setProperty('--band-y', `${Math.max(f.y, bandB)}px`);
    }
  };

  // ------------------------------------------------------------------ rendering
  private renderHp(): void {
    const p = this.save?.player;
    const ratio = p && p.maxHealth > 0 ? Math.min(1, Math.max(0, p.health / p.maxHealth)) : 1;
    const scaled = ratio * HP_SEGMENTS;
    const full = Math.floor(scaled);
    const frac = scaled - full;
    const segs = this.stage.querySelector('.px-segments')!;
    segs.innerHTML = '';
    for (let i = 0; i < HP_SEGMENTS; i++) {
      const seg = document.createElement('span');
      const partial = i === full && frac > 0.05;
      seg.className = `px-seg${i < full ? '' : partial ? ' is-partial' : ' is-empty'}`;
      seg.style.setProperty('--frac', String(partial ? frac : 1));
      segs.appendChild(seg);
    }
  }

  private renderList(): void {
    const s = this.screen!;
    this.list.className = `menu-list${s.compact ? ' menu-list--compact' : ''}`;
    this.panel.classList.toggle('is-compact', !!s.compact);
    this.list.replaceChildren(...s.items.map(item => this.buildRow(item)));
    this.refreshValues();
    // restart the entrance animation for the new contents
    void this.list.offsetWidth;
    this.list.classList.add('is-entering');
  }

  private buildRow(item: Item): HTMLElement {
    const row = document.createElement('div');
    row.className = 'menu-item' + (item.disabled ? ' is-disabled' : '');
    row.dataset.id = item.id;
    row.tabIndex = -1;
    row.innerHTML = '<span class="menu-cursor"></span>';
    if (item.field) {
      const f = item.field;
      row.classList.add('menu-item--field');
      const label = document.createElement('label');
      label.className = 'menu-field-label';
      label.textContent = item.label;
      const input = document.createElement('input');
      input.className = 'px-input';
      input.type = 'text';
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.placeholder = f.placeholder;
      input.maxLength = f.maxlength;
      input.value = f.get();
      input.setAttribute('aria-label', item.label);
      label.htmlFor = input.id = `menu-field-${item.id}`;
      input.addEventListener('input', () => f.set(input.value.trim()));
      row.append(label, input);
    } else {
      row.setAttribute('role', 'menuitem');
      if (item.disabled) row.setAttribute('aria-disabled', 'true');
      const text = document.createElement('span');
      text.textContent = item.label;
      row.appendChild(text);
      if (item.value) {
        const value = document.createElement('span');
        value.className = 'menu-value';
        row.appendChild(value);
      }
    }
    row.addEventListener('pointerenter', () => { if (!item.disabled) this.select(item.id, false); });
    row.addEventListener('click', () => this.activate(item.id));
    return row;
  }

  private rowEl(id: string): HTMLElement {
    return this.list.querySelector(`[data-id="${id}"]`) as HTMLElement;
  }

  private updateCaption(): void {
    const s = this.screen;
    if (!s || !this.currentId) return;
    const hint = s.items.find(i => i.id === this.currentId)?.hint;
    const isError = s.id === 'main' && !hint && !!this.errorMessage;
    this.caption.textContent = hint ?? s.caption ?? '';
    this.caption.classList.toggle('is-error', isError);
  }

  private refreshValues = (): void => {
    if (!this.screen) return;
    for (const item of this.screen.items) {
      if (!item.value) continue;
      const on = item.value();
      const value = this.rowEl(item.id).querySelector('.menu-value')!;
      value.textContent = on ? 'ON' : 'OFF';
      value.classList.toggle('is-off', !on);
    }
  }

  private toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('is-shown');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-shown'), 2600);
  }

  // ------------------------------------------------------------------ settings & sound
  private setSetting(key: keyof Settings, value: boolean): void {
    this.settings[key] = value;
    saveSettings(this.settings);
    applySettings(this.settings);
  }

  private ensureAudio(): void {
    if (this.audioStarted) return;
    this.audioStarted = true;
    initAudio();
  }

  private stepSound(): void {
    const now = performance.now();
    if (now - this.lastStepAt < 40) return;
    this.lastStepAt = now;
    playSound('step');
  }
}

// ------------------------------------------------------------------ module API
let menu: Menu | null = null;
let preparing: Promise<void> | null = null;
let artwork: HTMLImageElement | null = null;
let artwork2x: HTMLImageElement | null = null;

/** From this stage scale on, the artwork is drawn anti-aliased from the 2x file. */
const HD_SCALE = 1.5;

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Decodes an image; resolves to null if it fails or takes longer than 3 s. */
async function decode(url: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = url;
  const ok = await Promise.race([img.decode().then(() => true, () => false), sleep(3000).then(() => false)]);
  return ok ? img : null;
}

/** Placement of the 1280x720 stage inside the viewport. */
interface StageFit {
  vw: number; vh: number;
  s: number;      // uniform scale
  x: number; y: number;   // top-left corner, on whole device pixels
}

/**
 * "Contain": the smaller axis decides, so the whole composition stays
 * visible; the corner is snapped so DOM and canvas line up exactly.
 */
function stageFit(): StageFit {
  const vw = Math.max(1, window.innerWidth), vh = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  const s = Math.min(vw / STAGE_W, vh / STAGE_H);
  return { vw, vh, s, x: snap((vw - STAGE_W * s) / 2), y: snap((vh - STAGE_H * s) / 2) };
}

function applyFit(el: HTMLElement, f: StageFit): void {
  el.style.setProperty('--stage-x', `${f.x}px`);
  el.style.setProperty('--stage-y', `${f.y}px`);
  el.style.setProperty('--stage-scale', f.s.toFixed(4));
}

/** Keep the loading screen on the menu's grid (also before the menu exists). */
export function fitLoadingScreen(): void {
  const el = document.getElementById('loading');
  if (el) applyFit(el, stageFit());
}

/**
 * Paints the artwork fitted into the viewport (nearest-neighbour, like the
 * rest of the pixel UI). Whatever exceeds the 16:9 area is filled by
 * stretching the artwork's outermost pixel rows/columns, so the cave walls
 * simply continue into the bands. Returns the band widths on the right and
 * below the artwork.
 */
function drawBackdrop(canvas: HTMLCanvasElement, img: HTMLImageElement, f: StageFit): [number, number] {
  const { vw, vh, s, x, y } = f;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return [0, 0];
  const w = STAGE_W * s, h = STAGE_H * s;
  // up to 1.5x the artwork is shown pixel for pixel; larger than that the
  // anti-aliased 2x rendering is smoothed in, so pixels do not become hard blocks
  const large = s > HD_SCALE && artwork2x !== null;
  const src = large ? artwork2x! : img;
  const iw = src.naturalWidth, ih = src.naturalHeight;
  const E = (4 * iw) / STAGE_W;   // 4 stage pixels stretched into the bands
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = large;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, E, ih, 0, 0, x, vh);                                 // left band
  ctx.drawImage(src, iw - E, 0, E, ih, x + w, 0, vw - w - x, vh);               // right band
  ctx.drawImage(src, 0, 0, iw, E, 0, 0, vw, y);                                 // top band
  ctx.drawImage(src, 0, ih - E, iw, E, 0, y + h, vw, vh - h - y);               // bottom band
  ctx.drawImage(src, x, y, w, h);                                               // the artwork
  return [vw - w - x, vh - h - y];
}

/**
 * Decode the backdrops and load the menu font so the menu can appear without
 * a flash of unstyled text. Safe to call repeatedly; never rejects.
 */
export function prepareMenu(): Promise<void> {
  if (!preparing) {
    preparing = (async () => {
      artwork = await decode(bgUrl);
      artwork2x = await decode(bgUrl2x);
      // the @font-face rule only exists once the stylesheet (and its @import) is parsed
      const deadline = performance.now() + 2500;
      while (performance.now() < deadline) {
        try {
          const faces = await document.fonts.load(FONT);
          if (faces.length > 0 && document.fonts.check(FONT)) break;
        } catch { /* retry until the deadline */ }
        await sleep(100);
      }
    })();
  }
  return preparing;
}

export function showMenu(errorMessage = ''): Promise<MenuChoice> {
  if (!menu) menu = new Menu();
  return menu.show(errorMessage);
}

/** Fade the menu out and drop it from the layout once the game is running. */
export function hideMenu(): void {
  menu?.hide();
}
