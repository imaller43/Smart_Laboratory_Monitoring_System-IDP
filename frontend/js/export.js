/**
 * Excel (.xlsx) Export Module (SheetJS)
 * Supports day ranges: Past 24H, Past 3 Days, Past 5 Days, Past 7 Days, Past 30 Days
 * Exports 3 sheets: Telemetry, Summary (Min/Avg/Max), and optional Safety Alerts.
 */
import { EXPORT_RANGES, SAFETY_STATES, formatTimestampMYT } from './config.js';
import { appState, getActiveRoom } from './state.js';
import { fetchAlerts, fetchHistory } from './api.js';
import { showToast } from './notifications.js';

const XLSX_CDN_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
let selectedRange = '24h';
let xlsxLoadPromise = null;

/**
 * Lazy-load SheetJS (~850 KB) only when user opens Export Data or downloads .xlsx,
 * keeping initial page load & Clerk login redirects fast.
 */
function ensureXlsxLoaded() {
  if (typeof window.XLSX !== 'undefined') {
    return Promise.resolve(window.XLSX);
  }
  if (!xlsxLoadPromise) {
    xlsxLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = XLSX_CDN_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (typeof window.XLSX !== 'undefined') {
          resolve(window.XLSX);
        } else {
          xlsxLoadPromise = null;
          reject(new Error('Excel library loaded without exposing XLSX.'));
        }
      };
      script.onerror = () => {
        xlsxLoadPromise = null;
        reject(new Error('Excel library (SheetJS) failed to load. Check internet connection and try again.'));
      };
      document.head.appendChild(script);
    });
  }
  return xlsxLoadPromise;
}

export function initExportModal({ openModal, closeModal }) {
  const triggerBtn = document.getElementById('exportBtn');
  const rangeGrid = document.getElementById('exportRangeGrid');
  const scopeSelect = document.getElementById('exportScopeSelect');
  const confirmBtn = document.getElementById('confirmExportBtn');
  const statusEl = document.getElementById('exportStatusMsg');

  triggerBtn.addEventListener('click', () => {
    const active = getActiveRoom();
    const currentOpt = scopeSelect.querySelector('option[value="current"]');
    if (currentOpt) {
      currentOpt.textContent = `Current Active Room (${active.label} — ${active.node})`;
    }
    statusEl.className = 'inline-status hidden';
    statusEl.textContent = '';
    openModal('exportModal');
    // Preload SheetJS in the background while user chooses the day range
    ensureXlsxLoaded().catch(() => {});
  });

  rangeGrid.querySelectorAll('.export-range-card').forEach((card) => {
    card.addEventListener('click', () => {
      rangeGrid.querySelectorAll('.export-range-card').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
      selectedRange = card.dataset.exportRange;
    });
  });

  confirmBtn.addEventListener('click', async () => {
    const scope = scopeSelect.value;
    const includeAlerts = document.getElementById('exportIncludeAlerts').checked;
    const targetNode = scope === 'current' ? appState.activeNode : '';
    const rangeMeta = EXPORT_RANGES[selectedRange] || EXPORT_RANGES['24h'];

    confirmBtn.disabled = true;
    statusEl.className = 'inline-status';
    statusEl.textContent = `Preparing Excel exporter & querying InfluxDB (${rangeMeta.label})...`;

    try {
      const [XLSX, historyRes] = await Promise.all([
        ensureXlsxLoaded(),
        fetchHistory(selectedRange, targetNode)
      ]);
      const rows = Array.isArray(historyRes && historyRes.data) ? historyRes.data : [];

      let alerts = [];
      if (includeAlerts) {
        try {
          const alertsRes = await fetchAlerts(selectedRange, 200, targetNode);
          alerts = Array.isArray(alertsRes && alertsRes.alerts) ? alertsRes.alerts : [];
        } catch {
          alerts = [];
        }
      }

      if (!rows.length && !alerts.length) {
        statusEl.className = 'inline-status error';
        statusEl.textContent = `No records found in InfluxDB for ${rangeMeta.label}.`;
        return;
      }

      const roomMap = new Map(appState.rooms.map((r) => [r.node, r.label]));

      // Sheet 1: Sensor Telemetry
      const telemetrySheetData = rows.map((r) => {
        const st = r.state !== null && r.state !== undefined ? Math.round(Number(r.state)) : '';
        const stLabel = st !== '' && SAFETY_STATES[st] ? SAFETY_STATES[st].shortLabel : '';
        return {
          'Timestamp (MYT)': formatTimestampMYT(r.time),
          'Timestamp (UTC ISO)': r.time || '',
          'Node ID': r.node || targetNode || '',
          'Room Label': roomMap.get(r.node) || '',
          'State Code': st,
          'Safety State': stLabel,
          'Temperature (°C)': r.temp ?? '',
          'Humidity (%)': r.humidity ?? '',
          'Pressure (hPa)': r.pressure ?? '',
          'TVOC (ppb)': r.tvoc ?? '',
          'eCO2 (ppm)': r.eco2 ?? '',
          'IR Flame (0/1)': r.flame ?? '',
          'Radar Distance (cm)': r.distance_cm ?? ''
        };
      });

      const wb = XLSX.utils.book_new();
      const wsTelemetry = XLSX.utils.json_to_sheet(
        telemetrySheetData.length ? telemetrySheetData : [{ Note: 'No telemetry records in selected range.' }]
      );
      wsTelemetry['!cols'] = [
        { wch: 20 }, { wch: 25 }, { wch: 16 }, { wch: 20 }, { wch: 11 }, { wch: 13 },
        { wch: 16 }, { wch: 13 }, { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 18 }
      ];
      XLSX.utils.book_append_sheet(wb, wsTelemetry, 'Telemetry');

      // Sheet 2: Metadata & Summary Statistics
      const metricStats = [
        ['Temperature (°C)', 'temp', 2],
        ['Humidity (%)', 'humidity', 2],
        ['Pressure (hPa)', 'pressure', 2],
        ['TVOC (ppb)', 'tvoc', 0],
        ['eCO2 (ppm)', 'eco2', 0],
        ['Radar Distance (cm)', 'distance_cm', 0]
      ].map(([label, key, dec]) => {
        const nums = rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
        if (!nums.length) return [label, '--', '--', '--', 0];
        const min = Math.min(...nums).toFixed(dec);
        const max = Math.max(...nums).toFixed(dec);
        const avg = (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(dec);
        return [label, Number(min), Number(avg), Number(max), nums.length];
      });

      const summaryAoA = [
        ['Smart Laboratory Monitoring System — Telemetry Export'],
        ['Generated At (MYT)', formatTimestampMYT(new Date().toISOString())],
        ['Day Range', rangeMeta.label],
        ['Aggregation Window', (historyRes && historyRes.window) || rangeMeta.window],
        ['Scope', scope === 'current' ? `${getActiveRoom().label} (${appState.activeNode})` : 'All Rooms / Fleet'],
        ['Telemetry Records', rows.length],
        ['Safety Alert Events', alerts.length],
        [],
        ['Metric', 'Min', 'Average', 'Max', 'Sample Count'],
        ...metricStats
      ];
      const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoA);
      wsSummary['!cols'] = [{ wch: 26 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

      // Sheet 3: Safety Alerts (optional)
      if (includeAlerts) {
        const alertsSheetData = alerts.map((a) => ({
          'Timestamp (MYT)': formatTimestampMYT(a.time),
          'Node ID': a.node || '',
          'Room Label': roomMap.get(a.node) || '',
          'State Code': a.state ?? '',
          'State Label': a.state_label || '',
          'Temperature (°C)': a.temp ?? '',
          'Humidity (%)': a.humidity ?? '',
          'TVOC (ppb)': a.tvoc ?? '',
          'eCO2 (ppm)': a.eco2 ?? '',
          'Flame (0/1)': a.flame ?? '',
          'Radar Presence Type': a.presence_type || (a.presence ? 'moving' : 'none'),
          'Radar Distance (cm)': a.distance_cm ?? ''
        }));
        const wsAlerts = XLSX.utils.json_to_sheet(
          alertsSheetData.length ? alertsSheetData : [{ Note: 'No safety alerts (State > 0) recorded in selected range.' }]
        );
        wsAlerts['!cols'] = [
          { wch: 20 }, { wch: 16 }, { wch: 20 }, { wch: 11 }, { wch: 30 },
          { wch: 16 }, { wch: 13 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 20 }, { wch: 18 }
        ];
        XLSX.utils.book_append_sheet(wb, wsAlerts, 'Safety Alerts');
      }

      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const scopeSlug = targetNode || 'all_rooms';
      const filename = `LabSafety_${scopeSlug}_${selectedRange}_${stamp}.xlsx`;

      XLSX.writeFile(wb, filename);
      showToast(`Exported ${rows.length} readings to ${filename}`, { type: 'success' });
      closeModal('exportModal');
    } catch (err) {
      statusEl.className = 'inline-status error';
      statusEl.textContent = `Export failed: ${err.message}`;
    } finally {
      confirmBtn.disabled = false;
    }
  });
}
