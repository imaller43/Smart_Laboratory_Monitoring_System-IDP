/**
 * Anti-Spam Toast Notifications & Read-Only Safety Alerts Drawer
 * - Notifications are always-on (no on/off disable toggle).
 * - Toasts are deduplicated, capped at 3 visible at once, and XSS-safe (textContent only).
 */
import { SAFETY_STATES, formatTimestampMYT } from './config.js';
import { appState } from './state.js';
import { fetchAlerts } from './api.js';

const MAX_VISIBLE_TOASTS = 3;
const recentToastMap = new Map(); // dedupeKey -> timestamp ms

export function showToast(message, { type = 'info', durationMs = 3600, dedupeKey = null, cooldownMs = 5000 } = {}) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const key = dedupeKey || `${type}:${message}`;
  const now = Date.now();
  const prevTime = recentToastMap.get(key);
  if (prevTime && now - prevTime < cooldownMs) {
    return; // Suppress duplicate toast spam
  }
  recentToastMap.set(key, now);

  // Enforce hard cap on visible toasts
  while (container.children.length >= MAX_VISIBLE_TOASTS) {
    container.firstElementChild.remove();
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const content = document.createElement('div');
  content.className = 'toast-content';

  const icon = document.createElement('i');
  const iconClass =
    type === 'success'
      ? 'fa-solid fa-circle-check'
      : type === 'warn'
        ? 'fa-solid fa-triangle-exclamation'
        : type === 'error'
          ? 'fa-solid fa-circle-exclamation'
          : 'fa-solid fa-circle-info';
  icon.className = iconClass;
  icon.setAttribute('aria-hidden', 'true');

  const span = document.createElement('span');
  span.textContent = String(message);

  content.appendChild(icon);
  content.appendChild(span);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.textContent = '×';

  const dismiss = () => {
    if (!toast.isConnected) return;
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.22s ease-out';
    setTimeout(() => toast.remove(), 220);
  };

  closeBtn.addEventListener('click', dismiss);

  toast.appendChild(content);
  toast.appendChild(closeBtn);
  container.appendChild(toast);

  setTimeout(dismiss, durationMs);
}

/**
 * Edge-triggered (RBE) UI alert toast: fires ONLY on safety state transitions.
 */
export function notifyStateTransition(node, prevState, nextState, roomLabel) {
  if (prevState === null || prevState === undefined) {
    // On first load, only alert once if active room is already in a hazard state
    if (nextState > 0 && node === appState.activeNode) {
      const cfg = SAFETY_STATES[nextState];
      setUnreadDot(true);
      showToast(`${roomLabel || node}: ${cfg ? cfg.shortLabel : `State ${nextState}`} active`, {
        type: nextState >= 2 ? 'error' : 'warn',
        durationMs: 5500,
        dedupeKey: `boot-hazard:${node}:${nextState}`,
        cooldownMs: 30000
      });
    }
    return;
  }

  if (prevState === nextState) return;

  const targetName = roomLabel || node;
  if (nextState === 0 && prevState > 0) {
    showToast(`${targetName} returned to NORMAL (State 0)`, {
      type: 'success',
      durationMs: 4500,
      dedupeKey: `state:${node}:0`,
      cooldownMs: 8000
    });
    return;
  }

  if (nextState > 0) {
    setUnreadDot(true);
    const cfg = SAFETY_STATES[nextState];
    showToast(`${targetName}: ${cfg ? cfg.title : `State ${nextState}`}`, {
      type: nextState === 4 ? 'info' : nextState >= 2 ? 'error' : 'warn',
      durationMs: 6000,
      dedupeKey: `state:${node}:${nextState}`,
      cooldownMs: 10000
    });
  }
}

export function setUnreadDot(hasUnread) {
  appState.alerts.hasUnread = hasUnread;
  const dot = document.getElementById('notificationDot');
  if (dot) {
    dot.classList.toggle('hidden', !hasUnread);
  }
}

/* ==========================================================================
   Read-Only Safety Alerts & Telegram Status Drawer
   ========================================================================== */
export function updateTelegramStatusBadge(status) {
  appState.telegramStatus = status || 'unknown';
  const pill = document.getElementById('drawerTelegramStatus');
  if (!pill) return;

  pill.className = 'channel-pill';
  if (status === 'connected') {
    pill.classList.add('pill-ok');
    pill.textContent = 'Connected (Always On)';
  } else if (status === 'not_configured') {
    pill.classList.add('pill-warn');
    pill.textContent = 'Not Configured';
  } else if (status === 'offline') {
    pill.classList.add('pill-err');
    pill.textContent = 'Offline';
  } else {
    pill.classList.add('pill-neutral');
    pill.textContent = 'Checking...';
  }
}

export function initAlertsDrawer() {
  const triggerBtn = document.getElementById('notificationsBtn');
  const closeBtn = document.getElementById('closeAlertsDrawerBtn');
  const backdrop = document.getElementById('alertsBackdrop');
  const drawer = document.getElementById('alertsDrawer');
  const scopeGroup = document.getElementById('alertsScopeGroup');
  const refreshBtn = document.getElementById('refreshAlertsBtn');

  const openDrawer = () => {
    appState.alerts.drawerOpen = true;
    setUnreadDot(false);
    drawer.classList.add('show');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop.classList.add('show');
    backdrop.setAttribute('aria-hidden', 'false');
    triggerBtn.setAttribute('aria-expanded', 'true');
    loadAndRenderAlerts();
  };

  const closeDrawer = () => {
    appState.alerts.drawerOpen = false;
    drawer.classList.remove('show');
    drawer.setAttribute('aria-hidden', 'true');
    backdrop.classList.remove('show');
    backdrop.setAttribute('aria-hidden', 'true');
    triggerBtn.setAttribute('aria-expanded', 'false');
  };

  triggerBtn.addEventListener('click', () => {
    if (appState.alerts.drawerOpen) closeDrawer();
    else openDrawer();
  });

  closeBtn.addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && appState.alerts.drawerOpen) {
      closeDrawer();
    }
  });

  scopeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      scopeGroup.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      appState.alerts.scope = btn.dataset.alertsScope;
      loadAndRenderAlerts();
    });
  });

  refreshBtn.addEventListener('click', () => loadAndRenderAlerts());
}

export async function loadAndRenderAlerts() {
  const container = document.getElementById('alertsListContainer');
  if (!container) return;

  container.textContent = '';
  const loading = document.createElement('div');
  loading.className = 'alerts-empty';
  loading.textContent = 'Loading recent safety alerts...';
  container.appendChild(loading);

  try {
    const nodeFilter = appState.alerts.scope === 'current' ? appState.activeNode : '';
    const res = await fetchAlerts('7d', 50, nodeFilter);
    const items = Array.isArray(res && res.alerts) ? res.alerts : [];
    appState.alerts.items = items;
    renderAlertsList(container, items);
  } catch (err) {
    container.textContent = '';
    const msg = document.createElement('div');
    msg.className = 'alerts-empty';
    msg.textContent = `Unable to load alerts (${err.message}).`;
    container.appendChild(msg);
  }
}

function renderAlertsList(container, items) {
  container.textContent = '';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'alerts-empty';
    empty.textContent = 'No non-normal safety alerts recorded in the past 7 days.';
    container.appendChild(empty);
    return;
  }

  items.forEach((item) => {
    const stateCode = Number(item.state) || 0;
    const card = document.createElement('div');
    card.className = `alert-item state-${stateCode}`;

    const top = document.createElement('div');
    top.className = 'alert-item-top';

    const title = document.createElement('span');
    title.className = 'alert-item-title';
    title.textContent = `State ${stateCode}: ${item.state_label || 'ALERT'}`;

    const time = document.createElement('span');
    time.className = 'alert-item-time';
    time.textContent = formatTimestampMYT(item.time);

    top.appendChild(title);
    top.appendChild(time);

    const metrics = document.createElement('div');
    metrics.className = 'alert-item-metrics';
    const presenceLabel = item.presence_type
      ? `${item.presence_type}${item.distance_cm ? ` (${item.distance_cm} cm)` : ''}`
      : item.presence
        ? `detected (${item.distance_cm ?? 0} cm)`
        : 'none';
    metrics.textContent =
      `Node: ${item.node || '--'} | Temp: ${item.temp ?? '--'}°C | TVOC: ${item.tvoc ?? '--'} ppb | ` +
      `Flame: ${item.flame ? 'YES' : 'No'} | Radar: ${presenceLabel}`;

    card.appendChild(top);
    card.appendChild(metrics);
    container.appendChild(card);
  });
}
