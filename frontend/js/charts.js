/**
 * Historical Sensor Line Graph (Chart.js v4)
 * - Default sensor: Temperature (°C)
 * - Selectable sensor chips + Compare mode (up to 3 sensors; dual Y-axis for 2, normalized % for 3)
 * - Independent Time Range: Past 15m, 1H, 6H, 24H
 * - Custom Moving Vertical Cursor Line / Ruler (Crosshair) plugin with live X-axis timestamp badge
 */
import {
  HISTORICAL_SENSOR_KEYS,
  HISTORY_RANGES,
  SENSORS,
  formatChartAxisLabel,
  formatSensorValue,
  formatTimestampMYT,
  getSensorColor
} from './config.js';
import { appState } from './state.js';
import { fetchHistory } from './api.js';
import { showToast } from './notifications.js';

const MAX_COMPARE_SENSORS = 3;
let chartInstance = null;
let onDbStatusCallback = () => {};

/**
 * Custom Chart.js Plugin: Moving Vertical Crosshair Ruler + Horizontal Guide + Threshold Lines
 */
const crosshairRulerPlugin = {
  id: 'crosshairRuler',
  afterInit(chart) {
    chart._crosshair = { active: false, x: null, y: null, index: null };
  },
  afterEvent(chart, args) {
    const { event } = args;
    const { chartArea } = chart;
    if (!chartArea) return;

    if (event.type === 'mouseout') {
      if (chart._crosshair.active) {
        chart._crosshair.active = false;
        args.changed = true;
      }
      return;
    }

    if (event.type === 'mousemove' || event.type === 'touchmove' || event.type === 'click') {
      const inArea =
        event.x >= chartArea.left &&
        event.x <= chartArea.right &&
        event.y >= chartArea.top &&
        event.y <= chartArea.bottom;

      if (!inArea) {
        if (chart._crosshair.active) {
          chart._crosshair.active = false;
          args.changed = true;
        }
        return;
      }

      const activeElems = chart.getElementsAtEventForMode(event, 'index', { intersect: false }, false);
      const snappedX = activeElems.length > 0 ? activeElems[0].element.x : event.x;
      const snappedY = activeElems.length > 0 ? activeElems[0].element.y : event.y;
      const idx = activeElems.length > 0 ? activeElems[0].index : null;

      chart._crosshair = { active: true, x: snappedX, y: snappedY, pointerX: event.x, index: idx };
      args.changed = true;
    }
  },
  beforeDatasetsDraw(chart) {
    // Draw subtle horizontal safety threshold reference lines in single-sensor mode
    const thresholds = chart.options.plugins?.crosshairRuler?.thresholds || [];
    if (!thresholds.length) return;

    const { ctx, chartArea, scales } = chart;
    const yScale = scales.yLeft || scales.y;
    if (!yScale || !chartArea) return;

    ctx.save();
    thresholds.forEach((t) => {
      if (t.value < yScale.min || t.value > yScale.max) return;
      const yPos = yScale.getPixelForValue(t.value);
      ctx.beginPath();
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = t.color;
      ctx.moveTo(chartArea.left, yPos);
      ctx.lineTo(chartArea.right, yPos);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.fillStyle = t.color;
      ctx.textAlign = 'right';
      ctx.fillText(t.label, chartArea.right - 6, yPos - 4);
    });
    ctx.restore();
  },
  afterDatasetsDraw(chart) {
    const ch = chart._crosshair;
    if (!ch || !ch.active || ch.x === null) return;

    const { ctx, chartArea } = chart;
    const isDark = appState.theme === 'dark';
    const rulerColor = isDark ? 'rgba(226, 232, 240, 0.55)' : 'rgba(15, 23, 42, 0.45)';
    const pillBg = isDark ? '#1e293b' : '#0f172a';

    ctx.save();

    // Vertical moving ruler line
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = rulerColor;
    ctx.moveTo(ch.x, chartArea.top);
    ctx.lineTo(ch.x, chartArea.bottom);
    ctx.stroke();

    // Subtle horizontal crosshair line for single sensor readability
    if (chart.data.datasets.length === 1 && Number.isFinite(ch.y)) {
      ctx.beginPath();
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.22)' : 'rgba(15, 23, 42, 0.18)';
      ctx.moveTo(chartArea.left, ch.y);
      ctx.lineTo(chartArea.right, ch.y);
      ctx.stroke();
    }

    // Highlight intersection dots for each dataset
    ctx.setLineDash([]);
    if (ch.index !== null) {
      chart.data.datasets.forEach((ds, dsIdx) => {
        const meta = chart.getDatasetMeta(dsIdx);
        if (meta.hidden) return;
        const pt = meta.data[ch.index];
        if (!pt || !Number.isFinite(pt.y)) return;

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = ds.borderColor;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = isDark ? '#0a0d14' : '#ffffff';
        ctx.stroke();
      });

      // X-axis floating timestamp tag right under the vertical ruler
      const rawRow = appState.chart.data[ch.index];
      const tagText = rawRow ? formatTimestampMYT(rawRow.time, true) : chart.data.labels[ch.index];
      if (tagText) {
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        const textWidth = ctx.measureText(tagText).width;
        const padX = 7;
        const boxW = textWidth + padX * 2;
        const boxH = 18;
        const boxX = Math.max(chartArea.left, Math.min(chartArea.right - boxW, ch.x - boxW / 2));
        const boxY = chartArea.bottom + 4;

        ctx.fillStyle = pillBg;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(boxX, boxY, boxW, boxH, 4);
        } else {
          ctx.rect(boxX, boxY, boxW, boxH);
        }
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
      }
    }

    ctx.restore();
  }
};

function getThresholdsForSensor(sensorKey) {
  if (sensorKey === 'temp') {
    return [
      { value: 32, label: 'Warn 32°C', color: 'rgba(245, 158, 11, 0.7)' },
      { value: 45, label: 'Fire 45°C', color: 'rgba(239, 68, 68, 0.78)' }
    ];
  }
  if (sensorKey === 'tvoc') {
    return [
      { value: 500, label: 'State 1: 500 ppb', color: 'rgba(245, 158, 11, 0.72)' },
      { value: 1500, label: 'State 2: 1500 ppb', color: 'rgba(239, 68, 68, 0.78)' }
    ];
  }
  if (sensorKey === 'eco2') {
    return [
      { value: 1000, label: 'Mod 1000 ppm', color: 'rgba(245, 158, 11, 0.65)' },
      { value: 2000, label: 'High 2000 ppm', color: 'rgba(239, 68, 68, 0.72)' }
    ];
  }
  return [];
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function initHistoricalChart({ onDbStatus } = {}) {
  if (onDbStatus) onDbStatusCallback = onDbStatus;

  renderChartSensorChips();

  const compareBtn = document.getElementById('chartCompareBtn');
  compareBtn.addEventListener('click', () => {
    appState.chart.compareMode = !appState.chart.compareMode;
    compareBtn.classList.toggle('active', appState.chart.compareMode);
    compareBtn.setAttribute('aria-pressed', String(appState.chart.compareMode));

    if (!appState.chart.compareMode && appState.chart.selectedSensors.length > 1) {
      appState.chart.selectedSensors = [appState.chart.selectedSensors[0]];
    }
    renderChartSensorChips();
    rebuildChart();
  });

  const rangeGroup = document.getElementById('chartRangeGroup');
  rangeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      rangeGroup.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      appState.chart.range = btn.dataset.range;
      loadChartHistory();
    });
  });

  document.getElementById('chartRefreshBtn').addEventListener('click', () => loadChartHistory());

  if (typeof Chart !== 'undefined') {
    rebuildChart();
  }
}

export function renderChartSensorChips() {
  const container = document.getElementById('chartSensorChips');
  const hint = document.getElementById('chartCompareHint');
  if (!container) return;

  container.textContent = '';
  HISTORICAL_SENSOR_KEYS.forEach((key) => {
    const sensor = SENSORS[key];
    const color = getSensorColor(key, appState.theme);
    const active = appState.chart.selectedSensors.includes(key);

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
      if (!appState.chart.compareMode) {
        appState.chart.selectedSensors = [key];
      } else {
        const exists = appState.chart.selectedSensors.includes(key);
        if (exists) {
          if (appState.chart.selectedSensors.length === 1) return; // Always keep at least 1 selected
          appState.chart.selectedSensors = appState.chart.selectedSensors.filter((k) => k !== key);
        } else {
          if (appState.chart.selectedSensors.length >= MAX_COMPARE_SENSORS) {
            showToast(`Compare up to ${MAX_COMPARE_SENSORS} sensors at once on the graph.`, {
              type: 'info',
              dedupeKey: 'chart-max-compare'
            });
            return;
          }
          appState.chart.selectedSensors = [...appState.chart.selectedSensors, key];
        }
      }
      renderChartSensorChips();
      rebuildChart();
    });

    container.appendChild(btn);
  });

  if (hint) {
    if (appState.chart.compareMode) {
      const count = appState.chart.selectedSensors.length;
      hint.classList.remove('hidden');
      hint.textContent =
        count === 3
          ? '3 sensors: Normalized 0–100% scale (hover for exact values)'
          : count === 2
            ? '2 sensors: Dual Y-axis (left & right scales)'
            : `Compare ON · Pick up to ${MAX_COMPARE_SENSORS} sensors`;
    } else {
      hint.classList.add('hidden');
    }
  }
}

export async function loadChartHistory() {
  const metaPill = document.getElementById('chartMetaPill');
  const overlay = document.getElementById('chartOverlay');
  const overlayText = document.getElementById('chartOverlayText');

  appState.chart.loading = true;
  if (metaPill) metaPill.textContent = 'Loading...';

  try {
    const res = await fetchHistory(appState.chart.range, appState.activeNode);
    const rows = Array.isArray(res && res.data) ? res.data : [];
    appState.chart.data = rows;
    appState.chart.window = (res && res.window) || HISTORY_RANGES[appState.chart.range]?.window || '30s';
    onDbStatusCallback(true);

    if (metaPill) {
      metaPill.textContent = `${appState.chart.window} avg · ${rows.length} pts`;
    }

    if (!rows.length && overlay && overlayText) {
      overlayText.textContent = `No historical readings found for ${appState.activeNode} in ${HISTORY_RANGES[appState.chart.range]?.label || appState.chart.range}.`;
      overlay.classList.remove('hidden');
    } else if (overlay) {
      overlay.classList.add('hidden');
    }

    rebuildChart();
  } catch (err) {
    onDbStatusCallback(false);
    appState.chart.data = [];
    if (metaPill) metaPill.textContent = 'DB Offline';
    if (overlay && overlayText) {
      overlayText.textContent = `Could not fetch historical graph data (${err.message}).`;
      overlay.classList.remove('hidden');
    }
    rebuildChart();
  } finally {
    appState.chart.loading = false;
  }
}

export function appendLivePointToChart(telemetry) {
  if (!telemetry || telemetry.node !== appState.activeNode) return;
  const point = {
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

  appState.chart.data.push(point);

  // Drop points older than selected window so graph stays aligned with chosen range
  const rangeMsMap = { '15m': 9e5, '1h': 36e5, '6h': 216e5, '24h': 864e5 };
  const windowMs = rangeMsMap[appState.chart.range] || 36e5;
  const cutoff = Date.now() - windowMs;
  while (appState.chart.data.length > 1 && new Date(appState.chart.data[0].time).getTime() < cutoff) {
    appState.chart.data.shift();
  }

  const overlay = document.getElementById('chartOverlay');
  if (overlay && appState.chart.data.length > 0) overlay.classList.add('hidden');

  const metaPill = document.getElementById('chartMetaPill');
  if (metaPill) metaPill.textContent = `${appState.chart.window} avg · ${appState.chart.data.length} pts`;

  rebuildChart(true);
}

export function rebuildChart(silent = false) {
  if (typeof Chart === 'undefined') return;
  const canvas = document.getElementById('historicalLineChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  const isDark = appState.theme === 'dark';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.07)';
  const textColor = isDark ? '#8492a6' : '#475569';
  const tooltipBg = isDark ? '#161d2b' : '#ffffff';
  const tooltipTitle = isDark ? '#f1f5f9' : '#0f172a';
  const tooltipBody = isDark ? '#cbd5e1' : '#334155';
  const tooltipBorder = isDark ? '#2b364d' : '#cbd5e1';

  const rows = appState.chart.data;
  const labels = rows.map((r) => formatChartAxisLabel(r.time, appState.chart.range));
  const selected = appState.chart.selectedSensors;
  const isNormalized = selected.length >= 3;
  const isDual = selected.length === 2;

  const datasets = selected.map((key, idx) => {
    const sensor = SENSORS[key];
    const color = getSensorColor(key, appState.theme);
    const rawValues = rows.map((r) => {
      const v = r[key];
      return v === null || v === undefined ? null : Number(v);
    });

    const plotValues = isNormalized
      ? rawValues.map((v) => {
          if (v === null) return null;
          const { min, max } = sensor.chartRange;
          return Number((((v - min) / (max - min)) * 100).toFixed(2));
        })
      : rawValues;

    let backgroundColor = 'transparent';
    if (selected.length === 1) {
      const grad = ctx.createLinearGradient(0, 0, 0, 290);
      grad.addColorStop(0, hexToRgba(color, isDark ? 0.28 : 0.22));
      grad.addColorStop(1, hexToRgba(color, 0.0));
      backgroundColor = grad;
    }

    return {
      label: sensor.unit ? `${sensor.label} (${sensor.unit})` : sensor.label,
      sensorKey: key,
      rawValues,
      data: plotValues,
      borderColor: color,
      backgroundColor,
      fill: selected.length === 1,
      stepped: key === 'flame',
      tension: key === 'flame' ? 0 : 0.28,
      borderWidth: 2.2,
      pointRadius: rows.length <= 2 ? 4 : 0,
      pointHoverRadius: 0, // Crosshair plugin draws crisp intersection rings
      spanGaps: true,
      yAxisID: isDual && idx === 1 ? 'yRight' : 'yLeft'
    };
  });

  const scales = {
    x: {
      grid: { color: gridColor },
      border: { display: false },
      ticks: {
        color: textColor,
        font: { family: "'JetBrains Mono', monospace", size: 10 },
        maxTicksLimit: 9,
        maxRotation: 0
      }
    },
    yLeft: {
      type: 'linear',
      position: 'left',
      grid: { color: gridColor },
      border: { dash: [3, 3], display: false },
      ticks: {
        color: isDual ? getSensorColor(selected[0], appState.theme) : textColor,
        font: { family: "'JetBrains Mono', monospace", size: 10 },
        callback(val) {
          if (isNormalized) return `${val}%`;
          if (selected[0] === 'flame') return val === 1 ? 'ON' : val === 0 ? 'OFF' : '';
          return val;
        }
      },
      title: {
        display: true,
        text: isNormalized
          ? 'Normalized (% of Sensor Range)'
          : SENSORS[selected[0]].unit
            ? `${SENSORS[selected[0]].label} (${SENSORS[selected[0]].unit})`
            : SENSORS[selected[0]].label,
        color: isDual ? getSensorColor(selected[0], appState.theme) : textColor,
        font: { size: 10, weight: '600' }
      }
    }
  };

  if (isNormalized) {
    scales.yLeft.min = 0;
    scales.yLeft.max = 100;
  } else if (selected[0] === 'flame') {
    scales.yLeft.min = 0;
    scales.yLeft.max = 1;
    scales.yLeft.ticks.stepSize = 1;
  } else if (selected[0] === 'humidity') {
    scales.yLeft.min = 0;
    scales.yLeft.max = 100;
  } else {
    scales.yLeft.beginAtZero = selected[0] !== 'pressure' && selected[0] !== 'eco2';
  }

  if (isDual) {
    const rightSensor = SENSORS[selected[1]];
    scales.yRight = {
      type: 'linear',
      position: 'right',
      grid: { drawOnChartArea: false },
      border: { display: false },
      ticks: {
        color: getSensorColor(selected[1], appState.theme),
        font: { family: "'JetBrains Mono', monospace", size: 10 },
        callback(val) {
          if (selected[1] === 'flame') return val === 1 ? 'ON' : val === 0 ? 'OFF' : '';
          return val;
        }
      },
      title: {
        display: true,
        text: rightSensor.unit ? `${rightSensor.label} (${rightSensor.unit})` : rightSensor.label,
        color: getSensorColor(selected[1], appState.theme),
        font: { size: 10, weight: '600' }
      }
    };
    if (selected[1] === 'flame') {
      scales.yRight.min = 0;
      scales.yRight.max = 1;
      scales.yRight.ticks.stepSize = 1;
    } else if (selected[1] === 'humidity') {
      scales.yRight.min = 0;
      scales.yRight.max = 100;
    }
  }

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    plugins: [crosshairRulerPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: silent ? false : { duration: 240 },
      layout: { padding: { bottom: 18 } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        crosshairRuler: {
          thresholds: selected.length === 1 ? getThresholdsForSensor(selected[0]) : []
        },
        legend: {
          display: selected.length > 1,
          position: 'bottom',
          labels: {
            color: textColor,
            usePointStyle: true,
            boxWidth: 8,
            boxHeight: 8,
            font: { family: "'Inter', sans-serif", size: 11, weight: '600' }
          }
        },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: tooltipTitle,
          bodyColor: tooltipBody,
          borderColor: tooltipBorder,
          borderWidth: 1,
          padding: 10,
          displayColors: true,
          titleFont: { family: "'JetBrains Mono', monospace", size: 11, weight: '700' },
          bodyFont: { family: "'JetBrains Mono', monospace", size: 11 },
          callbacks: {
            title(items) {
              if (!items.length) return '';
              const row = appState.chart.data[items[0].dataIndex];
              return row ? `${formatTimestampMYT(row.time)} MYT` : items[0].label;
            },
            label(context) {
              const ds = context.dataset;
              const rawVal = ds.rawValues ? ds.rawValues[context.dataIndex] : context.parsed.y;
              const sensor = SENSORS[ds.sensorKey];
              const formatted = formatSensorValue(ds.sensorKey, rawVal, true);
              return ` ${sensor.label}: ${formatted}`;
            }
          }
        }
      },
      scales
    }
  });
}

export function refreshChartTheme() {
  renderChartSensorChips();
  rebuildChart(true);
}
