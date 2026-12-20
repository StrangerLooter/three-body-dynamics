import { EXPORT_KEYS } from '../constants/exportKeys.js';
import { computeCharacteristicScales } from '../physics/units.js';

export const MAX_EXPERIMENT_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB cap
export const MAX_HISTORY_ROWS = 50000;

/**
 * Neutralize spreadsheet formula-injection on untrusted string cells
 * while preserving legitimate numeric telemetry (including negative numbers).
 */
export function sanitizeCsvCell(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : '';
  }
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildExportCSV(H = {}) {
  const n = H?.t ? H.t.length : 0;
  const lines = [EXPORT_KEYS.join(',')];
  for (let i = 0; i < n; i++) {
    lines.push(EXPORT_KEYS.map((k) => sanitizeCsvCell(H[k]?.[i])).join(','));
  }
  return lines.join('\n');
}

export const EXPERIMENT_SCHEMA_VERSION = '1.0.0';

export function buildExportJSON(H = {}) {
  const n = H?.t ? H.t.length : 0;
  const rows = [];
  for (let i = 0; i < n; i++) {
    const row = {};
    EXPORT_KEYS.forEach((k) => {
      const val = H[k]?.[i];
      row[k] = typeof val === 'number' && !Number.isFinite(val) ? null : (val ?? null);
    });
    rows.push(row);
  }
  return JSON.stringify(rows, null, 2);
}

/**
 * Versioned reproducible experiment export envelope (contains initial conditions,
 * numerical config, baselines, chaos parameters, and sampled history).
 */
/**
 * Build a minimal, serializable simulation replay configuration (Master Prompt XXIII — Release A).
 * Explicitly records softeningSq = eps^2, units, frame, integrator, tolerances, and provenance.
 * Note: Numerical agreement across browsers/CPUs is expected; cross-platform bitwise identity is not guaranteed.
 */
export function buildReplayConfig(sim, meta = {}) {
  const softeningSq = Number.isFinite(sim?.softeningSq) ? sim.softeningSq : 1e-4;
  return {
    schemaVersion: EXPERIMENT_SCHEMA_VERSION,
    replayPolicy: 'numerical_agreement_not_guaranteed_bitwise_cross_platform',
    appVersion: meta.appVersion || '1.0.0',
    commitSha: meta.commitSha || null,
    presetKey: sim?.presetKey || 'custom',
    provenance: sim?.provenance || (sim?.presetKey === 'solarSystemJPL' ? 'NASA/JPL Horizons DE441 J2000.0 (3-body subset)' : 'Internal benchmark / user configuration'),
    units: sim?.units || 'Normalized (G = 1)',
    frame: sim?.frame || 'Barycentric',
    G: sim?.G ?? 1,
    softeningConvention: 'plummer_epsilon_squared',
    softeningSq,
    softeningLength: Math.sqrt(Math.max(0, softeningSq)),
    masses: [...(sim?.masses || [])],
    initialState: sim?.initialState ? JSON.parse(JSON.stringify(sim.initialState)) : null,
    integrator: sim?.integrator || 'rk4',
    dt: sim?.dt ?? 0.006,
    adaptiveOn: Boolean(sim?.adaptiveOn),
    adaptiveMethod: sim?.adaptiveMethod || 'dopri45',
    dtMin: sim?.dtMin ?? 0.0005,
    dtMax: sim?.dtMax ?? 0.02,
    tolerance: sim?.tolerance ?? 1e-6,
    seed: sim?.seed ?? 1337,
    duration: meta.duration ?? sim?.simTime ?? null,
    samplingCadenceSec: meta.samplingCadenceSec ?? 0.1,
  };
}

export function buildExperimentJSON(sim, H = {}, meta = {}) {
  const historyRows = JSON.parse(buildExportJSON(H));
  const envelope = {
    schemaVersion: EXPERIMENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: meta.appVersion || '1.0.0',
    config: {
      presetKey: sim?.presetKey || 'custom',
      units: sim?.units || 'Normalized (G = 1)',
      frame: sim?.frame || 'Barycentric',
      masses: [...(sim?.masses || [])],
      radii: [...(sim?.radii || [])],
      G: sim?.G ?? 1,
      softeningSq: sim?.softeningSq ?? 1e-4,
      softeningLength: Math.sqrt(Math.max(0, sim?.softeningSq ?? 1e-4)),
      characteristicScales: computeCharacteristicScales({
        masses: sim?.masses || [1, 1, 1],
        G: sim?.G ?? 1,
        unitKey: (sim?.units || '').includes('AU') ? 'astronomical' : 'normalized',
      }),
      integrator: sim?.integrator || 'rk4',
      dt: sim?.dt ?? 0.006,
      adaptiveOn: !!sim?.adaptiveOn,
      adaptiveMethod: sim?.adaptiveMethod || 'dopri45',
      dtMin: sim?.dtMin ?? 0.0005,
      dtMax: sim?.dtMax ?? 0.02,
      tolerance: sim?.tolerance ?? 1e-6,
      atolPosition: sim?.atolPosition ?? sim?.tolerance ?? 1e-6,
      atolVelocity: sim?.atolVelocity ?? sim?.tolerance ?? 1e-6,
      speed: sim?.speed ?? 1,
      seed: sim?.seed ?? 1337,
    },
    provenance: {
      source: sim?.provenance || (sim?.presetKey === 'solarSystemJPL' ? 'NASA/JPL Horizons DE441 J2000.0 (3-body subset)' : 'Internal benchmark / user configuration'),
      modelScope: 'Softened or idealized Newtonian 3-body point-mass gravity',
      runtime: typeof navigator !== 'undefined' ? navigator.userAgent : 'Node.js',
    },
    initialState: sim?.initialState ? JSON.parse(JSON.stringify(sim.initialState)) : null,
    currentState: sim?.state ? JSON.parse(JSON.stringify(sim.state)) : null,
    baselines: {
      initialEnergy: sim?.initialEnergy ?? null,
      simTime: sim?.simTime ?? 0,
      adaptiveRejections: sim?.adaptiveRejections ?? 0,
    },
    chaos: {
      chaosOn: !!sim?.chaosOn,
      epsilon: sim?.epsilon ?? 1e-6,
      perturbTarget: sim?.perturbTarget || 'all',
      perturbType: sim?.perturbType || 'position',
      chaosInitialSep: sim?.chaosInitialSep ?? 0,
    },
    terminationReason: meta.terminationReason || (sim?.numericalWarning ? sim.numericalWarning : 'manual_export'),
    samplingCadenceSec: 0.1,
    history: historyRows,
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Safely parse and validate either a versioned experiment JSON envelope
 * or a legacy history-only JSON array.
 */
export function parseAndValidateExperimentJSON(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('Empty experiment JSON');
  }
  if (jsonText.length > MAX_EXPERIMENT_IMPORT_BYTES) {
    throw new Error('Experiment JSON exceeds 2 MB size limit');
  }
  const parsed = JSON.parse(jsonText, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });

  if (Array.isArray(parsed)) {
    if (parsed.length > MAX_HISTORY_ROWS) {
      throw new Error(`Legacy history exceeds ${MAX_HISTORY_ROWS} row limit`);
    }
    const cleanRows = parsed.filter((r) => r && typeof r === 'object' && !Array.isArray(r));
    return { kind: 'legacy-history', history: cleanRows };
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid experiment JSON root');
  }
  if (!parsed.schemaVersion || !parsed.config || !parsed.initialState) {
    throw new Error('Missing required experiment fields (schemaVersion, config, initialState)');
  }
  if (Array.isArray(parsed.history) && parsed.history.length > MAX_HISTORY_ROWS) {
    throw new Error(`Experiment history exceeds ${MAX_HISTORY_ROWS} row limit`);
  }
  const { masses } = parsed.config;
  const { pos, vel } = parsed.initialState;
  if (!Array.isArray(masses) || masses.length !== 3 || !masses.every((m) => Number.isFinite(m) && m > 0)) {
    throw new Error('Invalid masses in experiment config');
  }
  if (!Array.isArray(pos) || pos.length !== 3 || !Array.isArray(vel) || vel.length !== 3) {
    throw new Error('Invalid initialState pos/vel arrays');
  }
  for (let i = 0; i < 3; i++) {
    if (
      !Array.isArray(pos[i]) || pos[i].length !== 3 || !pos[i].every(Number.isFinite) ||
      !Array.isArray(vel[i]) || vel[i].length !== 3 || !vel[i].every(Number.isFinite)
    ) {
      throw new Error(`Non-finite or malformed state coordinates for body ${i + 1}`);
    }
  }
  return { kind: 'experiment-v1', experiment: parsed };
}

export function downloadTextFile(content, filename, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function captureCanvasScreenshot(renderer, filename = `three-body-dynamics-${Date.now()}.png`) {
  if (!renderer) return;
  const url = renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
