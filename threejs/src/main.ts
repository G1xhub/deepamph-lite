// Bootstrap: main menu, then loading screen (its progress bar takes the HP
// bar's place in the menu), then the game loop. A failed init (e.g.
// unreachable server) reloads back into the menu with an error message
// stashed in sessionStorage.

import { Game } from './game';
import { showMenu, hideMenu, prepareMenu, fitLoadingScreen, consumeMenuError } from './menu';
import type { MenuChoice } from './menu';
import { loadSettings, applySettings } from './settings';

const loading = document.getElementById('loading')!;
const fill = document.getElementById('loading-fill')!;
const text = document.getElementById('loading-text')!;

function setProgress(f: number, label: string): void {
  fill.style.width = `${Math.round(Math.min(1, f) * 100)}%`;
  text.textContent = label;
}

function setLoadingVisible(v: boolean): void {
  loading.classList.toggle('hidden', !v);
}

async function boot(): Promise<void> {
  applySettings(loadSettings());
  // the loading bar shares the menu's 1280x720 grid: keep it fitted on its own
  window.addEventListener('resize', fitLoadingScreen);
  fitLoadingScreen();
  const lastError = consumeMenuError();
  for (;;) {
    // the loading overlay starts visible (static HTML) — keep it up until the
    // menu's backdrop and font are ready, then swap it for the menu
    await prepareMenu();
    setLoadingVisible(false);
    const choice: MenuChoice = await showMenu(lastError);
    // from now on the bar sits in the menu instead of covering it
    loading.classList.add('over-menu');
    setLoadingVisible(true);
    const game = new Game();
    try {
      await game.init(setProgress, choice);
    } catch (e) {
      // a half-initialized Game (WebGL context, listeners, sockets) is not
      // worth tearing down — reload cleanly back into the menu
      console.error('Fatal init error', e);
      const msg = e instanceof Error ? e.message : String(e);
      try { sessionStorage.setItem('deepamph_menu_error', msg); } catch { /* ignore */ }
      location.reload();
      return;
    }
    setLoadingVisible(false);
    hideMenu();
    (window as any).__game = game;
    game.start();
    return;
  }
}

boot();
