/**
 * Clerk Admin Authentication & Scalable Multi-Room Management
 * - Guest mode requires zero login (read-only monitoring).
 * - Admin signs in via Clerk (@clerk/clerk-js@5 loaded dynamically from CDN).
 * - Admin privileges are enforced server-side on Node-RED via RS256 JWKS verification.
 */
import { CONFIG, SAFETY_STATES, deriveClerkFrontendApi } from './config.js';
import { appState } from './state.js';
import {
  createRoom,
  deleteRoom,
  fetchHealth,
  setAuthTokenProvider,
  triggerRemoteOta,
  updateRoom,
  verifyAdminAuth
} from './api.js';
import { showToast } from './notifications.js';

let hooks = {
  openModal: () => {},
  closeModal: () => {},
  onRoomsChanged: () => {},
  onAuthChanged: () => {}
};

let pendingDeleteRoom = null;

function getClerkAppearance() {
  const isDark = appState.theme === 'dark';
  return {
    variables: {
      colorPrimary: '#3b82f6',
      colorBackground: isDark ? '#121722' : '#ffffff',
      colorInputBackground: isDark ? '#0e121a' : '#f1f5f9',
      colorInputText: isDark ? '#f1f5f9' : '#0f172a',
      colorText: isDark ? '#f1f5f9' : '#0f172a',
      colorTextSecondary: isDark ? '#8492a6' : '#475569',
      colorNeutral: isDark ? '#cbd5e1' : '#334155',
      borderRadius: '10px',
      fontFamily: "'Inter', sans-serif"
    }
  };
}

function loadScript(src, attrs = {}) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    for (const [k, v] of Object.entries(attrs)) {
      script.setAttribute(k, v);
    }
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.head.appendChild(script);
  });
}

const ROLE_HINT_STORAGE_KEY = 'lab_safety_clerk_role_hint';
let clerkInitPromise = null;
let syncSeq = 0;

function readRoleHint(userId) {
  if (!userId) return null;
  try {
    const raw = sessionStorage.getItem(ROLE_HINT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.userId === userId && (parsed.role === 'admin' || parsed.role === 'viewer')) {
      return parsed.role;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveRoleHint(userId, role) {
  try {
    if (!userId || !role || role === 'guest') {
      sessionStorage.removeItem(ROLE_HINT_STORAGE_KEY);
    } else {
      sessionStorage.setItem(ROLE_HINT_STORAGE_KEY, JSON.stringify({ userId, role }));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Same-origin SPA router for ClerkJS so in-modal Sign-In and Sign-Out stay in-place
 * with zero full-page reload (faster transition, keeps WebSocket open, avoids stale page flashes).
 * Cross-origin redirects (e.g. Google OAuth) still perform normal browser navigation.
 */
function handleClerkNavigate(to, replace = false) {
  try {
    const target = new URL(to, window.location.origin);
    if (target.origin !== window.location.origin) {
      window.location.assign(target.href);
      return Promise.resolve();
    }
    const nextUrl = target.pathname + target.search + target.hash;
    if (replace) {
      window.history.replaceState({}, '', nextUrl);
    } else {
      window.history.pushState({}, '', nextUrl);
    }
    return Promise.resolve();
  } catch {
    window.location.assign(to);
    return Promise.resolve();
  }
}

function initClerkSdk() {
  if (clerkInitPromise) return clerkInitPromise;
  clerkInitPromise = runClerkInit();
  return clerkInitPromise;
}

async function runClerkInit() {
  const pk = CONFIG.clerkPublishableKey;
  if (!pk || pk.includes('YOUR_')) {
    appState.auth.clerkConfigured = false;
    appState.auth.clerkLoaded = false;
    renderProfileUi();
    return;
  }

  appState.auth.clerkConfigured = true;

  if (window.location.protocol === 'file:') {
    appState.auth.backendError = 'Clerk requires HTTP/HTTPS (serve via localhost or Netlify, not file://).';
    renderProfileUi();
    return;
  }

  const rawFrontendApi = CONFIG.clerkFrontendApi || deriveClerkFrontendApi(pk);
  const frontendApi = rawFrontendApi
    ? String(rawFrontendApi).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    : null;
  const primarySrc = frontendApi
    ? `https://${frontendApi}/npm/@clerk/clerk-js@5/dist/clerk.browser.js`
    : 'https://cdn.jsdelivr.net/npm/@clerk/clerk-js@5/dist/clerk.browser.js';

  if (!window.Clerk) {
    try {
      await loadScript(primarySrc, { 'data-clerk-publishable-key': pk });
    } catch {
      try {
        await loadScript('https://cdn.jsdelivr.net/npm/@clerk/clerk-js@5/dist/clerk.browser.js', {
          'data-clerk-publishable-key': pk
        });
      } catch {
        appState.auth.backendError = 'Could not load Clerk SDK from CDN.';
        renderProfileUi();
        return;
      }
    }
  }

  if (!window.Clerk) {
    appState.auth.backendError = 'Clerk SDK did not expose window.Clerk.';
    renderProfileUi();
    return;
  }

  try {
    await window.Clerk.load({
      routerPush: (to) => handleClerkNavigate(to, false),
      routerReplace: (to) => handleClerkNavigate(to, true)
    });
    appState.auth.clerkLoaded = true;
    appState.auth.backendError = null;

    setAuthTokenProvider(async () => {
      if (window.Clerk && window.Clerk.session) {
        return await window.Clerk.session.getToken();
      }
      return null;
    });

    let lastSessionKey = `${window.Clerk.user ? window.Clerk.user.id : ''}:${window.Clerk.session ? window.Clerk.session.id : ''}`;
    window.Clerk.addListener(({ user, session }) => {
      const nextKey = `${user ? user.id : ''}:${session ? session.id : ''}`;
      if (nextKey !== lastSessionKey) {
        lastSessionKey = nextKey;
        if (user && typeof window.Clerk.closeSignIn === 'function') {
          try { window.Clerk.closeSignIn(); } catch { /* already closed */ }
        }
        syncAuthFromClerk();
      }
    });

    await syncAuthFromClerk();
  } catch (err) {
    appState.auth.backendError = `Clerk initialization failed: ${err.message}`;
    renderProfileUi();
  }
}

async function syncAuthFromClerk() {
  const mySeq = ++syncSeq;
  const user = window.Clerk && window.Clerk.user;

  if (!user) {
    saveRoleHint(null, null);
    appState.auth.signedIn = false;
    appState.auth.verifying = false;
    appState.auth.role = 'guest';
    appState.auth.userId = null;
    appState.auth.displayName = 'Guest Viewer';
    appState.auth.email = '';
    appState.auth.imageUrl = '';
    appState.auth.backendError = null;
    renderProfileUi();
    hooks.onAuthChanged();
    return;
  }

  const primaryEmail =
    (user.primaryEmailAddress && user.primaryEmailAddress.emailAddress) ||
    (Array.isArray(user.emailAddresses) && user.emailAddresses[0] && user.emailAddresses[0].emailAddress) ||
    '';

  const cachedRole = readRoleHint(user.id);
  const metaRole = String((user.publicMetadata && user.publicMetadata.role) || '').toLowerCase();
  const optimisticRole = cachedRole || (metaRole === 'admin' ? 'admin' : 'viewer');

  // Show user profile immediately (never stay stuck displaying "Guest" while backend verifies)
  appState.auth.signedIn = true;
  appState.auth.verifying = cachedRole === null;
  appState.auth.role = optimisticRole;
  appState.auth.userId = user.id;
  appState.auth.displayName = user.fullName || user.username || primaryEmail || 'Signed-in User';
  appState.auth.email = primaryEmail;
  appState.auth.imageUrl = user.imageUrl || '';
  appState.auth.backendError = null;
  renderProfileUi();
  if (optimisticRole === 'admin') {
    hooks.onAuthChanged();
  }

  // Always verify admin privileges authoritatively against Node-RED JWKS endpoint
  try {
    const res = await verifyAdminAuth();
    if (mySeq !== syncSeq) return;
    if (res && res.isAdmin) {
      appState.auth.role = 'admin';
      appState.auth.backendError = null;
      saveRoleHint(user.id, 'admin');
    } else {
      appState.auth.role = 'viewer';
      saveRoleHint(user.id, 'viewer');
    }
  } catch (err) {
    if (mySeq !== syncSeq) return;
    if (err.status === 403) {
      appState.auth.role = 'viewer';
      saveRoleHint(user.id, 'viewer');
      appState.auth.backendError = 'Signed in, but this account is not on the backend admin list.';
    } else if (err.status === 404) {
      appState.auth.role = metaRole === 'admin' ? 'admin' : 'viewer';
      appState.auth.backendError = 'Backend /api/auth/verify not deployed yet (using Clerk metadata fallback).';
    } else {
      appState.auth.role = 'viewer';
      saveRoleHint(null, null);
      appState.auth.backendError = err.message || 'Unable to verify admin role with backend.';
    }
  } finally {
    if (mySeq === syncSeq) {
      appState.auth.verifying = false;
      renderProfileUi();
      hooks.onAuthChanged();
    }
  }
}

// Kick off Clerk SDK download & initialization as soon as module loads (don't wait for DOMContentLoaded)
if (typeof document !== 'undefined') {
  initClerkSdk();
}

export function renderProfileUi() {
  const profileBtn = document.getElementById('profileBtn');
  const avatarEl = document.getElementById('profileAvatar');
  const roleTextEl = document.getElementById('profileRoleText');
  const nameEl = document.getElementById('popoverUserName');
  const subEl = document.getElementById('popoverUserSub');
  const badgeEl = document.getElementById('popoverRoleBadge');
  const actionsEl = document.getElementById('popoverActions');
  const addRoomBtn = document.getElementById('addRoomBtn');

  const { auth } = appState;
  const isAdmin = auth.role === 'admin';
  const isVerifying = Boolean(auth.signedIn && auth.verifying);

  if (addRoomBtn) {
    addRoomBtn.classList.toggle('hidden', !isAdmin);
  }

  if (profileBtn) {
    profileBtn.classList.toggle('is-admin', isAdmin);
    profileBtn.classList.toggle('is-verifying', isVerifying);
  }

  // Avatar
  if (avatarEl) {
    avatarEl.textContent = '';
    if (isVerifying) {
      const spinner = document.createElement('i');
      spinner.className = 'fa-solid fa-spinner fa-spin';
      spinner.setAttribute('aria-hidden', 'true');
      avatarEl.appendChild(spinner);
    } else if (auth.signedIn && auth.imageUrl) {
      const img = document.createElement('img');
      img.src = auth.imageUrl;
      img.alt = auth.displayName;
      avatarEl.appendChild(img);
    } else {
      const icon = document.createElement('i');
      icon.className = isAdmin ? 'fa-solid fa-user-shield' : 'fa-regular fa-user';
      icon.setAttribute('aria-hidden', 'true');
      avatarEl.appendChild(icon);
    }
  }

  if (roleTextEl) {
    roleTextEl.textContent = isVerifying ? 'Verifying...' : isAdmin ? 'Admin' : auth.signedIn ? 'Viewer' : 'Guest';
  }
  if (nameEl) {
    nameEl.textContent = auth.displayName;
  }
  if (subEl) {
    subEl.textContent = auth.signedIn
      ? auth.email || auth.userId || 'Clerk Authenticated'
      : 'Read-only monitoring (no login required)';
  }
  if (badgeEl) {
    badgeEl.className = `role-badge ${isAdmin ? 'role-admin' : auth.signedIn ? 'role-viewer' : 'role-guest'}`;
    badgeEl.textContent = isVerifying
      ? 'VERIFYING...'
      : isAdmin
        ? 'ADMIN'
        : auth.signedIn
          ? 'VIEWER (READ-ONLY)'
          : 'GUEST';
  }

  if (!actionsEl) return;
  actionsEl.textContent = '';

  const makeBtn = (iconClass, label, onClick, extraClass = '') => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `popover-action-btn${extraClass ? ` ${extraClass}` : ''}`;
    const i = document.createElement('i');
    i.className = iconClass;
    i.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = label;
    btn.appendChild(i);
    btn.appendChild(span);
    btn.addEventListener('click', () => {
      closeProfilePopover();
      onClick();
    });
    return btn;
  };

  if (!auth.signedIn) {
    if (auth.clerkLoaded && window.Clerk) {
      actionsEl.appendChild(
        makeBtn('fa-solid fa-right-to-bracket', 'Admin Sign In (Clerk)', () => {
          window.Clerk.openSignIn({
            appearance: getClerkAppearance(),
            fallbackRedirectUrl: window.location.pathname
          });
        })
      );
    } else if (!auth.clerkConfigured) {
      const note = document.createElement('div');
      note.className = 'popover-note';
      note.textContent =
        'Admin login uses Clerk. Add your Clerk Publishable Key (pk_test_...) in frontend/js/config.js to enable Admin Sign-In.';
      actionsEl.appendChild(note);
    } else {
      const note = document.createElement('div');
      note.className = 'popover-note';
      note.textContent = auth.backendError || 'Initializing Clerk authentication...';
      actionsEl.appendChild(note);
    }
    return;
  }

  if (isAdmin) {
    actionsEl.appendChild(
      makeBtn('fa-solid fa-plus', 'Add Room / ESP32 Device', () => openAddRoomModal())
    );
    actionsEl.appendChild(
      makeBtn('fa-solid fa-cloud-arrow-down', 'Trigger Remote GitHub OTA', () => openOtaModal())
    );
  } else if (auth.backendError) {
    const note = document.createElement('div');
    note.className = 'popover-note';
    note.textContent = auth.backendError;
    actionsEl.appendChild(note);
  }

  if (window.Clerk) {
    actionsEl.appendChild(
      makeBtn('fa-regular fa-id-card', 'Manage Clerk Account', () => {
        window.Clerk.openUserProfile({ appearance: getClerkAppearance() });
      })
    );
    actionsEl.appendChild(
      makeBtn(
        'fa-solid fa-right-from-bracket',
        'Sign Out to Guest',
        async () => {
          // Immediately flip UI to Guest for instant feedback while Clerk ends the session in-place
          ++syncSeq;
          saveRoleHint(null, null);
          appState.auth.signedIn = false;
          appState.auth.verifying = false;
          appState.auth.role = 'guest';
          appState.auth.userId = null;
          appState.auth.displayName = 'Guest Viewer';
          appState.auth.email = '';
          appState.auth.imageUrl = '';
          appState.auth.backendError = null;
          renderProfileUi();
          hooks.onAuthChanged();
          showToast('Signed out — now viewing in Guest mode.', { type: 'info', dedupeKey: 'clerk-signout' });
          try {
            await window.Clerk.signOut({ redirectUrl: window.location.pathname });
          } catch {
            // Re-sync if remote sign-out failed
            syncAuthFromClerk();
          }
        },
        'danger'
      )
    );
  }
}

function closeProfilePopover() {
  const popover = document.getElementById('profilePopover');
  const btn = document.getElementById('profileBtn');
  if (popover) {
    popover.classList.remove('show');
    popover.setAttribute('aria-hidden', 'true');
  }
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

/* ==========================================================================
   Scalable Room / Device CRUD Modals (Admin Only)
   ========================================================================== */
async function renderDiscoveredBoards() {
  const list = document.getElementById('discoveredBoardsList');
  if (!list) return;

  list.textContent = '';
  const loading = document.createElement('div');
  loading.className = 'discovered-empty';
  loading.textContent = 'Scanning fleet registry...';
  list.appendChild(loading);

  try {
    const health = await fetchHealth();
    if (health) {
      appState.fleetNodes = Array.isArray(health.fleetNodes) ? health.fleetNodes : [];
      appState.discoveredNodes = Array.isArray(health.nodes) ? health.nodes : [];
    }
  } catch {
    // Use existing cached fleetNodes
  }

  // Merge fleetNodes + telemetry-only nodes into unique list
  const merged = new Map();
  appState.fleetNodes.forEach((fn) => {
    if (fn && fn.node) merged.set(fn.node, fn);
  });
  appState.discoveredNodes.forEach((n) => {
    if (n && !merged.has(n)) {
      merged.set(n, { node: n, board: 'ESP32 Sensor Node', online: true });
    }
  });

  const existingSet = new Set(appState.rooms.map((r) => r.node.toLowerCase()));
  const entries = Array.from(merged.values());

  list.textContent = '';
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'discovered-empty';
    empty.textContent = 'No ESP32 boards detected yet. You can still type a Device Name manually below.';
    list.appendChild(empty);
    return;
  }

  entries.forEach((item) => {
    const isGateway =
      String(item.node).toLowerCase().includes('gateway') ||
      String(item.board || '').toLowerCase().includes('xiao');
    const alreadyAdded = existingSet.has(String(item.node).toLowerCase());

    const row = document.createElement('div');
    row.className = 'discovered-item';

    const info = document.createElement('div');
    info.className = 'discovered-info';

    const top = document.createElement('div');
    top.className = 'discovered-node';
    const nodeSpan = document.createElement('span');
    nodeSpan.textContent = item.node;
    top.appendChild(nodeSpan);

    const onlineTag = document.createElement('span');
    onlineTag.className = `mini-tag ${item.online ? 'online' : 'offline'}`;
    onlineTag.textContent = item.online ? 'ONLINE' : 'OFFLINE';
    top.appendChild(onlineTag);

    if (isGateway) {
      const gwTag = document.createElement('span');
      gwTag.className = 'mini-tag gateway';
      gwTag.textContent = 'LORA GATEWAY';
      top.appendChild(gwTag);
    }

    if (alreadyAdded) {
      const regTag = document.createElement('span');
      regTag.className = 'mini-tag registered';
      regTag.textContent = 'ADDED';
      top.appendChild(regTag);
    }

    const meta = document.createElement('div');
    meta.className = 'discovered-meta';
    const metaParts = [];
    if (item.board) metaParts.push(item.board);
    if (item.ip) metaParts.push(`IP ${item.ip}`);
    if (item.fw) metaParts.push(`FW v${item.fw}`);
    meta.textContent = metaParts.join(' · ') || 'Discovered via MQTT';

    info.appendChild(top);
    info.appendChild(meta);

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'btn btn-secondary btn-sm';
    pickBtn.textContent = alreadyAdded ? 'Added' : 'Select';
    pickBtn.disabled = alreadyAdded;
    pickBtn.addEventListener('click', () => {
      document.getElementById('roomNodeInput').value = item.node;
      const labelInput = document.getElementById('roomLabelInput');
      if (!labelInput.value.trim()) {
        const pretty = String(item.node)
          .replace(/[_-]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase());
        labelInput.value = pretty;
      }
      labelInput.focus();
    });

    row.appendChild(info);
    row.appendChild(pickBtn);
    list.appendChild(row);
  });
}

export function openAddRoomModal() {
  if (appState.auth.role !== 'admin') return;
  document.getElementById('roomEditId').value = '';
  document.getElementById('roomModalTitle').innerHTML =
    '<i class="fa-solid fa-door-open" aria-hidden="true"></i> Add Room / ESP32 Device';
  document.getElementById('saveRoomBtnText').textContent = 'Add Room';
  document.getElementById('roomNodeInput').value = '';
  document.getElementById('roomLabelInput').value = '';
  document.getElementById('roomLocationInput').value = '';
  document.getElementById('discoveredBoardsSection').classList.remove('hidden');

  const errEl = document.getElementById('roomFormError');
  errEl.className = 'inline-status hidden';
  errEl.textContent = '';

  hooks.openModal('roomModal');
  renderDiscoveredBoards();
}

export function openEditRoomModal(room) {
  if (appState.auth.role !== 'admin' || !room) return;
  document.getElementById('roomEditId').value = room.id;
  document.getElementById('roomModalTitle').innerHTML =
    '<i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> Edit Room Tab';
  document.getElementById('saveRoomBtnText').textContent = 'Save Changes';
  document.getElementById('roomNodeInput').value = room.node || '';
  document.getElementById('roomLabelInput').value = room.label || '';
  document.getElementById('roomLocationInput').value = room.location || '';
  document.getElementById('discoveredBoardsSection').classList.add('hidden');

  const errEl = document.getElementById('roomFormError');
  errEl.className = 'inline-status hidden';
  errEl.textContent = '';

  hooks.openModal('roomModal');
}

export function openDeleteRoomModal(room) {
  if (appState.auth.role !== 'admin' || !room) return;
  pendingDeleteRoom = room;
  const msg = document.getElementById('deleteRoomMessage');
  if (msg) {
    msg.textContent = `Remove "${room.label}" (${room.node}) from the dashboard room tabs?`;
  }
  hooks.openModal('deleteRoomModal');
}

function openOtaModal() {
  if (appState.auth.role !== 'admin') return;
  const select = document.getElementById('otaNodeSelect');
  const statusEl = document.getElementById('otaStatusMsg');
  const confirmBtn = document.getElementById('confirmOtaBtn');

  const nodeMap = new Map();
  appState.rooms.forEach((r) => nodeMap.set(r.node, `${r.label} (${r.node})`));
  appState.fleetNodes.forEach((fn) => {
    if (fn && fn.node && !nodeMap.has(fn.node)) {
      nodeMap.set(fn.node, `${fn.node} (${fn.board || 'Fleet Device'})`);
    }
  });

  select.textContent = '';
  nodeMap.forEach((text, node) => {
    const opt = document.createElement('option');
    opt.value = node;
    opt.textContent = text;
    if (node === appState.activeNode) opt.selected = true;
    select.appendChild(opt);
  });

  const updateInterlockHint = () => {
    const chosen = select.value;
    const latest = appState.latestByNode[chosen];
    if (latest && Number(latest.state) !== 0) {
      const st = SAFETY_STATES[latest.state];
      statusEl.className = 'inline-status error';
      statusEl.textContent = `OTA blocked by safety interlock: ${chosen} is currently in ${st ? st.title : `State ${latest.state}`}.`;
      confirmBtn.disabled = true;
    } else {
      statusEl.className = 'inline-status hidden';
      statusEl.textContent = '';
      confirmBtn.disabled = false;
    }
  };

  select.onchange = updateInterlockHint;
  updateInterlockHint();
  hooks.openModal('otaModal');
}

export function initAdminModule(callbacks) {
  hooks = { ...hooks, ...callbacks };

  // Profile button popover toggle
  const profileBtn = document.getElementById('profileBtn');
  const popover = document.getElementById('profilePopover');

  profileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = popover.classList.contains('show');
    if (isOpen) {
      closeProfilePopover();
    } else {
      popover.classList.add('show');
      popover.setAttribute('aria-hidden', 'false');
      profileBtn.setAttribute('aria-expanded', 'true');
    }
  });

  document.addEventListener('click', (e) => {
    if (!popover.contains(e.target) && !profileBtn.contains(e.target)) {
      closeProfilePopover();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeProfilePopover();
  });

  // Add Room button on tab bar
  document.getElementById('addRoomBtn').addEventListener('click', () => openAddRoomModal());
  document.getElementById('refreshFleetBtn').addEventListener('click', () => renderDiscoveredBoards());

  // Room Form submit (Add / Edit)
  document.getElementById('roomForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('roomEditId').value.trim();
    const node = document.getElementById('roomNodeInput').value.trim();
    const label = document.getElementById('roomLabelInput').value.trim();
    const location = document.getElementById('roomLocationInput').value.trim();
    const errEl = document.getElementById('roomFormError');
    const saveBtn = document.getElementById('saveRoomBtn');

    if (!/^[a-zA-Z0-9_-]{1,48}$/.test(node)) {
      errEl.className = 'inline-status error';
      errEl.textContent = 'Device Name must be 1–48 characters using letters, numbers, underscores (_), or hyphens (-).';
      return;
    }
    if (!label) {
      errEl.className = 'inline-status error';
      errEl.textContent = 'Please enter a Room Display Label.';
      return;
    }

    saveBtn.disabled = true;
    errEl.className = 'inline-status hidden';

    try {
      let res;
      if (editId) {
        res = await updateRoom(editId, { node, label, location });
        showToast(
          res.localOnly
            ? `Updated "${label}" locally (deploy backend flows to sync across browsers).`
            : `Updated room "${label}".`,
          { type: 'success' }
        );
      } else {
        res = await createRoom({ node, label, location });
        showToast(
          res.localOnly
            ? `Added "${label}" locally (deploy backend flows to sync across browsers).`
            : `Added room "${label}" (${node}).`,
          { type: 'success' }
        );
      }

      if (res && Array.isArray(res.rooms)) {
        appState.rooms = res.rooms;
      }
      hooks.closeModal('roomModal');
      hooks.onRoomsChanged(node);
    } catch (err) {
      errEl.className = 'inline-status error';
      errEl.textContent = err.message || 'Could not save room.';
    } finally {
      saveBtn.disabled = false;
    }
  });

  // Delete Room confirm
  document.getElementById('confirmDeleteRoomBtn').addEventListener('click', async () => {
    if (!pendingDeleteRoom) return;
    const btn = document.getElementById('confirmDeleteRoomBtn');
    const target = pendingDeleteRoom;
    btn.disabled = true;

    try {
      const res = await deleteRoom(target.id);
      if (res && Array.isArray(res.rooms)) {
        appState.rooms = res.rooms.length ? res.rooms : [CONFIG.defaultRoom];
      }
      pendingDeleteRoom = null;
      hooks.closeModal('deleteRoomModal');
      showToast(`Removed room tab "${target.label}".`, { type: 'info' });
      hooks.onRoomsChanged(null);
    } catch (err) {
      showToast(`Failed to remove room: ${err.message}`, { type: 'error' });
    } finally {
      btn.disabled = false;
    }
  });

  // Remote OTA trigger confirm
  document.getElementById('confirmOtaBtn').addEventListener('click', async () => {
    const node = document.getElementById('otaNodeSelect').value;
    const statusEl = document.getElementById('otaStatusMsg');
    const btn = document.getElementById('confirmOtaBtn');

    btn.disabled = true;
    statusEl.className = 'inline-status';
    statusEl.textContent = `Sending OTA command to ${node}...`;

    try {
      const res = await triggerRemoteOta(node);
      statusEl.className = 'inline-status success';
      statusEl.textContent = (res && res.message) || `OTA command dispatched to ${node}.`;
      showToast(`Remote OTA triggered for ${node}.`, { type: 'success' });
    } catch (err) {
      statusEl.className = 'inline-status error';
      statusEl.textContent = err.message || 'OTA trigger failed.';
    } finally {
      btn.disabled = false;
    }
  });

  renderProfileUi();
  initClerkSdk();
}
