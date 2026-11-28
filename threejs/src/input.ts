// Per-player input sources.
//
// Player 1 keeps the classic scheme (WASD + mouse). Player 2 in local co-op
// has no mouse: arrows move, IJKL drives a virtual world-space cursor,
// U/O act (mine/place) and the numpad selects the hotbar. The virtual cursor
// lives in world coordinates so the existing Interaction.updateTarget()
// range gating works unchanged.

import type { InputState } from './sim/entities';

export interface InputFrame {
  input: InputState;                    // movement
  cursor: { x: number; y: number };     // world coordinates
  mine: boolean;                        // primary action held
  place: boolean;                       // secondary action held
}

export type InputAction =
  | { type: 'selectSlot'; slot: number }
  | { type: 'consume' }
  | { type: 'cast' }
  | { type: 'cycleSpell' };

const IDLE_FRAME: InputFrame = {
  input: { left: false, right: false, jump: false, shift: false },
  cursor: { x: 0, y: 0 },
  mine: false,
  place: false,
};

export abstract class InputSource {
  /** Per-tick bookkeeping (virtual cursor movement etc.). */
  abstract update(dtMs: number): void;
  /** Poll the current movement/cursor/button state. */
  abstract frame(): InputFrame;
  /** Drain one-shot actions (key presses) since the last call. */
  abstract drainActions(): InputAction[];
  /** Remove event listeners. */
  abstract detach(): void;
}

// ----------------------------------------------------------------------------
// Player 1 — keyboard movement + mouse aiming
// ----------------------------------------------------------------------------
export class MouseKeyboardInput extends InputSource {
  private keys = new Set<string>();
  private mouse = { x: 0, y: 0, left: false, right: false };

  constructor(
    private screenToWorld: (sx: number, sy: number) => { x: number; y: number },
    private useArrows: boolean          // single-player keeps arrows as WASD aliases
  ) {
    super();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    canvas.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mouseleave', this.onMouseLeave);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    canvas.addEventListener('contextmenu', prevent);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onMouseMove = (e: MouseEvent) => {
    const r = (e.target as HTMLElement).getBoundingClientRect();
    this.mouse.x = e.clientX - r.left;
    this.mouse.y = e.clientY - r.top;
  };
  private onMouseLeave = () => { this.mouse.left = this.mouse.right = false; };
  private onMouseDown = (e: MouseEvent) => {
    if (e.button === 0) this.mouse.left = true;
    if (e.button === 2) this.mouse.right = true;
  };
  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouse.left = false;
    if (e.button === 2) this.mouse.right = false;
  };

  update(_dtMs: number): void { /* mouse cursor needs no ticking */ }

  frame(): InputFrame {
    const k = this.keys;
    const cur = this.screenToWorld(this.mouse.x, this.mouse.y);
    return {
      input: {
        left: k.has('KeyA') || (this.useArrows && k.has('ArrowLeft')),
        right: k.has('KeyD') || (this.useArrows && k.has('ArrowRight')),
        jump: k.has('KeyW') || k.has('Space') || (this.useArrows && k.has('ArrowUp')),
        shift: k.has('ShiftLeft') || k.has('ShiftRight'),
      },
      cursor: cur,
      mine: this.mouse.left,
      place: this.mouse.right,
    };
  }

  drainActions(): InputAction[] { return []; }   // hotbar & UI shortcuts are Game-owned
  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mouseup', this.onMouseUp);
  }
}

// ----------------------------------------------------------------------------
// Player 2 — full keyboard scheme with a virtual world cursor
// ----------------------------------------------------------------------------
const CURSOR_SPEED = 24;   // tiles per second

export class KeyboardInput extends InputSource {
  private keys = new Set<string>();
  private pressed = new Set<string>();   // edge-triggered, drained each tick
  private cx: number;
  private cy: number;
  private cursorInit = false;

  constructor(private getSpawn: () => { x: number; y: number }) {
    super();
    this.cx = 0; this.cy = 0;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (!P2_KEYS.has(code)) return;
    if (code.startsWith('Arrow')) e.preventDefault();   // avoid page scroll
    if (!this.keys.has(code)) this.pressed.add(code);
    this.keys.add(code);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };

  update(dtMs: number): void {
    if (!this.cursorInit) {
      const s = this.getSpawn();
      this.cx = s.x; this.cy = s.y;
      this.cursorInit = true;
    }
    const k = this.keys;
    const dx = (k.has('KeyL') ? 1 : 0) - (k.has('KeyJ') ? 1 : 0);
    const dy = (k.has('KeyK') ? 1 : 0) - (k.has('KeyI') ? 1 : 0);
    if (dx || dy) {
      const len = Math.hypot(dx, dy) || 1;
      this.cx += (dx / len) * CURSOR_SPEED * (dtMs / 1000);
      this.cy += (dy / len) * CURSOR_SPEED * (dtMs / 1000);
    }
  }

  frame(): InputFrame {
    const k = this.keys;
    return {
      input: {
        left: k.has('ArrowLeft'),
        right: k.has('ArrowRight'),
        jump: k.has('ArrowUp'),
        shift: false,
      },
      cursor: { x: this.cx, y: this.cy },
      mine: k.has('KeyU'),
      place: k.has('KeyO'),
    };
  }

  drainActions(): InputAction[] {
    const out: InputAction[] = [];
    for (const code of this.pressed) {
      if (code.startsWith('Numpad')) {
        const digit = Number(code.slice(6));
        if (digit >= 1 && digit <= 9) out.push({ type: 'selectSlot', slot: digit - 1 });
      } else if (code === 'KeyY') {
        out.push({ type: 'consume' });
      } else if (code === 'KeyH') {
        out.push({ type: 'cast' });
      } else if (code === 'KeyN') {
        out.push({ type: 'cycleSpell' });
      }
    }
    this.pressed.clear();
    return out;
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }
}

const P2_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyO', 'KeyY', 'KeyH', 'KeyN',
  ...Array.from({ length: 9 }, (_, i) => `Numpad${i + 1}`),
]);

export { IDLE_FRAME };

function prevent(e: Event): void { e.preventDefault(); }
