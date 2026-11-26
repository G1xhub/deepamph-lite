// Compact WebAudio synth for SFX + generative pentatonic background music
// (port of the original's sound.ts ideas, trimmed).

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicTimer: number | null = null;

export function initAudio(): void {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.16;
    musicGain.connect(master);
  } catch { /* audio unavailable */ }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0): void {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
  g.gain.value = vol;
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g); g.connect(master);
  o.start();
  o.stop(ctx.currentTime + dur + 0.02);
}

function noise(dur: number, vol: number, freq = 800): void {
  if (!ctx || !master) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master);
  src.start();
}

export function playSound(name: string): void {
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  switch (name) {
    case 'mine': noise(0.12, 0.35, 700); tone(120, 0.08, 'square', 0.12, -40); break;
    case 'build': tone(660, 0.06, 'square', 0.14); tone(880, 0.05, 'square', 0.08); break;
    case 'hit': noise(0.08, 0.3, 1400); tone(200, 0.08, 'sawtooth', 0.16, -80); break;
    case 'jump': tone(300, 0.12, 'square', 0.1, 220); break;
    case 'step': noise(0.04, 0.08, 500); break;
    case 'levelup':
      tone(523, 0.12, 'square', 0.14); setTimeout(() => tone(659, 0.12, 'square', 0.14), 110);
      setTimeout(() => tone(784, 0.2, 'square', 0.16), 220);
      break;
    case 'drink': tone(400, 0.1, 'sine', 0.14, 300); break;
    case 'hurt': tone(180, 0.15, 'sawtooth', 0.2, -100); break;
    case 'death': tone(300, 0.5, 'sawtooth', 0.2, -250); break;
    case 'craft': tone(520, 0.08, 'triangle', 0.14); setTimeout(() => tone(780, 0.08, 'triangle', 0.12), 70); break;
  }
}

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export function startMusic(): void {
  if (!ctx || !musicGain || musicTimer !== null) return;
  const step = () => {
    if (!ctx || !musicGain) return;
    const f = SCALE[Math.floor(Math.random() * SCALE.length)];
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    o.connect(g); g.connect(musicGain);
    o.start(); o.stop(ctx.currentTime + 1.3);
  };
  musicTimer = window.setInterval(() => {
    if (Math.random() > 0.25) step();
  }, 900);
}

export function stopMusic(): void {
  if (musicTimer !== null) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}
