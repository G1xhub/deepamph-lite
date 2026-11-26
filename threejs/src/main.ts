// Bootstrap: loading screen with progress, then start the game loop.

import { Game } from './game';

const loading = document.getElementById('loading')!;
const fill = document.getElementById('loading-fill')!;
const text = document.getElementById('loading-text')!;

function setProgress(f: number, label: string): void {
  fill.style.width = `${Math.round(Math.min(1, f) * 100)}%`;
  text.textContent = label;
}

async function boot(): Promise<void> {
  const game = new Game();
  try {
    await game.init(setProgress);
  } catch (e) {
    console.error('Fatal init error', e);
    text.textContent = 'Failed to start — check console (F12)';
    return;
  }
  loading.classList.add('hidden');
  setTimeout(() => loading.remove(), 600);
  (window as any).__game = game;
  game.start();
}

boot();
