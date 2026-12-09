/**
 * Live Telemetry WebSocket Client (wss://lab-api.ikmaliman.my/ws/telemetry)
 * Uses silent exponential backoff (2s -> 30s max) with zero toast spam and clean teardown.
 */
import { CONFIG } from './config.js';

export class TelemetrySocket {
  constructor({ onOpen, onMessage, onClose }) {
    this.onOpen = onOpen || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onClose = onClose || (() => {});

    this.ws = null;
    this.reconnectTimer = null;
    this.retryDelay = CONFIG.wsInitialDelayMs;
    this.stopped = false;

    this._handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !this.stopped && !this.isOpen()) {
        this.retryDelay = CONFIG.wsInitialDelayMs;
        this.connect();
      }
    };
    document.addEventListener('visibilitychange', this._handleVisibilityChange);
  }

  isOpen() {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  connect() {
    if (this.stopped) return;
    this._clearTimer();

    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }

    let socket;
    try {
      socket = new WebSocket(CONFIG.wsTelemetryUrl);
    } catch {
      this._scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      this.retryDelay = CONFIG.wsInitialDelayMs;
      this.onOpen();
    };

    socket.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed && typeof parsed === 'object') {
          this.onMessage(parsed);
        }
      } catch {
        // Ignore non-JSON frames silently
      }
    };

    socket.onerror = () => {
      // onclose handles reconnect silently
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.onClose();
      this._scheduleReconnect();
    };
  }

  _clearTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  _scheduleReconnect() {
    if (this.stopped) return;
    this._clearTimer();
    const jitter = Math.floor(Math.random() * 500);
    const delay = this.retryDelay + jitter;
    this.retryDelay = Math.min(CONFIG.wsMaxDelayMs, Math.round(this.retryDelay * 1.8));
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  destroy() {
    this.stopped = true;
    this._clearTimer();
    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
