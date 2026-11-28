// Browser-side WebSocket client for the standalone multiplayer server.
// Owns connect/handshake, the incoming message queue (the Game applies
// queued messages at the start of each fixed tick so sim changes stay
// ordered) and the outgoing player-state throttle.

import type { ClientMsg, ServerMsg, WelcomeMsg, PlayerNetState } from './protocol';

const CONNECT_TIMEOUT_MS = 10_000;
const STATE_INTERVAL_MS = 50;   // 20 Hz

export class NetClient {
  private ws: WebSocket | null = null;
  private pending: ServerMsg[] = [];
  private lastStateAt = 0;
  playerId = -1;
  connected = false;
  /** Set when the socket drops unexpectedly; Game may surface it. */
  onClose: (() => void) | null = null;

  /**
   * Connect and complete the hello/welcome handshake.
   * Resolves with the welcome payload; rejects on error/timeout.
   */
  connect(
    address: string,
    name: string,
    onProgress: (frac: number, label: string) => void
  ): Promise<WelcomeMsg> {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(address);
      } catch (e) {
        reject(new Error(`Ungültige Adresse: ${address}`));
        return;
      }
      this.ws = ws;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { ws.close(); } catch { /* ignore */ }
        reject(new Error('Zeitüberschreitung beim Verbinden'));
      }, CONNECT_TIMEOUT_MS);

      ws.onopen = () => {
        onProgress(0.1, 'Handshake…');
        ws.send(JSON.stringify({ t: 'hello', name } satisfies ClientMsg));
      };
      ws.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Verbindung zu ${address} fehlgeschlagen`));
      };
      ws.onclose = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(new Error('Verbindung vom Server geschlossen (läuft er?)'));
        } else if (this.connected) {
          this.connected = false;
          this.onClose?.();
        }
      };
      ws.onmessage = (ev) => {
        let msg: ServerMsg;
        try {
          msg = JSON.parse(ev.data as string) as ServerMsg;
        } catch {
          return;   // ignore malformed frames
        }
        if (msg.t === 'welcome') {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.connected = true;
          this.playerId = msg.playerId;
          onProgress(0.2, 'Welt wird empfangen…');
          resolve(msg);
          return;
        }
        this.pending.push(msg);
      };
    });
  }

  send(msg: ClientMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  /** Throttled own-player state broadcast (20 Hz). */
  sendState(s: PlayerNetState, nowMs: number): void {
    if (nowMs - this.lastStateAt < STATE_INTERVAL_MS) return;
    this.lastStateAt = nowMs;
    this.send({ t: 'state', s });
  }

  /** All received non-welcome messages, in order. */
  drain(): ServerMsg[] {
    const p = this.pending;
    this.pending = [];
    return p;
  }

  close(): void {
    this.connected = false;
    this.onClose = null;
    try { this.ws?.close(); } catch { /* ignore */ }
    this.ws = null;
  }
}
