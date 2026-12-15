/**
 * Smart Laboratory Monitoring System — Main Application Controller
 */
import { CONFIG } from './config.js';
import { appState, getActiveRoom } from './state.js';
import { fetchHealth, fetchLatest, fetchRooms } from './api.js';
import { TelemetrySocket } from './ws.js';
import {
  initAlertsDrawer,
  loadAndRenderAlerts,
  notifyStateTransition,
  updateTelegramStatusBadge
} from './notifications.js';
import { initGauges, renderLiveTelemetry } from './gauges.js';
import {
  appendLivePointToChart,
  initHistoricalChart,
  loadChartHistory,
  refreshChartTheme
} from './charts.js';
import {
  appendLivePointToTable,
  initHistoricalTable,
  loadTableHistory,
  refreshTableTheme
} from './table.js';
import { initExportModal } from './export.js';
import {
  initAdminModule,
  openDeleteRoomModal,
  openEditRoomModal
} from './admin.js';
import { initFcmNotifications, updateBackendFcmStatus } from './fcm.js';

let telemetrySocket = null;

/* ==========================================================================
   Modal Helpers (Accessible Escape + Backdrop Dismiss)
   ========================================================================== */
function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
}

function initModals() {
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay.show').forEach((m) => closeModal(m.id));
    }
  });
}

/* ==========================================================================
   Live Clock & Theme Switcher
   ========================================================================== */
function initClock() {
  const el = document.getElementById('liveTimestamp');
  if (!el) return;

  const tick = () => {
    const now = new Date();
    const datePart = now.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const timePart = now.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    el.textContent = `${datePart} | ${timePart}`;
  };

  tick();
  setInterval(tick, 1000);
}

function applyTheme(theme) {
  appState.theme = theme === 'light' ? 'light' : 'dark';
  const isLight = appState.theme === 'light';
  document.body.classList.toggle('light-theme', isLight);
  document.body.classList.toggle('dark-theme', !isLight);

  const icon = document.getElementById('themeIcon');
  if (icon) {
    icon.className = isLight ? 'fa-regular fa-moon' : 'fa-regular fa-sun';
  }

  try {
    localStorage.setItem(CONFIG.storageKeys.theme, appState.theme);
  } catch {
    // ignore storage errors
  }

  refreshChartTheme();
  refreshTableTheme();
}

function initThemeToggle() {
  let saved = 'dark';
  try {
    saved = localStorage.getItem(CONFIG.storageKeys.theme) || 'dark';
  } catch {
    saved = 'dark';
  }
  applyTheme(saved);

  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    applyTheme(appState.theme === 'dark' ? 'light' : 'dark');
  });
}

/* ==========================================================================
   Connection Status Badges (Header)
   ========================================================================== */
function updateMqttBadge() {
  const badge = document.getElementById('mqttStatusBadge');
  if (!badge) return;
  const text = badge.querySelector('.status-text');

  badge.classList.remove('connecting', 'disconnected');

  if (appState.wsConnected && appState.mqttConnected !== false) {
    text.textContent = 'MQTT Connected';
  } else if (appState.wsConnected && appState.mqttConnected === false) {
    badge.classList.add('disconnected');
    text.textContent = 'MQTT Broker Down';
  } else if (appState.mqttConnected === null && appState.lastHealth === null && !appState.healthFailed) {
    badge.classList.add('connecting');
    text.textContent = 'MQTT Connecting';
  } else {
    badge.classList.add('disconnected');
    text.textContent = 'MQTT Offline';
  }
}

function setDbBadge(connected) {
  appState.dbConnected = connected;
  const badge = document.getElementById('dbStatusBadge');
  if (!badge) return;
  const text = badge.querySelector('.status-text');

  badge.classList.remove('connecting', 'disconnected');
  if (connected === true) {
    text.textContent = 'DB Connected';
  } else if (connected === null) {
    badge.classList.add('connecting');
    text.textContent = 'DB Connecting';
  } else {
    badge.classList.add('disconnected');
    text.textContent = 'DB Offline';
  }
}

/* ==========================================================================
   Scalable Multi-Room Tabs
   ========================================================================== */
function getFleetEntryForNode(nodeId) {
  return appState.fleetNodes.find((f) => f && f.node === nodeId) || null;
}

function renderRoomTabs() {
  const nav = document.getElementById('roomNav');
  if (!nav) return;

  const isAdmin = appState.auth.role === 'admin';
  nav.textContent = '';

  appState.rooms.forEach((room) => {
    const isActive = room.node === appState.activeNode;
    const latest = appState.latestByNode[room.node];
    const fleet = getFleetEntryForNode(room.node);

    const tab = document.createElement('div');
    tab.className = `room-tab${isActive ? ' active' : ''}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('tabindex', '0');
    tab.setAttribute('aria-selected', String(isActive));
    tab.title = room.location ? `${room.label} (${room.node}) — ${room.location}` : `${room.label} (${room.node})`;

    const dot = document.createElement('span');
    dot.className = 'room-tab-dot';
    if (latest && Number(latest.state) > 0) {
      dot.classList.add(`state-${latest.state}`);
    } else if (fleet && fleet.online === true) {
      dot.classList.add('online');
    } else if (fleet && fleet.online === false) {
      dot.classList.add('offline');
    } else if (latest) {
      dot.classList.add('online');
    }

    const labelSpan = document.createElement('span');
    labelSpan.textContent = room.label;

    const codeSpan = document.createElement('span');
    codeSpan.className = 'room-tab-code';
    codeSpan.textContent = room.node;

    tab.appendChild(dot);
    tab.appendChild(labelSpan);
    tab.appendChild(codeSpan);

    if (isAdmin) {
      const actions = document.createElement('span');
      actions.className = 'room-tab-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'room-tab-action-btn';
      editBtn.title = `Edit ${room.label}`;
      editBtn.setAttribute('aria-label', `Edit room ${room.label}`);
      const editIcon = document.createElement('i');
      editIcon.className = 'fa-solid fa-pen';
      editBtn.appendChild(editIcon);
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openEditRoomModal(room);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'room-tab-action-btn delete';
      delBtn.title = `Remove ${room.label}`;
      delBtn.setAttribute('aria-label', `Remove room ${room.label}`);
      const delIcon = document.createElement('i');
      delIcon.className = 'fa-solid fa-xmark';
      delBtn.appendChild(delIcon);
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDeleteRoomModal(room);
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      tab.appendChild(actions);
    }

    const activate = () => {
      if (appState.activeNode !== room.node) {
        switchActiveRoom(room.node);
      }
    };

    tab.addEventListener('click', activate);
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });

    nav.appendChild(tab);
  });
}

async function switchActiveRoom(nodeId) {
  appState.activeNode = nodeId;
  try {
    localStorage.setItem(CONFIG.storageKeys.activeNode, nodeId);
  } catch {
    // ignore
  }

  renderRoomTabs();

  // Render cached snapshot immediately while fetching fresh data
  renderLiveTelemetry(nodeId, appState.latestByNode[nodeId] || null, {
    wsConnected: appState.wsConnected,
    fleetEntry: getFleetEntryForNode(nodeId)
  });

  await Promise.all([
    refreshLatestForActiveRoom(),
    loadChartHistory(),
    loadTableHistory()
  ]);

  if (appState.alerts.drawerOpen && appState.alerts.scope === 'current') {
    loadAndRenderAlerts();
  }
}

/* ==========================================================================
   Backend Health, Latest Snapshot & Live WebSocket Handlers
   ========================================================================== */
async function pollHealth() {
  try {
    const health = await fetchHealth();
    appState.lastHealth = health;
    appState.healthFailed = false;
    appState.mqttConnected = Boolean(health && health.mqttConnected);
    appState.fleetNodes = Array.isArray(health && health.fleetNodes) ? health.fleetNodes : [];
    appState.discoveredNodes = Array.isArray(health && health.nodes) ? health.nodes : [];

    updateTelegramStatusBadge(health && health.telegramStatus);
    updateBackendFcmStatus(health && health.fcm);
    updateMqttBadge();
    renderRoomTabs();

    renderLiveTelemetry(appState.activeNode, appState.latestByNode[appState.activeNode] || null, {
      wsConnected: appState.wsConnected,
      fleetEntry: getFleetEntryForNode(appState.activeNode)
    });
  } catch {
    // Only mark broker down when /api/health explicitly replies mqttConnected:false
    appState.healthFailed = true;
    appState.mqttConnected = null;
    updateMqttBadge();
    updateTelegramStatusBadge('offline');
  }
}

async function refreshLatestForActiveRoom() {
  const nodeId = appState.activeNode;
  try {
    const res = await fetchLatest(nodeId);
    if (res && res.hasData && res.data) {
      appState.latestByNode[nodeId] = res.data;
      if (!(nodeId in appState.lastStateByNode)) {
        appState.lastStateByNode[nodeId] = Number(res.data.state ?? 0);
      }
    }
  } catch {
    // Keep existing cached snapshot
  }

  if (appState.activeNode === nodeId) {
    renderLiveTelemetry(nodeId, appState.latestByNode[nodeId] || null, {
      wsConnected: appState.wsConnected,
      fleetEntry: getFleetEntryForNode(nodeId)
    });
    renderRoomTabs();
  }
}

function handleIncomingTelemetry(payload) {
  const nodeId = payload.node || CONFIG.defaultRoom.node;
  const nextState = Number.isFinite(Number(payload.state)) ? parseInt(payload.state, 10) : 0;
  const prevState = nodeId in appState.lastStateByNode ? appState.lastStateByNode[nodeId] : null;

  appState.latestByNode[nodeId] = payload;
  appState.lastStateByNode[nodeId] = nextState;

  const matchingRoom = appState.rooms.find((r) => r.node === nodeId);
  notifyStateTransition(nodeId, prevState, nextState, matchingRoom ? matchingRoom.label : nodeId);

  renderRoomTabs();

  if (nodeId === appState.activeNode) {
    renderLiveTelemetry(nodeId, payload, {
      wsConnected: appState.wsConnected,
      fleetEntry: getFleetEntryForNode(nodeId)
    });
    appendLivePointToChart(payload);
    appendLivePointToTable(payload);
  }
}

function initWebSocket() {
  telemetrySocket = new TelemetrySocket({
    onOpen() {
      appState.wsConnected = true;
      updateMqttBadge();
      renderLiveTelemetry(appState.activeNode, appState.latestByNode[appState.activeNode] || null, {
        wsConnected: true,
        fleetEntry: getFleetEntryForNode(appState.activeNode)
      });
    },
    onMessage(payload) {
      handleIncomingTelemetry(payload);
    },
    onClose() {
      appState.wsConnected = false;
      updateMqttBadge();
      renderLiveTelemetry(appState.activeNode, appState.latestByNode[appState.activeNode] || null, {
        wsConnected: false,
        fleetEntry: getFleetEntryForNode(appState.activeNode)
      });
    }
  });
  telemetrySocket.connect();
}

/* ==========================================================================
   Stale Service Worker & Legacy Cache Cleanup
   Removes any leftover Service Worker / Cache Storage from a previous website
   hosted on the same custom domain so login/logout never flashes old pages.
   ========================================================================== */
function cleanupLegacyServiceWorkers() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations.map((reg) => {
            const scriptUrl =
              (reg.active && reg.active.scriptURL) ||
              (reg.waiting && reg.waiting.scriptURL) ||
              (reg.installing && reg.installing.scriptURL) ||
              '';
            // Keep our official FCM push Service Worker; remove any stale SW from the old website
            if (scriptUrl.endsWith('/firebase-messaging-sw.js')) {
              return Promise.resolve();
            }
            return reg.unregister();
          })
        )
      )
      .catch(() => {});
  }
  if (typeof window !== 'undefined' && 'caches' in window) {
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .catch(() => {});
  }
}

/* ==========================================================================
   Application Bootstrap
   ========================================================================== */
async function bootstrap() {
  cleanupLegacyServiceWorkers();
  initClock();
  initModals();
  initGauges();
  initAlertsDrawer();
  initFcmNotifications();
  initExportModal({ openModal, closeModal });
  initHistoricalChart({ onDbStatus: setDbBadge });
  initHistoricalTable({ onDbStatus: setDbBadge });
  initThemeToggle();

  initAdminModule({
    openModal,
    closeModal,
    onAuthChanged() {
      renderRoomTabs();
    },
    onRoomsChanged(focusNode) {
      if (focusNode && appState.rooms.some((r) => r.node === focusNode)) {
        switchActiveRoom(focusNode);
      } else if (!appState.rooms.some((r) => r.node === appState.activeNode)) {
        switchActiveRoom(getActiveRoom().node);
      } else {
        renderRoomTabs();
      }
    }
  });

  // Load configured rooms & backend health in parallel
  const [rooms] = await Promise.all([
    fetchRooms().catch(() => [CONFIG.defaultRoom]),
    pollHealth()
  ]);

  appState.rooms = Array.isArray(rooms) && rooms.length ? rooms : [CONFIG.defaultRoom];

  // Restore last active room if still configured
  let savedNode = null;
  try {
    savedNode = localStorage.getItem(CONFIG.storageKeys.activeNode);
  } catch {
    savedNode = null;
  }
  const initialRoom =
    appState.rooms.find((r) => r.node === savedNode) || appState.rooms[0] || CONFIG.defaultRoom;

  await switchActiveRoom(initialRoom.node);
  initWebSocket();
  setInterval(pollHealth, CONFIG.healthPollIntervalMs);
}

document.addEventListener('DOMContentLoaded', bootstrap);
