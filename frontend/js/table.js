/**
 * Historical Sensor Data Table (REST API /api/history)
 * - Default display: Temperature (°C)
 * - Sensor selector chips + Compare mode (multi-column) + All Sensors shortcut
 * - Independent Time Range: Past 15m, 1H, 6H, 24H
 * - Sticky thead, threshold-colored badges, newest/oldest sort, pagination, XSS-safe textContent
 */
import {
  HISTORICAL_SENSOR_KEYS,
  HISTORY_RANGES,
  SAFETY_STATES,
  SENSORS,
  formatSensorValue,
  formatTimestampMYT,
  getSensorColor
} from './config.js';
import { appState } from './state.js';
import { fetchHistory } from './api.js';

let onDbStatusCallback = () => {};

export function initHistoricalTable({ onDbStatus } = {}) {
  if (onDbStatus) onDbStatusCallback = onDbStatus;

  renderTableSensorChips();

  const compareBtn = document.getElementById('tableCompareBtn');
  const selectAllBtn = document.getElementById('tableSelectAllBtn');

  compareBtn.addEventListener('click', () => {
    appState.table.compareMode = !appState.table.compareMode;
    compareBtn.classList.toggle('active', appState.table.compareMode);
    compareBtn.setAttribute('aria-pressed', String(appState.table.compareMode));
    selectAllBtn.classList.toggle('hidden', !appState.table.compareMode);

    if (!appState.table.compareMode && appState.table.selectedSensors.length > 1) {
      appState.table.selectedSensors = [appState.table.selectedSensors[0]];
    }
    renderTableSensorChips();
    renderTable();
  });

  selectAllBtn.addEventListener('click', () => {
    const allSelected = appState.table.selectedSensors.length === HISTORICAL_SENSOR_KEYS.length;
    appState.table.selectedSensors = allSelected ? ['temp'] : [...HISTORICAL_SENSOR_KEYS];
    renderTableSensorChips();
    renderTable();
  });

  const sortBtn = document.getElementById('tableSortBtn');
  sortBtn.addEventListener('click', () => {
    appState.table.sortDesc = !appState.table.sortDesc;
    document.getElementById('tableSortLabel').textContent = appState.table.sortDesc ? 'Newest' : 'Oldest';
    document.getElementById('tableSortIcon').className = appState.table.sortDesc
      ? 'fa-solid fa-arrow-down-wide-short'
      : 'fa-solid fa-arrow-up-short-wide';
    appState.table.page = 1;
    renderTable();
  });

  const rangeGroup = document.getElementById('tableRangeGroup');
  rangeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      rangeGroup.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      appState.table.range = btn.dataset.range;
      appState.table.page = 1;
      loadTableHistory();
    });
  });

  document.getElementById('tableRefreshBtn').addEventListener('click', () => loadTableHistory());

  document.getElementById('tablePageSize').addEventListener('change', (e) => {
    appState.table.pageSize = parseInt(e.target.value, 10) || 25;
    appState.table.page = 1;
    renderTable();
  });

  document.getElementById('tablePrevBtn').addEventListener('click', () => {
    if (appState.table.page > 1) {
      appState.table.page -= 1;
      renderTable();
    }
  });

  document.getElementById('tableNextBtn').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(appState.table.data.length / appState.table.pageSize));
    if (appState.table.page < totalPages) {
      appState.table.page += 1;
      renderTable();
    }
  });

  renderTable();
}

export function renderTableSensorChips() {
  const container = document.getElementById('tableSensorChips');
  if (!container) return;

  container.textContent = '';
  HISTORICAL_SENSOR_KEYS.forEach((key) => {
    const sensor = SENSORS[key];
    const color = getSensorColor(key, appState.theme);
    const active = appState.table.selectedSensors.includes(key);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sensor-chip${active ? ' active' : ''}`;
    btn.style.setProperty('--chip-accent', color);
    btn.setAttribute('aria-pressed', String(active));

    const dot = document.createElement('span');
    dot.className = 'sensor-chip-dot';

    const label = document.createElement('span');
    label.textContent = sensor.unit ? `${sensor.label} (${sensor.unit})` : sensor.label;

    btn.appendChild(dot);
    btn.appendChild(label);

    btn.addEventListener('click', () => {
      if (!appState.table.compareMode) {
        appState.table.selectedSensors = [key];
      } else {
        const exists = appState.table.selectedSensors.includes(key);
        if (exists) {
          if (appState.table.selectedSensors.length === 1) return;
          appState.table.selectedSensors = appState.table.selectedSensors.filter((k) => k !== key);
        } else {
          appState.table.selectedSensors = [...appState.table.selectedSensors, key];
        }
      }
      renderTableSensorChips();
      renderTable();
    });

    container.appendChild(btn);
  });
}

export async function loadTableHistory() {
  const metaPill = document.getElementById('tableMetaPill');
  const overlay = document.getElementById('tableOverlay');
  const overlayText = document.getElementById('tableOverlayText');

  appState.table.loading = true;
  if (metaPill) metaPill.textContent = 'Loading...';

  try {
    const res = await fetchHistory(appState.table.range, appState.activeNode);
    const rows = Array.isArray(res && res.data) ? res.data : [];
    appState.table.data = rows;
    appState.table.window = (res && res.window) || HISTORY_RANGES[appState.table.range]?.window || '30s';
    appState.table.page = 1;
    onDbStatusCallback(true);

    if (metaPill) {
      metaPill.textContent = `${appState.table.window} avg · ${rows.length} rows`;
    }

    if (!rows.length && overlay && overlayText) {
      overlayText.textContent = `No historical table records for ${appState.activeNode} in ${HISTORY_RANGES[appState.table.range]?.label || appState.table.range}.`;
      overlay.classList.remove('hidden');
    } else if (overlay) {
      overlay.classList.add('hidden');
    }

    renderTable();
  } catch (err) {
    onDbStatusCallback(false);
    appState.table.data = [];
    if (metaPill) metaPill.textContent = 'DB Offline';
    if (overlay && overlayText) {
      overlayText.textContent = `Could not fetch historical table data (${err.message}).`;
      overlay.classList.remove('hidden');
    }
    renderTable();
  } finally {
    appState.table.loading = false;
  }
}

export function appendLivePointToTable(telemetry) {
  if (!telemetry || telemetry.node !== appState.activeNode) return;
  const row = {
    time: telemetry.received_at || new Date().toISOString(),
    node: telemetry.node,
    temp: telemetry.temp ?? null,
    humidity: telemetry.humidity ?? null,
    pressure: telemetry.pressure ?? null,
    tvoc: telemetry.tvoc ?? null,
    eco2: telemetry.eco2 ?? null,
    state: telemetry.state ?? 0,
    flame: telemetry.flame ?? 0,
    distance_cm: telemetry.distance_cm ?? 0
  };
  appState.table.data.push(row);

  const rangeMsMap = { '15m': 9e5, '1h': 36e5, '6h': 216e5, '24h': 864e5 };
  const cutoff = Date.now() - (rangeMsMap[appState.table.range] || 36e5);
  while (appState.table.data.length > 1 && new Date(appState.table.data[0].time).getTime() < cutoff) {
    appState.table.data.shift();
  }

  const overlay = document.getElementById('tableOverlay');
  if (overlay && appState.table.data.length > 0) overlay.classList.add('hidden');

  const metaPill = document.getElementById('tableMetaPill');
  if (metaPill) metaPill.textContent = `${appState.table.window} avg · ${appState.table.data.length} rows`;

  renderTable();
}

export function renderTable() {
  const thead = document.getElementById('historyTableHead');
  const tbody = document.getElementById('historyTableBody');
  const rangeInfo = document.getElementById('tableRangeInfo');
  const pageIndicator = document.getElementById('tablePageIndicator');
  const prevBtn = document.getElementById('tablePrevBtn');
  const nextBtn = document.getElementById('tableNextBtn');

  if (!thead || !tbody) return;

  const selected = appState.table.selectedSensors;

  // Build Header (XSS-safe DOM creation)
  thead.textContent = '';
  const headRow = document.createElement('tr');

  const thTime = document.createElement('th');
  thTime.textContent = 'Timestamp (MYT)';
  headRow.appendChild(thTime);

  selected.forEach((key) => {
    const sensor = SENSORS[key];
    const th = document.createElement('th');
    th.className = 'col-num col-sensor';
    th.style.setProperty('--col-accent', getSensorColor(key, appState.theme));
    th.textContent = sensor.unit ? `${sensor.label} (${sensor.unit})` : sensor.label;
    headRow.appendChild(th);
  });

  const thState = document.createElement('th');
  thState.className = 'col-num';
  thState.textContent = 'Safety State';
  headRow.appendChild(thState);

  thead.appendChild(headRow);

  // Sort & Paginate
  const total = appState.table.data.length;
  const sorted = appState.table.sortDesc ? [...appState.table.data].reverse() : [...appState.table.data];
  const totalPages = Math.max(1, Math.ceil(total / appState.table.pageSize));
  if (appState.table.page > totalPages) appState.table.page = totalPages;

  const startIdx = (appState.table.page - 1) * appState.table.pageSize;
  const pageRows = sorted.slice(startIdx, startIdx + appState.table.pageSize);

  tbody.textContent = '';
  pageRows.forEach((row) => {
    const tr = document.createElement('tr');

    const tdTime = document.createElement('td');
    tdTime.textContent = formatTimestampMYT(row.time);
    tr.appendChild(tdTime);

    selected.forEach((key) => {
      const sensor = SENSORS[key];
      const td = document.createElement('td');
      td.className = 'col-num';
      const val = row[key];
      const evalRes = sensor.evaluate(val, row.state);

      const badge = document.createElement('span');
      badge.className = `val-badge level-${evalRes.level}`;
      badge.textContent = formatSensorValue(key, val, false);
      td.appendChild(badge);
      tr.appendChild(td);
    });

    const tdState = document.createElement('td');
    tdState.className = 'col-num';
    const stateCode = row.state !== null && row.state !== undefined ? Math.round(Number(row.state)) : null;
    const stateCfg = stateCode !== null ? SAFETY_STATES[stateCode] : null;
    const stPill = document.createElement('span');
    stPill.className = `threshold-pill ${stateCfg ? stateCfg.badgeClass : 'level-unknown'}`;
    stPill.textContent = stateCfg ? `S${stateCode} ${stateCfg.shortLabel}` : '--';
    tdState.appendChild(stPill);
    tr.appendChild(tdState);

    tbody.appendChild(tr);
  });

  const shownStart = total === 0 ? 0 : startIdx + 1;
  const shownEnd = Math.min(total, startIdx + pageRows.length);
  if (rangeInfo) rangeInfo.textContent = `Showing ${shownStart}–${shownEnd} of ${total}`;
  if (pageIndicator) pageIndicator.textContent = `Page ${appState.table.page} / ${totalPages}`;
  if (prevBtn) prevBtn.disabled = appState.table.page <= 1;
  if (nextBtn) nextBtn.disabled = appState.table.page >= totalPages;
}

export function refreshTableTheme() {
  renderTableSensorChips();
  renderTable();
}
