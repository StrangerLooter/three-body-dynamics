/**
 * Neural Network Lab Report Schema (v1.0.0)
 *
 * Lightweight pure ES module with zero `three`, `katex`, or ML runtime imports.
 * Validates offline Phase 2 benchmark reports before lazy UI rendering (Phase 7).
 */

export const NEURAL_REPORT_SCHEMA_VERSION = '1.0.0';
export const ALLOWED_REPORT_METHOD_LABELS = Object.freeze([
  'reference-numerical',
  'ml-prediction',
]);
export const REQUIRED_SPLITS = Object.freeze(['train', 'val', 'test', 'ood']);

const MAX_REPORT_BYTES = 5 * 1024 * 1024;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function isNonNegFiniteOrNull(v) {
  return v === null || (isFiniteNum(v) && v >= 0);
}

function findForbidden(val, seen = new Set()) {
  if (val === null || typeof val !== 'object') return null;
  if (seen.has(val)) return 'circular reference';
  seen.add(val);
  if (Array.isArray(val)) {
    for (const item of val) {
      const hit = findForbidden(item, seen);
      if (hit) return hit;
    }
    seen.delete(val);
    return null;
  }
  for (const key of Object.getOwnPropertyNames(val)) {
    if (FORBIDDEN_KEYS.has(key)) return `forbidden key "${key}"`;
    const hit = findForbidden(val[key], seen);
    if (hit) return hit;
  }
  seen.delete(val);
  return null;
}

/**
 * Validate a parsed Phase 2 Neural Lab benchmark report object.
 */
export function validateNeuralBenchmarkReport(report) {
  const errors = [];
  const forbidden = findForbidden(report);
  if (forbidden) {
    return { ok: false, errors: [`Security violation: ${forbidden}`] };
  }
  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    return { ok: false, errors: ['Report root must be a plain object'] };
  }
  if (report.schemaVersion !== NEURAL_REPORT_SCHEMA_VERSION) {
    errors.push(`schemaVersion: expected "${NEURAL_REPORT_SCHEMA_VERSION}"`);
  }
  if (typeof report.reportId !== 'string' || !report.reportId.trim()) {
    errors.push('reportId: required non-empty string');
  }

  // Dataset provenance checks
  const ds = report.dataset;
  if (!ds || typeof ds !== 'object') {
    errors.push('dataset: required metadata object');
  } else {
    if (typeof ds.datasetId !== 'string' || !ds.datasetId.trim()) {
      errors.push('dataset.datasetId: required non-empty string');
    }
    if (typeof ds.canonicalChecksum !== 'string' || !/^[a-f0-9]{64}$/.test(ds.canonicalChecksum)) {
      errors.push('dataset.canonicalChecksum: must be a 64-char lowercase hex SHA-256');
    }
    if (ds.fileSha256 !== undefined && (typeof ds.fileSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(ds.fileSha256))) {
      errors.push('dataset.fileSha256: must be a 64-char lowercase hex SHA-256');
    }
    if (ds.excludedFailureCount !== undefined && (!Number.isInteger(ds.excludedFailureCount) || ds.excludedFailureCount < 0)) {
      errors.push('dataset.excludedFailureCount: must be a non-negative integer');
    }
  }

  // Scientific honesty guard
  if (report.scientificClaims?.mlReplacesReferenceSolver !== false) {
    errors.push('scientificClaims.mlReplacesReferenceSolver must be explicitly false');
  }
  if (!Array.isArray(report.limitations) || report.limitations.length === 0) {
    errors.push('limitations: must list at least one documented limitation');
  }

  if (!Array.isArray(report.models) || report.models.length === 0) {
    errors.push('models: must be a non-empty array');
    return { ok: false, errors };
  }

  const seenIds = new Set();
  for (let i = 0; i < report.models.length; i++) {
    const m = report.models[i];
    const p = `models[${i}]`;
    if (!m || typeof m !== 'object') {
      errors.push(`${p}: must be an object`);
      continue;
    }
    if (typeof m.id !== 'string' || !m.id.trim()) {
      errors.push(`${p}.id: required non-empty string`);
    } else if (seenIds.has(m.id)) {
      errors.push(`${p}.id: duplicate id "${m.id}"`);
    } else {
      seenIds.add(m.id);
    }
    if (!ALLOWED_REPORT_METHOD_LABELS.includes(m.methodLabel)) {
      errors.push(`${p}.methodLabel: must be one of [${ALLOWED_REPORT_METHOD_LABELS.join(', ')}]`);
    }
    if (m.isReferenceSolver === true && m.methodLabel !== 'reference-numerical') {
      errors.push(`${p}: reference solver must carry methodLabel "reference-numerical"`);
    }
    if (!m.metrics || typeof m.metrics !== 'object') {
      errors.push(`${p}.metrics: required object`);
      continue;
    }
    for (const split of REQUIRED_SPLITS) {
      const sm = m.metrics[split];
      if (!sm || typeof sm !== 'object') {
        errors.push(`${p}.metrics.${split}: missing split metrics`);
        continue;
      }
      if (!Number.isInteger(sm.windowCount) || sm.windowCount < 0) {
        errors.push(`${p}.metrics.${split}.windowCount: must be a non-negative integer`);
      }
      for (const field of [
        'positionRmse',
        'positionMae',
        'velocityRmse',
        'velocityMae',
        'energyDriftMean',
        'energyDriftMax',
        'relEnergyDriftMax',
        'angularMomentumDriftMean',
        'angularMomentumDriftMax',
        'inferenceLatencyMsPerStep',
      ]) {
        if (field in sm && !isNonNegFiniteOrNull(sm[field])) {
          errors.push(`${p}.metrics.${split}.${field}: must be non-negative finite number or null`);
        } else if (
          (field === 'positionRmse' ||
            field === 'velocityRmse' ||
            field === 'energyDriftMax' ||
            field === 'angularMomentumDriftMax') &&
          !isNonNegFiniteOrNull(sm[field])
        ) {
          errors.push(`${p}.metrics.${split}.${field}: must be non-negative finite number or null`);
        }
      }
      if (sm.horizonCurve !== undefined) {
        if (!Array.isArray(sm.horizonCurve)) {
          errors.push(`${p}.metrics.${split}.horizonCurve: must be an array`);
        } else {
          for (let h = 0; h < sm.horizonCurve.length; h++) {
            const pt = sm.horizonCurve[h];
            if (!pt || typeof pt !== 'object') {
              errors.push(`${p}.metrics.${split}.horizonCurve[${h}]: must be an object`);
              continue;
            }
            if (!Number.isInteger(pt.step) || pt.step < 1) {
              errors.push(`${p}.metrics.${split}.horizonCurve[${h}].step: must be an integer >= 1`);
            }
            if (!isNonNegFiniteOrNull(pt.positionRmse) || !isNonNegFiniteOrNull(pt.velocityRmse)) {
              errors.push(`${p}.metrics.${split}.horizonCurve[${h}]: RMSE values must be non-negative finite numbers or null`);
            }
          }
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Safely parse and validate a raw Neural Lab benchmark JSON string.
 */
export function parseAndValidateNeuralReportJSON(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, errors: ['Report JSON must be a non-empty string'], report: null };
  }
  const bytes = new TextEncoder().encode(jsonText).byteLength;
  if (bytes > MAX_REPORT_BYTES) {
    return { ok: false, errors: [`Report JSON exceeds byte limit (${bytes} > ${MAX_REPORT_BYTES})`], report: null };
  }
  let parsed;
  try {
    let badKey = null;
    parsed = JSON.parse(jsonText, (key, value) => {
      if (FORBIDDEN_KEYS.has(key)) {
        badKey = key;
        return undefined;
      }
      return value;
    });
    if (badKey) {
      return { ok: false, errors: [`Forbidden key detected: "${badKey}"`], report: null };
    }
  } catch (err) {
    return { ok: false, errors: [err.message], report: null };
  }
  const check = validateNeuralBenchmarkReport(parsed);
  return { ok: check.ok, errors: check.errors, report: check.ok ? parsed : null };
}
