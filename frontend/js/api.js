/**
 * REST API Client for Node-RED + InfluxDB v2 Cloud Backend
 * Supports public guest reads + Clerk Bearer JWT admin requests.
 */
import { CONFIG, EXPORT_RANGES } from './config.js';
import { appState } from './state.js';

let authTokenProvider = async () => null;

export function setAuthTokenProvider(fn) {
  authTokenProvider = typeof fn === 'function' ? fn : async () => null;
}

async function apiRequest(path, { method = 'GET', body = null, requireAuth = false, timeoutMs = CONFIG.apiTimeoutMs } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers = {
    Accept: 'application/json'
  };

  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }

  if (requireAuth) {
    const token = await authTokenProvider();
    if (!token) {
      clearTimeout(timer);
      const err = new Error('Admin session token missing. Please sign in again.');
      err.status = 401;
      throw err;
    }
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${CONFIG.apiBaseUrl}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });

    let payload = null;
    const text = await res.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { ok: false, error: text };
      }
    }

    if (!res.ok) {
      const err = new Error((payload && payload.error) || `HTTP ${res.status} ${res.statusText}`);
      err.status = res.status;
      err.payload = payload;
      throw err;
    }

    return payload;
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Request timed out contacting backend.');
      timeoutErr.status = 0;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHealth() {
  return apiRequest('/api/health');
}

export async function fetchLatest(node) {
  const query = node ? `?node=${encodeURIComponent(node)}` : '';
  return apiRequest(`/api/latest${query}`);
}

/**
 * Fetch InfluxDB aggregated history.
 * Gracefully handles older Node-RED deployments that haven't added 3d/5d yet
 * by detecting a 1h fallback and slicing a 7d query client-side.
 */
export async function fetchHistory(range = '1h', node = '') {
  const params = new URLSearchParams({ range });
  if (node) params.set('node', node);

  const res = await apiRequest(`/api/history?${params.toString()}`);

  if ((range === '3d' || range === '5d') && res && res.range !== range) {
    const fallbackParams = new URLSearchParams({ range: '7d' });
    if (node) fallbackParams.set('node', node);
    const wide = await apiRequest(`/api/history?${fallbackParams.toString()}`);
    const cutoffMs = Date.now() - EXPORT_RANGES[range].ms;
    const filtered = Array.isArray(wide.data)
      ? wide.data.filter((row) => {
          const ts = new Date(row.time).getTime();
          return Number.isFinite(ts) && ts >= cutoffMs;
        })
      : [];
    return {
      ...wide,
      range,
      count: filtered.length,
      data: filtered,
      clientFilteredFallback: true
    };
  }

  return res;
}

export async function fetchAlerts(range = '7d', limit = 50, node = '') {
  const params = new URLSearchParams({ range, limit: String(limit) });
  if (node) params.set('node', node);
  return apiRequest(`/api/alerts?${params.toString()}`);
}

export async function verifyAdminAuth() {
  return apiRequest('/api/auth/verify', { method: 'GET', requireAuth: true });
}

export async function triggerRemoteOta(node) {
  return apiRequest('/api/ota/trigger', {
    method: 'POST',
    body: { node },
    requireAuth: true
  });
}

export async function registerFcmToken(token) {
  return apiRequest('/api/fcm/register', {
    method: 'POST',
    body: { token }
  });
}

/* ==========================================================================
   Scalable Room Registry API (with localStorage fallback if backend pending)
   ========================================================================== */
function loadLocalFallbackRooms() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKeys.fallbackRooms);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [CONFIG.defaultRoom];
}

function saveLocalFallbackRooms(rooms) {
  try {
    localStorage.setItem(CONFIG.storageKeys.fallbackRooms, JSON.stringify(rooms));
  } catch {
    // ignore storage errors
  }
}

export async function fetchRooms() {
  try {
    const res = await apiRequest('/api/rooms');
    if (res && Array.isArray(res.rooms)) {
      appState.roomsBackendSupported = true;
      return res.rooms.length > 0 ? res.rooms : [CONFIG.defaultRoom];
    }
    return [CONFIG.defaultRoom];
  } catch (err) {
    if (err.status === 404 || err.status === 0) {
      appState.roomsBackendSupported = false;
      return loadLocalFallbackRooms();
    }
    throw err;
  }
}

export async function createRoom({ node, label, location }) {
  try {
    const res = await apiRequest('/api/rooms', {
      method: 'POST',
      body: { node, label, location },
      requireAuth: true
    });
    appState.roomsBackendSupported = true;
    return res;
  } catch (err) {
    if (err.status === 404) {
      appState.roomsBackendSupported = false;
      const rooms = loadLocalFallbackRooms();
      if (rooms.some((r) => r.node.toLowerCase() === node.toLowerCase())) {
        throw new Error(`Device node '${node}' is already registered.`);
      }
      const now = new Date().toISOString();
      const room = {
        id: 'room_' + Date.now().toString(36),
        node,
        label,
        location: location || '',
        createdAt: now,
        updatedAt: now
      };
      const updated = [...rooms, room];
      saveLocalFallbackRooms(updated);
      return { ok: true, room, rooms: updated, localOnly: true };
    }
    throw err;
  }
}

export async function updateRoom(id, { node, label, location }) {
  try {
    const res = await apiRequest(`/api/rooms/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { node, label, location },
      requireAuth: true
    });
    appState.roomsBackendSupported = true;
    return res;
  } catch (err) {
    if (err.status === 404 && !appState.roomsBackendSupported) {
      const rooms = loadLocalFallbackRooms();
      const idx = rooms.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error('Room not found.');
      const updated = [...rooms];
      updated[idx] = { ...updated[idx], node, label, location: location || '', updatedAt: new Date().toISOString() };
      saveLocalFallbackRooms(updated);
      return { ok: true, room: updated[idx], rooms: updated, localOnly: true };
    }
    throw err;
  }
}

export async function deleteRoom(id) {
  try {
    const res = await apiRequest(`/api/rooms/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true
    });
    appState.roomsBackendSupported = true;
    return res;
  } catch (err) {
    if (err.status === 404 && !appState.roomsBackendSupported) {
      const rooms = loadLocalFallbackRooms().filter((r) => r.id !== id);
      saveLocalFallbackRooms(rooms);
      return { ok: true, deletedId: id, rooms, localOnly: true };
    }
    throw err;
  }
}
