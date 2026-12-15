/**
 * Firebase Cloud Messaging (FCM HTTP v1) Browser Push Module
 * - Lazy-loads Firebase Compat SDK (10.14.0) only when push is granted or requested.
 * - Never auto-prompts Notification.requestPermission() on page load (no browser spam).
 * - Deduplicates foreground alerts against WebSocket toasts so hazards never double-pop.
 */
import { CONFIG } from './config.js';
import { appState } from './state.js';
import { registerFcmToken } from './api.js';
import { loadAndRenderAlerts, setUnreadDot, showToast } from './notifications.js';

const FIREBASE_APP_CDN = 'https://www.gstatic.com/firebasejs/10.14.0/firebase-app-compat.js';
const FIREBASE_MSG_CDN = 'https://www.gstatic.com/firebasejs/10.14.0/firebase-messaging-compat.js';

let sdkLoadPromise = null;
let messagingInstance = null;
let foregroundBound = false;
let backendFcmReady = null; // null = checking, true = ready, false = not configured
let fcmState = 'checking'; // 'checking' | 'active' | 'ready' | 'denied' | 'unsupported' | 'backend_off' | 'error'

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === '1') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      script.dataset.loaded = '1';
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureFirebaseMessaging() {
  if (messagingInstance) return messagingInstance;

  if (!sdkLoadPromise) {
    sdkLoadPromise = (async () => {
      await loadScript(FIREBASE_APP_CDN);
      await loadScript(FIREBASE_MSG_CDN);
    })();
  }
  await sdkLoadPromise;

  if (typeof window.firebase === 'undefined') {
    throw new Error('Firebase SDK failed to initialize.');
  }

  if (!window.firebase.apps || window.firebase.apps.length === 0) {
    window.firebase.initializeApp(CONFIG.firebase);
  }

  messagingInstance = window.firebase.messaging();
  bindForegroundHandler(messagingInstance);
  return messagingInstance;
}

function bindForegroundHandler(messaging) {
  if (foregroundBound || !messaging) return;
  foregroundBound = true;

  messaging.onMessage((payload) => {
    const data = (payload && payload.data) || {};
    const notif = (payload && payload.notification) || {};
    const node = data.node || 'lab';
    const state = data.state !== undefined && data.state !== '' ? Number(data.state) : null;

    setUnreadDot(true);
    if (appState.alerts.drawerOpen) {
      loadAndRenderAlerts();
    }

    const title = notif.title || 'Lab Safety Alert';
    const body = notif.body || '';
    const text = body ? `${title}: ${body}` : title;
    const dedupeKey = state !== null ? `state:${node}:${state}` : `fcm:${title}:${body}`;
    const toastType = state === 0 ? 'success' : state === 4 ? 'info' : state >= 2 ? 'error' : 'warn';

    // Shares the exact same dedupeKey as WebSocket notifyStateTransition() to prevent double popups
    showToast(text, {
      type: toastType,
      durationMs: 6000,
      dedupeKey,
      cooldownMs: 10000
    });
  });
}

function isPushSupported() {
  const isSecure = window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  return (
    isSecure &&
    typeof window.Notification !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

function isFirebaseConfigured() {
  return Boolean(CONFIG.firebase && CONFIG.firebase.apiKey && CONFIG.firebase.projectId && CONFIG.fcmVapidKey);
}

function renderFcmStatusUi() {
  const pill = document.getElementById('drawerFcmStatus');
  const btn = document.getElementById('enableFcmBtn');
  if (!pill) return;

  pill.className = 'channel-pill';
  if (btn) btn.classList.add('hidden');

  if (!isFirebaseConfigured()) {
    pill.classList.add('pill-warn');
    pill.textContent = 'Not Configured';
    return;
  }

  if (!isPushSupported()) {
    pill.classList.add('pill-neutral');
    pill.textContent = 'Browser Unsupported';
    return;
  }

  if (backendFcmReady === false) {
    pill.classList.add('pill-warn');
    pill.textContent = 'Backend Pending';
    return;
  }

  if (Notification.permission === 'denied') {
    pill.classList.add('pill-err');
    pill.textContent = 'Blocked in Browser';
    return;
  }

  if (fcmState === 'active') {
    pill.classList.add('pill-ok');
    pill.textContent = 'Active (Always On)';
    return;
  }

  if (fcmState === 'registering') {
    pill.classList.add('pill-neutral');
    pill.textContent = 'Enabling...';
    return;
  }

  if (fcmState === 'error') {
    pill.classList.add('pill-warn');
    pill.textContent = 'Retry Needed';
    if (btn) btn.classList.remove('hidden');
    return;
  }

  // Permission not yet requested ('default') or awaiting registration
  pill.classList.add('pill-neutral');
  pill.textContent = 'Not Enabled Yet';
  if (btn) btn.classList.remove('hidden');
}

async function subscribeCurrentBrowser({ interactive = false } = {}) {
  if (!isFirebaseConfigured() || !isPushSupported()) {
    renderFcmStatusUi();
    return;
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    if (!interactive) {
      fcmState = 'ready';
      renderFcmStatusUi();
      return;
    }
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    fcmState = 'denied';
    renderFcmStatusUi();
    if (interactive) {
      showToast('Browser notifications are blocked. Allow notifications in your browser site settings.', {
        type: 'warn',
        dedupeKey: 'fcm-denied'
      });
    }
    return;
  }

  fcmState = 'registering';
  renderFcmStatusUi();

  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;

    const messaging = await ensureFirebaseMessaging();
    const token = await messaging.getToken({
      vapidKey: CONFIG.fcmVapidKey,
      serviceWorkerRegistration: registration
    });

    if (!token) {
      throw new Error('Could not obtain FCM registration token from browser.');
    }

    let previousToken = null;
    try {
      previousToken = localStorage.getItem(CONFIG.storageKeys.fcmToken);
    } catch {
      previousToken = null;
    }

    // Subscribe token on Node-RED (always register when interactive or when token is new/rotated)
    if (interactive || previousToken !== token) {
      await registerFcmToken(token);
      try {
        localStorage.setItem(CONFIG.storageKeys.fcmToken, token);
      } catch {
        // ignore storage errors
      }
    }

    fcmState = 'active';
    renderFcmStatusUi();

    if (interactive) {
      showToast('Browser Push Alerts (FCM) enabled for this device!', {
        type: 'success',
        dedupeKey: 'fcm-enabled'
      });
    }
  } catch (err) {
    console.warn('[FCM] Registration failed:', err);
    fcmState = 'error';
    renderFcmStatusUi();
    if (interactive) {
      showToast(`Could not enable push alerts: ${err.message}`, {
        type: 'error',
        dedupeKey: 'fcm-error'
      });
    }
  }
}

export function updateBackendFcmStatus(fcmInfo) {
  if (fcmInfo && typeof fcmInfo.ready === 'boolean') {
    backendFcmReady = fcmInfo.ready;
    renderFcmStatusUi();
  }
}

export function initFcmNotifications() {
  const enableBtn = document.getElementById('enableFcmBtn');
  if (enableBtn) {
    enableBtn.addEventListener('click', async () => {
      enableBtn.disabled = true;
      try {
        await subscribeCurrentBrowser({ interactive: true });
      } finally {
        enableBtn.disabled = false;
      }
    });
  }

  renderFcmStatusUi();

  // If user already granted browser push previously, silently attach foreground handler & ensure token stays fresh
  if (isFirebaseConfigured() && isPushSupported() && Notification.permission === 'granted') {
    subscribeCurrentBrowser({ interactive: false });
  }
}
