/**
 * Theme-Aware Semi-Circular SVG Gauges, Digital Detectors & Actuator Indicators
 * Uses CSS variables inside inline SVG so Dark/Light switches stay sharp with zero contrast loss.
 */
import {
  GAUGE_SENSOR_KEYS,
  SAFETY_STATES,
  SENSORS,
  formatSensorValue,
  formatTimestampMYT,
  formatUptime
} from './config.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function initGauges() {
  GAUGE_SENSOR_KEYS.forEach((key) => {
    const container = document.getElementById(`gaugeContainer-${key}`);
    const sensor = SENSORS[key];
    if (!container || !sensor || !sensor.gauge) return;

    const { min, max, ticks, gradient } = sensor.gauge;
    const radius = 78;
    const strokeWidth = 13;
    const cx = 120;
    const cy = 96;
    const arcPath = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;

    const svg = svgEl('svg', { viewBox: '0 0 240 120', role: 'img', 'aria-label': `${sensor.label} gauge` });

    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', {
      id: `grad-${key}`,
      x1: '0%',
      y1: '0%',
      x2: '100%',
      y2: '0%'
    });
    gradient.forEach((s) => {
      grad.appendChild(svgEl('stop', { offset: s.offset, 'stop-color': s.color }));
    });
    defs.appendChild(grad);
    svg.appendChild(defs);

    // Background arc track (theme-aware via CSS var)
    svg.appendChild(
      svgEl('path', {
        d: arcPath,
        fill: 'none',
        stroke: 'var(--gauge-track)',
        'stroke-width': strokeWidth,
        'stroke-linecap': 'round'
      })
    );

    // Gradient value arc
    svg.appendChild(
      svgEl('path', {
        d: arcPath,
        fill: 'none',
        stroke: `url(#grad-${key})`,
        'stroke-width': strokeWidth - 2,
        'stroke-linecap': 'round'
      })
    );

    // Scale ticks & labels (place 0% and 100% endpoint labels below arc feet so the needle never overlaps them)
    ticks.forEach((tickVal) => {
      const fraction = (tickVal - min) / (max - min);
      const angleRad = Math.PI - fraction * Math.PI;
      const innerR = radius - 15;
      const outerR = radius - 8;
      const isStart = fraction <= 0.001;
      const isEnd = fraction >= 0.999;

      svg.appendChild(
        svgEl('line', {
          x1: (cx + innerR * Math.cos(angleRad)).toFixed(2),
          y1: (cy - innerR * Math.sin(angleRad)).toFixed(2),
          x2: (cx + outerR * Math.cos(angleRad)).toFixed(2),
          y2: (cy - outerR * Math.sin(angleRad)).toFixed(2),
          stroke: 'var(--gauge-tick)',
          'stroke-width': '1.5'
        })
      );

      let labelX;
      let labelY;
      if (isStart) {
        labelX = cx - radius;
        labelY = cy + 16;
      } else if (isEnd) {
        labelX = cx + radius;
        labelY = cy + 16;
      } else {
        const textR = radius - 26;
        labelX = cx + textR * Math.cos(angleRad);
        labelY = cy - textR * Math.sin(angleRad) + 3;
      }

      const label = svgEl('text', {
        x: labelX.toFixed(2),
        y: labelY.toFixed(2),
        fill: 'var(--gauge-tick-text)',
        'font-size': '8',
        'font-family': "'JetBrains Mono', monospace",
        'font-weight': '600',
        'text-anchor': 'middle'
      });
      label.textContent = String(tickVal);
      svg.appendChild(label);
    });

    // Needle pivot group
    const anchor = svgEl('g', { transform: `translate(${cx}, ${cy})` });
    const needle = svgEl('g', {
      id: `needle-${key}`,
      style: 'transform-origin: 0px 0px; transform: rotate(-90deg); opacity: 0.35; transition: transform 0.55s cubic-bezier(0.34, 1.4, 0.64, 1), opacity 0.25s ease;'
    });

    needle.appendChild(
      svgEl('polygon', {
        points: `-3,0 0,${-(radius - 17)} 3,0`,
        fill: 'var(--gauge-needle)'
      })
    );
    needle.appendChild(
      svgEl('circle', {
        cx: 0,
        cy: 0,
        r: 6,
        fill: 'var(--gauge-pivot-bg)',
        stroke: 'var(--gauge-pivot-ring)',
        'stroke-width': '2'
      })
    );
    needle.appendChild(
      svgEl('circle', {
        id: `needleDot-${key}`,
        cx: 0,
        cy: 0,
        r: 2.6,
        fill: sensor.colorDark
      })
    );

    anchor.appendChild(needle);
    svg.appendChild(anchor);

    container.textContent = '';
    container.appendChild(svg);
  });
}

function setGaugeValue(key, rawValue) {
  const sensor = SENSORS[key];
  const card = document.getElementById(`gaugeCard-${key}`);
  const valueEl = document.getElementById(`value-${key}`);
  const pillEl = document.getElementById(`threshold-${key}`);
  const needle = document.getElementById(`needle-${key}`);
  const needleDot = document.getElementById(`needleDot-${key}`);

  if (!sensor || !card || !valueEl || !pillEl) return;

  const isValid = rawValue !== null && rawValue !== undefined && Number.isFinite(Number(rawValue));
  card.classList.remove('level-safe', 'level-warn', 'level-crit', 'level-info');
  pillEl.className = 'threshold-pill';
  valueEl.className = 'gauge-value';

  if (!isValid) {
    valueEl.textContent = `-- ${sensor.unit}`;
    pillEl.classList.add('level-unknown');
    pillEl.textContent = '--';
    if (needle) {
      needle.style.transform = 'rotate(-90deg)';
      needle.style.opacity = '0.35';
    }
    return;
  }

  const num = Number(rawValue);
  const evaluation = sensor.evaluate(num);
  valueEl.textContent = formatSensorValue(key, num, true);

  pillEl.classList.add(`level-${evaluation.level}`);
  pillEl.textContent = evaluation.label;
  if (evaluation.level !== 'unknown') {
    card.classList.add(`level-${evaluation.level}`);
  }

  if (evaluation.level === 'crit') {
    valueEl.classList.add('val-crit');
    if (needleDot) needleDot.setAttribute('fill', '#ef4444');
  } else if (evaluation.level === 'warn') {
    valueEl.classList.add('val-warn');
    if (needleDot) needleDot.setAttribute('fill', '#f59e0b');
  } else {
    valueEl.classList.add('val-safe');
    if (needleDot) needleDot.setAttribute('fill', sensor.colorDark);
  }

  if (needle && sensor.gauge) {
    const clamped = Math.max(sensor.gauge.min, Math.min(sensor.gauge.max, num));
    const fraction = (clamped - sensor.gauge.min) / (sensor.gauge.max - sensor.gauge.min);
    const angleDeg = -90 + fraction * 180;
    needle.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;
    needle.style.opacity = '1';
  }
}

function renderDetectors(telemetry) {
  // IR Flame Sensor
  const flameCard = document.getElementById('detectorCard-flame');
  const flamePill = document.getElementById('threshold-flame');
  const flameIcon = document.getElementById('flameIconCircle');
  const flameText = document.getElementById('flameStatusText');
  const flameSub = document.getElementById('flameSubText');

  if (flameCard) {
    flameCard.classList.remove('level-safe', 'level-warn', 'level-crit', 'level-info');
    flamePill.className = 'threshold-pill';
    flameIcon.className = 'detector-icon-circle';

    if (!telemetry || telemetry.flame === undefined || telemetry.flame === null) {
      flamePill.classList.add('level-unknown');
      flamePill.textContent = '--';
      flameIcon.classList.add('flame-idle');
      flameText.textContent = '--';
      flameSub.textContent = 'Optical fire detection (GPIO 4 ISR) · Raw: --';
    } else {
      const detected = telemetry.flame === true || Number(telemetry.flame) >= 1;
      const isGlitch = detected && Number(telemetry.state) === 4;

      if (isGlitch) {
        flameCard.classList.add('level-info');
        flamePill.classList.add('level-info');
        flamePill.textContent = 'GLITCH';
        flameIcon.classList.add('flame-glitch');
        flameText.textContent = 'FALSE ALARM IGNORED';
        flameSub.textContent = 'Flame HIGH (1), but Temp < 30°C & TVOC < 250 ppb — Inspect sensor';
      } else if (detected) {
        flameCard.classList.add('level-crit');
        flamePill.classList.add('level-crit');
        flamePill.textContent = 'DETECTED';
        flameIcon.classList.add('flame-alert');
        flameText.textContent = 'FLAME DETECTED';
        flameSub.textContent = 'Optical IR triggered · Raw: 1 (Cross-checked with BME280/SGP30)';
      } else {
        flameCard.classList.add('level-safe');
        flamePill.classList.add('level-safe');
        flamePill.textContent = 'CLEAR';
        flameIcon.classList.add('flame-clear');
        flameText.textContent = 'NO FLAME (CLEAR)';
        flameSub.textContent = 'Optical IR clear · Raw: 0';
      }
    }
  }

  // HLK-LD2410C mmWave Radar (presence_type + target distance)
  const radarCard = document.getElementById('detectorCard-radar');
  const radarPill = document.getElementById('threshold-radar');
  const radarIcon = document.getElementById('radarIconCircle');
  const radarText = document.getElementById('radarPresenceText');
  const radarDist = document.getElementById('radarDistanceText');
  const radarBar = document.getElementById('radarDistanceBar');
  const radarSub = document.getElementById('radarSubText');

  if (radarCard) {
    radarCard.classList.remove('level-safe', 'level-warn', 'level-crit', 'level-info');
    radarPill.className = 'threshold-pill';
    radarIcon.className = 'detector-icon-circle';

    if (!telemetry) {
      radarPill.classList.add('level-unknown');
      radarPill.textContent = '--';
      radarIcon.classList.add('radar-idle');
      radarText.textContent = '--';
      radarDist.textContent = '-- cm';
      radarBar.style.width = '0%';
      radarSub.textContent = 'HLK-LD2410C 24 GHz · None / Moving / Stationary';
      return;
    }

    const rawType = typeof telemetry.presence_type === 'string' ? telemetry.presence_type.toLowerCase() : '';
    const presenceType = ['none', 'moving', 'stationary'].includes(rawType)
      ? rawType
      : telemetry.presence
        ? 'moving'
        : 'none';
    const distance = Math.max(0, Math.round(Number(telemetry.distance_cm ?? 0) || 0));
    const barPct = presenceType === 'none' ? 0 : Math.min(100, Math.max(4, (distance / 600) * 100));

    radarDist.textContent = presenceType === 'none' ? '0 cm' : `${distance} cm`;
    radarBar.style.width = `${barPct.toFixed(1)}%`;

    if (presenceType === 'moving') {
      radarCard.classList.add('level-info');
      radarPill.classList.add('level-info');
      radarPill.textContent = 'MOVING';
      radarIcon.classList.add('radar-moving');
      radarText.textContent = 'MOVING TARGET';
      radarSub.textContent = `Active motion detected at ${distance} cm`;
    } else if (presenceType === 'stationary') {
      radarCard.classList.add('level-warn');
      radarPill.classList.add('level-warn');
      radarPill.textContent = 'STATIONARY';
      radarIcon.classList.add('radar-stationary');
      radarText.textContent = 'STATIONARY (STILL / BREATHING)';
      radarSub.textContent = `Micro-motion / still human detected at ${distance} cm`;
    } else {
      radarCard.classList.add('level-safe');
      radarPill.classList.add('level-safe');
      radarPill.textContent = 'EMPTY';
      radarIcon.classList.add('radar-none');
      radarText.textContent = 'NO TARGET (EMPTY)';
      radarSub.textContent = 'HLK-LD2410C 24 GHz · Laboratory unoccupied';
    }
  }
}

function renderSafetyAndActuators(telemetry, wsConnected) {
  const banner = document.getElementById('safetyBanner');
  const iconWrap = document.getElementById('safetyStateIcon');
  const titleEl = document.getElementById('safetyStateTitle');
  const descEl = document.getElementById('safetyStateDesc');
  const codePill = document.getElementById('safetyCodePill');
  const livePill = document.getElementById('liveStreamPill');
  const liveText = document.getElementById('liveStreamText');

  const fanCard = document.getElementById('actuatorFanCard');
  const fanIcon = document.getElementById('actuatorFanIcon');
  const fanState = document.getElementById('actuatorFanState');

  const sprCard = document.getElementById('actuatorSprinklerCard');
  const sprState = document.getElementById('actuatorSprinklerState');

  const buzCard = document.getElementById('actuatorBuzzerCard');
  const buzState = document.getElementById('actuatorBuzzerState');

  const ledCard = document.getElementById('actuatorLedCard');
  const ledOrb = document.getElementById('actuatorLedOrb');
  const ledState = document.getElementById('actuatorLedState');

  banner.className = 'safety-banner';
  [fanCard, sprCard, buzCard, ledCard].forEach((c) => {
    c.className = 'actuator-card';
  });
  fanIcon.querySelector('i').classList.remove('fa-spin-slow');

  if (!telemetry || telemetry.state === undefined || telemetry.state === null) {
    banner.classList.add('state-unknown');
    iconWrap.querySelector('i').className = 'fa-solid fa-shield-halved';
    titleEl.textContent = 'AWAITING TELEMETRY';
    descEl.textContent = 'No live packet cached yet for this device. Firmware sends every 3 min when normal, or 1 Hz during hazards.';
    codePill.textContent = 'STATE --';
    livePill.className = 'live-pill inactive';
    liveText.textContent = wsConnected ? 'LISTENING' : 'OFFLINE';

    [fanState, sprState, buzState, ledState].forEach((el) => {
      el.className = 'actuator-state-pill state-off';
      el.textContent = '--';
    });
    ledOrb.className = 'led-orb led-standby';
    return;
  }

  const code = Math.max(0, Math.min(4, parseInt(telemetry.state, 10) || 0));
  const cfg = SAFETY_STATES[code] || SAFETY_STATES[0];

  banner.classList.add(cfg.bannerClass);
  iconWrap.querySelector('i').className = `fa-solid ${cfg.icon}`;
  titleEl.textContent = cfg.title;
  descEl.textContent = cfg.description;
  codePill.textContent = `STATE ${code}`;

  if (wsConnected) {
    livePill.className = 'live-pill';
    liveText.textContent = code >= 1 && code <= 3 ? 'LIVE 1Hz' : 'LIVE';
  } else {
    livePill.className = 'live-pill inactive';
    liveText.textContent = 'CACHED';
  }

  // Fan
  fanState.className = `actuator-state-pill ${cfg.actuators.fan.pillClass}`;
  fanState.textContent = cfg.actuators.fan.text;
  if (cfg.actuators.fan.cardClass) fanCard.classList.add(cfg.actuators.fan.cardClass);
  if (cfg.actuators.fan.active) fanIcon.querySelector('i').classList.add('fa-spin-slow');

  // Sprinkler / Atomizer
  sprState.className = `actuator-state-pill ${cfg.actuators.sprinkler.pillClass}`;
  sprState.textContent = cfg.actuators.sprinkler.text;
  if (cfg.actuators.sprinkler.cardClass) sprCard.classList.add(cfg.actuators.sprinkler.cardClass);

  // Active Buzzer
  buzState.className = `actuator-state-pill ${cfg.actuators.buzzer.pillClass}`;
  buzState.textContent = cfg.actuators.buzzer.text;
  if (cfg.actuators.buzzer.cardClass) buzCard.classList.add(cfg.actuators.buzzer.cardClass);

  // ARGB LED
  ledOrb.className = `led-orb ${cfg.actuators.led.orbClass}`;
  ledState.className = `actuator-state-pill ${cfg.actuators.led.pillClass}`;
  ledState.textContent = cfg.actuators.led.text;
  if (cfg.actuators.led.cardClass) ledCard.classList.add(cfg.actuators.led.cardClass);
}

export function renderNodeMetaStrip(nodeId, telemetry, fleetEntry) {
  const nodeChip = document.getElementById('metaNodeId');
  const onlineChip = document.getElementById('metaOnlineChip');
  const routeChip = document.getElementById('metaRouteChip');
  const cadenceChip = document.getElementById('metaCadenceChip');
  const uptimeEl = document.getElementById('metaUptime');
  const lastUpdateEl = document.getElementById('metaLastUpdate');

  if (nodeChip) nodeChip.querySelector('span').textContent = nodeId || '--';

  if (onlineChip) {
    onlineChip.className = 'meta-chip';
    if (fleetEntry && fleetEntry.online === true) {
      onlineChip.classList.add('meta-status-online');
      onlineChip.querySelector('span:last-child').textContent = 'Online';
    } else if (fleetEntry && fleetEntry.online === false) {
      onlineChip.classList.add('meta-status-offline');
      onlineChip.querySelector('span:last-child').textContent = telemetry && telemetry.via ? 'Wi-Fi Down (LoRa)' : 'Offline';
    } else if (telemetry) {
      onlineChip.classList.add('meta-status-online');
      onlineChip.querySelector('span:last-child').textContent = 'Reporting';
    } else {
      onlineChip.classList.add('meta-status-unknown');
      onlineChip.querySelector('span:last-child').textContent = 'No Signal Yet';
    }
  }

  if (routeChip) {
    routeChip.className = 'meta-chip';
    const icon = routeChip.querySelector('i');
    const text = routeChip.querySelector('span');
    if (telemetry && telemetry.via) {
      routeChip.classList.add('meta-route-lora');
      icon.className = 'fa-solid fa-tower-broadcast';
      const rssi = telemetry.lora_rssi !== undefined && telemetry.lora_rssi !== null ? ` (${telemetry.lora_rssi} dBm)` : '';
      text.textContent = `433 MHz LoRa Fallback${rssi}`;
    } else {
      icon.className = 'fa-solid fa-wifi';
      const wifiRssi = fleetEntry && Number.isFinite(Number(fleetEntry.rssi)) ? ` (${fleetEntry.rssi} dBm)` : '';
      text.textContent = `Wi-Fi MQTT${wifiRssi}`;
    }
  }

  if (cadenceChip) {
    const text = cadenceChip.querySelector('span');
    if (telemetry && telemetry.state !== undefined) {
      const cfg = SAFETY_STATES[telemetry.state] || SAFETY_STATES[0];
      text.textContent = cfg.cadence;
    } else {
      text.textContent = 'Awaiting Data';
    }
  }

  if (uptimeEl) {
    uptimeEl.textContent = telemetry ? `Uptime: ${formatUptime(telemetry.uptime_s)}` : 'Uptime: --';
  }
  if (lastUpdateEl) {
    const ts = (telemetry && telemetry.received_at) || (fleetEntry && fleetEntry.last_seen) || null;
    lastUpdateEl.textContent = ts ? `Last update: ${formatTimestampMYT(ts)} MYT` : 'Last update: --';
  }
}

export function renderLiveTelemetry(nodeId, telemetry, { wsConnected = false, fleetEntry = null } = {}) {
  renderNodeMetaStrip(nodeId, telemetry, fleetEntry);
  renderSafetyAndActuators(telemetry, wsConnected);
  GAUGE_SENSOR_KEYS.forEach((key) => {
    setGaugeValue(key, telemetry ? telemetry[key] : null);
  });
  renderDetectors(telemetry);
}
