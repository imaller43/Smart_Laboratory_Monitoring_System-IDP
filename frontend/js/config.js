/**
 * Smart Laboratory Monitoring System — Configuration & Domain Definitions
 * Aligned with backend/README.md, docs/BluePrint.md, and docs/firmware.md.
 */

const runtimeOverrides = (typeof window !== 'undefined' && window.__LAB_CONFIG__) || {};

export const CONFIG = {
  // Cloud Backend (Node-RED + InfluxDB v2 + Mosquitto via Cloudflare Tunnel)
  apiBaseUrl: (runtimeOverrides.apiBaseUrl || 'https://lab-api.ikmaliman.my').replace(/\/+$/, ''),
  wsTelemetryUrl: runtimeOverrides.wsTelemetryUrl || 'wss://lab-api.ikmaliman.my/ws/telemetry',

  // Clerk Publishable Key (SAFE to expose in frontend; NEVER put CLERK_SECRET_KEY here!)
  // Production key from Clerk Dashboard -> Configure -> API Keys
  clerkPublishableKey: (runtimeOverrides.clerkPublishableKey || 'pk_live_Y2xlcmsuaWttYWxpbWFuLm15JA').trim(),

  // Optional explicit Clerk Frontend API domain (auto-derived from publishable key if left blank)
  clerkFrontendApi: (runtimeOverrides.clerkFrontendApi || 'clerk.ikmaliman.my')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, ''),

  // Firebase Cloud Messaging (Web Push public config — safe for frontend; NEVER put Admin SDK private key here)
  firebase: {
    apiKey: 'AIzaSyAFB9FVcOUWx2X5SXyIxQJ_eqKecbSQ7Vs',
    authDomain: 'iotdashboard-45e86.firebaseapp.com',
    projectId: 'iotdashboard-45e86',
    storageBucket: 'iotdashboard-45e86.firebasestorage.app',
    messagingSenderId: '72552641629',
    appId: '1:72552641629:web:2f83baa0642db987c749b4'
  },
  fcmVapidKey: 'BF8VGx4Aa8QKZ4yUMHgsNMQy4o6M4GRpwZonsgEeLkjOSe4twoW0DwV_uyRfr7GHnzU5Gbi30rYASE2q439V8AQ',

  // Polling & Reconnect Timings
  healthPollIntervalMs: 30000,
  wsInitialDelayMs: 2000,
  wsMaxDelayMs: 30000,
  apiTimeoutMs: 12000,

  // LocalStorage keys
  storageKeys: {
    theme: 'lab_safety_theme',
    activeNode: 'lab_safety_active_node',
    fallbackRooms: 'lab_safety_fallback_rooms',
    fcmToken: 'lab_safety_fcm_token'
  },

  defaultRoom: {
    id: 'room_lab_main_s3',
    node: 'lab_main_s3',
    label: 'Main Laboratory',
    location: 'Primary Sensing Node'
  }
};

/**
 * Derive Clerk Frontend API hostname from a Publishable Key (pk_test_... / pk_live_...).
 * Returns null if the key is empty or malformed.
 */
export function deriveClerkFrontendApi(publishableKey) {
  const key = String(publishableKey || '').trim();
  const match = key.match(/^pk_(?:test|live)_([A-Za-z0-9+/=_-]+)$/);
  if (!match) return null;
  try {
    const normalized = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(normalized).replace(/\$$/, '').trim();
    if (!decoded || !decoded.includes('.')) return null;
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Edge Sensor-Fusion Safety States (States 0-4) & Deterministic Actuator Matrix
 * Strictly read-only — actuators are controlled directly by ESP32-S3 C++ rules.
 */
export const SAFETY_STATES = {
  0: {
    code: 0,
    shortLabel: 'NORMAL',
    title: 'STATE 0 — NORMAL / SAFE',
    description: 'TVOC < 500 ppb, Temperature < 32°C, and no flame detected. Passive periodic logging (every 3 min).',
    icon: 'fa-shield-halved',
    bannerClass: 'state-0',
    badgeClass: 'level-safe',
    cadence: 'Periodic (3 min avg)',
    actuators: {
      fan: { text: 'OFF', active: false, pillClass: 'state-off', cardClass: '' },
      sprinkler: { text: 'OFF', active: false, pillClass: 'state-off', cardClass: '' },
      buzzer: { text: 'OFF', active: false, pillClass: 'state-off', cardClass: '' },
      led: { text: 'SOLID GREEN', orbClass: 'led-green', pillClass: 'state-on-green', cardClass: '' }
    }
  },
  1: {
    code: 1,
    shortLabel: 'WARNING',
    title: 'STATE 1 — WARNING (MINOR CHEMICAL LEAK)',
    description: 'Gas TVOC > 500 ppb detected. Exhaust fan forced ON to ventilate fumes; 1 Hz real-time telemetry active.',
    icon: 'fa-triangle-exclamation',
    bannerClass: 'state-1',
    badgeClass: 'level-warn',
    cadence: 'Real-Time Burst (1 Hz)',
    actuators: {
      fan: { text: 'ON (VENTILATING)', active: true, pillClass: 'state-on-warn', cardClass: 'is-warn' },
      sprinkler: { text: 'OFF', active: false, pillClass: 'state-off', cardClass: '' },
      buzzer: { text: 'BEEP 2x / 2s', active: true, pillClass: 'state-on-warn', cardClass: 'is-warn' },
      led: { text: 'SOLID YELLOW', orbClass: 'led-yellow', pillClass: 'state-on-warn', cardClass: 'is-warn' }
    }
  },
  2: {
    code: 2,
    shortLabel: 'CRITICAL',
    title: 'STATE 2 — CRITICAL (SEVERE TOXIC LEAK)',
    description: 'Gas TVOC > 1500 ppb detected! Evacuate laboratory immediately. Exhaust fan at full ventilation.',
    icon: 'fa-biohazard',
    bannerClass: 'state-2',
    badgeClass: 'level-crit',
    cadence: 'Real-Time Burst (1 Hz)',
    actuators: {
      fan: { text: 'ON (FULL SPEED)', active: true, pillClass: 'state-on-fire', cardClass: 'is-alert' },
      sprinkler: { text: 'OFF', active: false, pillClass: 'state-off', cardClass: '' },
      buzzer: { text: 'BEEP 2x / 1s', active: true, pillClass: 'state-on-fire', cardClass: 'is-alert' },
      led: { text: 'FLASHING YELLOW', orbClass: 'led-flash-yellow', pillClass: 'state-on-warn', cardClass: 'is-warn' }
    }
  },
  3: {
    code: 3,
    shortLabel: 'EMERGENCY',
    title: 'STATE 3 — EMERGENCY (CONFIRMED FIRE)',
    description: 'Active fire confirmed (Flame + High/Rising Temp). Exhaust fan forced OFF to starve oxygen; sprinkler ON.',
    icon: 'fa-fire',
    bannerClass: 'state-3',
    badgeClass: 'level-crit',
    cadence: 'Real-Time Burst (1 Hz)',
    actuators: {
      fan: { text: 'FORCED OFF', active: false, pillClass: 'state-off', cardClass: '' },
      sprinkler: { text: 'ON (SUPPRESSING)', active: true, pillClass: 'state-on-fire', cardClass: 'is-alert' },
      buzzer: { text: 'CONTINUOUS ON', active: true, pillClass: 'state-on-fire', cardClass: 'is-alert' },
      led: { text: 'FLASHING RED', orbClass: 'led-flash-red', pillClass: 'state-on-fire', cardClass: 'is-alert' }
    }
  },
  4: {
    code: 4,
    shortLabel: 'GLITCH',
    title: 'STATE 4 — SENSOR GLITCH / FALSE ALARM',
    description: 'IR Flame triggered without supporting heat (< 30°C) or smoke (< 250 ppb). Actuators locked OFF; maintenance required.',
    icon: 'fa-screwdriver-wrench',
    bannerClass: 'state-4',
    badgeClass: 'level-info',
    cadence: 'Periodic (3 min avg)',
    actuators: {
      fan: { text: 'OFF (LOCKED)', active: false, pillClass: 'state-off', cardClass: '' },
      sprinkler: { text: 'OFF (LOCKED)', active: false, pillClass: 'state-off', cardClass: '' },
      buzzer: { text: 'OFF (MUTED)', active: false, pillClass: 'state-off', cardClass: '' },
      led: { text: 'SOLID BLUE', orbClass: 'led-blue', pillClass: 'state-on-blue', cardClass: 'is-active' }
    }
  }
};

/**
 * Unique per-sensor definitions (color palette, gauge geometry, chart/table formatting, thresholds)
 */
export const SENSORS = {
  temp: {
    key: 'temp',
    label: 'Temperature',
    shortLabel: 'Temp',
    unit: '°C',
    decimals: 1,
    colorDark: '#22c55e',
    colorLight: '#16a34a',
    gauge: {
      min: 0,
      max: 60,
      ticks: [0, 15, 32, 45, 60],
      gradient: [
        { offset: '0%', color: '#06b6d4' },
        { offset: '45%', color: '#22c55e' },
        { offset: '70%', color: '#f59e0b' },
        { offset: '100%', color: '#ef4444' }
      ]
    },
    chartRange: { min: 0, max: 60 },
    evaluate(val) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) return { level: 'unknown', label: '--' };
      const n = Number(val);
      if (n >= 45) return { level: 'crit', label: 'CRITICAL' };
      if (n >= 32) return { level: 'warn', label: 'ELEVATED' };
      return { level: 'safe', label: 'NORMAL' };
    }
  },
  humidity: {
    key: 'humidity',
    label: 'Humidity',
    shortLabel: 'Humidity',
    unit: '%',
    decimals: 1,
    colorDark: '#38bdf8',
    colorLight: '#0284c7',
    gauge: {
      min: 0,
      max: 100,
      ticks: [0, 25, 50, 75, 100],
      gradient: [
        { offset: '0%', color: '#f59e0b' },
        { offset: '35%', color: '#38bdf8' },
        { offset: '70%', color: '#0ea5e9' },
        { offset: '100%', color: '#2563eb' }
      ]
    },
    chartRange: { min: 0, max: 100 },
    evaluate(val) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) return { level: 'unknown', label: '--' };
      const n = Number(val);
      if (n < 25 || n > 80) return { level: 'warn', label: n < 25 ? 'DRY' : 'HIGH' };
      if (n < 30 || n > 70) return { level: 'info', label: n < 30 ? 'LOW' : 'HUMID' };
      return { level: 'safe', label: 'OPTIMAL' };
    }
  },
  pressure: {
    key: 'pressure',
    label: 'Pressure',
    shortLabel: 'Pressure',
    unit: 'hPa',
    decimals: 1,
    colorDark: '#818cf8',
    colorLight: '#4f46e5',
    gauge: {
      min: 950,
      max: 1050,
      ticks: [950, 975, 1000, 1025, 1050],
      gradient: [
        { offset: '0%', color: '#6366f1' },
        { offset: '50%', color: '#818cf8' },
        { offset: '100%', color: '#a855f7' }
      ]
    },
    chartRange: { min: 950, max: 1050 },
    evaluate(val) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) return { level: 'unknown', label: '--' };
      const n = Number(val);
      if (n < 980 || n > 1035) return { level: 'warn', label: n < 980 ? 'LOW' : 'HIGH' };
      if (n < 995 || n > 1025) return { level: 'info', label: 'ADVISORY' };
      return { level: 'safe', label: 'NORMAL' };
    }
  },
  tvoc: {
    key: 'tvoc',
    label: 'TVOC',
    shortLabel: 'TVOC',
    unit: 'ppb',
    decimals: 0,
    colorDark: '#f59e0b',
    colorLight: '#d97706',
    gauge: {
      min: 0,
      max: 2500,
      ticks: [0, 500, 1000, 1500, 2500],
      gradient: [
        { offset: '0%', color: '#22c55e' },
        { offset: '25%', color: '#f59e0b' },
        { offset: '60%', color: '#f97316' },
        { offset: '100%', color: '#ef4444' }
      ]
    },
    chartRange: { min: 0, max: 2500 },
    evaluate(val) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) return { level: 'unknown', label: '--' };
      const n = Number(val);
      if (n > 1500) return { level: 'crit', label: 'SEVERE LEAK' };
      if (n > 500) return { level: 'warn', label: 'WARNING' };
      return { level: 'safe', label: 'SAFE' };
    }
  },
  eco2: {
    key: 'eco2',
    label: 'eCO2',
    shortLabel: 'eCO2',
    unit: 'ppm',
    decimals: 0,
    colorDark: '#14b8a6',
    colorLight: '#0d9488',
    gauge: {
      min: 400,
      max: 5000,
      ticks: [400, 1000, 2000, 3500, 5000],
      gradient: [
        { offset: '0%', color: '#14b8a6' },
        { offset: '25%', color: '#22c55e' },
        { offset: '55%', color: '#f59e0b' },
        { offset: '100%', color: '#ef4444' }
      ]
    },
    chartRange: { min: 400, max: 5000 },
    evaluate(val) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) return { level: 'unknown', label: '--' };
      const n = Number(val);
      if (n >= 2000) return { level: 'crit', label: 'HIGH' };
      if (n >= 1000) return { level: 'warn', label: 'MODERATE' };
      return { level: 'safe', label: 'GOOD' };
    }
  },
  flame: {
    key: 'flame',
    label: 'Flame',
    shortLabel: 'Flame',
    unit: '',
    decimals: 0,
    colorDark: '#ef4444',
    colorLight: '#dc2626',
    chartRange: { min: 0, max: 1 },
    evaluate(val, state) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) return { level: 'unknown', label: '--' };
      const detected = Number(val) >= 1;
      if (detected && Number(state) === 4) return { level: 'info', label: 'GLITCH' };
      if (detected) return { level: 'crit', label: 'DETECTED' };
      return { level: 'safe', label: 'CLEAR' };
    }
  },
  distance_cm: {
    key: 'distance_cm',
    label: 'Radar Distance',
    shortLabel: 'Radar',
    unit: 'cm',
    decimals: 0,
    colorDark: '#c084fc',
    colorLight: '#9333ea',
    chartRange: { min: 0, max: 600 },
    evaluate(val) {
      if (val === null || val === undefined || Number.isNaN(Number(val))) return { level: 'unknown', label: '--' };
      return Number(val) > 0 ? { level: 'info', label: 'DETECTED' } : { level: 'safe', label: 'EMPTY' };
    }
  }
};

export const GAUGE_SENSOR_KEYS = ['temp', 'humidity', 'pressure', 'tvoc', 'eco2'];
export const HISTORICAL_SENSOR_KEYS = ['temp', 'humidity', 'pressure', 'tvoc', 'eco2', 'flame', 'distance_cm'];

export const HISTORY_RANGES = {
  '15m': { label: 'Past 15m', window: '10s' },
  '1h': { label: 'Past 1H', window: '30s' },
  '6h': { label: 'Past 6H', window: '2m' },
  '24h': { label: 'Past 24H', window: '5m' }
};

export const EXPORT_RANGES = {
  '24h': { label: 'Past 24 Hours', ms: 24 * 60 * 60 * 1000, window: '5m' },
  '3d': { label: 'Past 3 Days', ms: 3 * 24 * 60 * 60 * 1000, window: '15m' },
  '5d': { label: 'Past 5 Days', ms: 5 * 24 * 60 * 60 * 1000, window: '20m' },
  '7d': { label: 'Past 7 Days', ms: 7 * 24 * 60 * 60 * 1000, window: '30m' },
  '30d': { label: 'Past 30 Days', ms: 30 * 24 * 60 * 60 * 1000, window: '2h' }
};

export function getSensorColor(sensorKey, theme = 'dark') {
  const s = SENSORS[sensorKey];
  if (!s) return '#3b82f6';
  return theme === 'light' ? s.colorLight : s.colorDark;
}

export function formatSensorValue(sensorKey, value, includeUnit = true) {
  const s = SENSORS[sensorKey];
  if (!s || value === null || value === undefined || Number.isNaN(Number(value))) {
    return includeUnit && s && s.unit ? `-- ${s.unit}` : '--';
  }
  if (sensorKey === 'flame') {
    return Number(value) >= 1 ? 'DETECTED (1)' : 'CLEAR (0)';
  }
  const formatted = Number(value).toFixed(s.decimals);
  return includeUnit && s.unit ? `${formatted} ${s.unit}` : formatted;
}

export function formatTimestampMYT(isoStr, compact = false) {
  if (!isoStr) return '--';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '--';
  if (compact) {
    return d.toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Kuala_Lumpur',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  }
  return d.toLocaleString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

export function formatChartAxisLabel(isoStr, range) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  if (range === '24h' || range === '3d' || range === '5d' || range === '7d' || range === '30d') {
    return d.toLocaleString('en-GB', {
      timeZone: 'Asia/Kuala_Lumpur',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  }
  return d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    hour: '2-digit',
    minute: '2-digit',
    second: range === '15m' ? '2-digit' : undefined,
    hour12: false
  });
}

export function formatUptime(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return '--';
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${Math.floor(s % 60)}s`;
}
