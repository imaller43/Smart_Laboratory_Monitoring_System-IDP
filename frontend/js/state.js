/**
 * Centralized Application State Store
 */
import { CONFIG } from './config.js';

export const appState = {
  theme: 'dark',

  // Backend & stream health
  wsConnected: false,
  mqttConnected: null, // null = connecting, true = connected, false = disconnected
  dbConnected: null,
  telegramStatus: 'checking',
  lastHealth: null,

  // Scalable room/device tabs
  rooms: [CONFIG.defaultRoom],
  roomsBackendSupported: true,
  activeNode: CONFIG.defaultRoom.node,

  // Fleet discovery (from GET /api/health)
  fleetNodes: [],
  discoveredNodes: [],

  // Latest real-time telemetry keyed by node ID
  latestByNode: {},
  lastStateByNode: {},

  // Auth / Clerk profile state
  auth: {
    clerkConfigured: false,
    clerkLoaded: false,
    signedIn: false,
    verifying: false,
    role: 'guest', // 'guest' | 'viewer' | 'admin'
    userId: null,
    displayName: 'Guest Viewer',
    email: '',
    imageUrl: '',
    backendError: null
  },

  // Historical Graph section state (default: Temperature, Past 1H)
  chart: {
    range: '1h',
    compareMode: false,
    selectedSensors: ['temp'],
    data: [],
    window: '30s',
    loading: false
  },

  // Historical Table section state (default: Temperature, Past 1H)
  table: {
    range: '1h',
    compareMode: false,
    selectedSensors: ['temp'],
    sortDesc: true,
    page: 1,
    pageSize: 25,
    data: [],
    window: '30s',
    loading: false
  },

  // Alerts Drawer state
  alerts: {
    scope: 'all', // 'all' | 'current'
    items: [],
    hasUnread: false,
    drawerOpen: false
  }
};

export function getActiveRoom() {
  return appState.rooms.find((r) => r.node === appState.activeNode) || appState.rooms[0] || CONFIG.defaultRoom;
}
