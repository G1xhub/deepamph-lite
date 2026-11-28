// Player settings edited in the main menu (localStorage). Applied to the
// audio synth as soon as they are loaded or toggled.

import { setSoundEnabled, setMusicEnabled } from './sound';

export interface Settings {
  music: boolean;
  sound: boolean;
}

const KEY = 'deepamph_settings_v1';

const DEFAULTS: Settings = { music: true, sound: true };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const data = JSON.parse(raw) as Partial<Settings>;
    return {
      music: typeof data.music === 'boolean' ? data.music : DEFAULTS.music,
      sound: typeof data.sound === 'boolean' ? data.sound : DEFAULTS.sound,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function applySettings(s: Settings): void {
  setSoundEnabled(s.sound);
  setMusicEnabled(s.music);
}
