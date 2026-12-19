/**
 * Versioned Scientific Experiment & Dataset Schema (v1.0.0)
 *
 * Pure ES module (browser, Web Worker, and Node 24 compatible; zero external deps).
 * Enforces explicit softening conventions, step policies, characteristic scales,
 * provenance badges, prototype-pollution protection, and UTF-8 byte limits.
 */

export const DATASET_SCHEMA_VERSION = '1.0.0';
export const SOFTENING_CONVENTION = 'plummer_epsilon_squared';
export const METHOD_BADGE_REFERENCE = 'reference-numerical';
export const EXPECTED_BODY_COUNT = 3;

export const ALLOWED_UNIT_KEYS = Object.freeze(['normalized', 'astronomical']);
export const ALLOWED_STEP_POLICIES = Object.freeze([
  'fixed_unscaled',
  'adaptive_dopri45',
  'adaptive_rk4_sd',
]);
export const ALLOWED_SAMPLE_MODES = Object.freeze([
  'exact_step',
  'dense_hermite',
]);
export const STEP_POLICY_INTEGRATORS = Object.freeze({
  fixed_unscaled: Object.freeze(['euler', 'verlet', 'leapfrog', 'rk4', 'yoshida4']),
  adaptive_dopri45: Object.freeze(['dopri45']),
  adaptive_rk4_sd: Object.freeze(['stepDoubling']),
});
export const ALLOWED_INTEGRATORS = Object.freeze([
  'euler',
  'verlet',
  'leapfrog',
  'rk4',
  'yoshida4',
  'dopri45',
  'stepDoubling',
]);
export const ALLOWED_SPLITS = Object.freeze([
  'train',
  'val',
  'test',
  'ood',
  'unassigned',
]);
export const ALLOWED_TERMINATION_REASONS = Object.freeze([
  'completed',
  'singularity',
  'non_finite',
  'adaptive_failure',
  'escape',
  'collision',
  'cancelled',
]);
export const ALLOWED_METHOD_LABELS = Object.freeze([
  'reference-numerical',
  'ml-prediction',
  'quantum-simulation',
  'quantum-inspired',
  'quantum-hardware',
]);

export const DATASET_LIMITS = Object.freeze({
  MAX_DATASET_IMPORT_BYTES: 10 * 1024 * 1024, // 10 MB UTF-8 cap
  MAX_TRAJECTORIES_PER_DATASET: 1000,
  MAX_SAMPLES_PER_TRAJECTORY: 50000,
  MAX_TOTAL_SAMPLES: 250000,
  MAX_FIXED_STEPS: 200000,
  MAX_ADAPTIVE_ITERATIONS: 200000,
  MAX_STRING_LENGTH: 512,
});

export const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

/**
 * Compute exact UTF-8 byte length (avoids UTF-16 `.length` undercounting).
 */
export function utf8ByteLength(str) {
  if (typeof str !== 'string') return 0;
  if (textEncoder) return textEncoder.encode(str).byteLength;
  if (typeof Buffer !== 'undefined') return Buffer.byteLength(str, 'utf8');
  return str.length;
}

/**
 * Check recursively for forbidden prototype-pollution keys on parsed objects.
 */
export function findForbiddenKey(value, path = '$', seen = new Set()) {
  if (value === null || typeof value !== 'object') return null;
  if (seen.has(value)) return `${path}: circular reference`;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findForbiddenKey(value[i], `${path}[${i}]`, seen);
      if (hit) {
        seen.delete(value);
        return hit;
      }
    }
    seen.delete(value);
    return null;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      seen.delete(value);
      return `${path}.${key}: forbidden key`;
    }
    const hit = findForbiddenKey(value[key], `${path}.${key}`, seen);
    if (hit) {
      seen.delete(value);
      return hit;
    }
  }
  seen.delete(value);
  return null;
}

/**
 * Safe JSON parser that rejects oversized UTF-8 payloads and prototype-pollution keys
 * before returning the parsed value.
 */
export function safeParseDatasetJSON(jsonText, maxBytes = DATASET_LIMITS.MAX_DATASET_IMPORT_BYTES) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('Dataset JSON must be a non-empty string');
  }
  const bytes = utf8ByteLength(jsonText);
  if (bytes > maxBytes) {
    throw new Error(`Dataset JSON exceeds UTF-8 byte limit (${bytes} > ${maxBytes})`);
  }

  // Reject forbidden keys directly during parsing (JSON.parse reviver would otherwise skip stripped keys silently)
  let forbiddenHit = null;
  const parsed = JSON.parse(jsonText, (key, value) => {
    if (FORBIDDEN_KEYS.has(key)) {
      forbiddenHit = key;
      return undefined;
    }
    return value;
  });

  if (forbiddenHit) {
    throw new Error(`Forbidden prototype-pollution key detected in JSON: "${forbiddenHit}"`);
  }
  return parsed;
}

/**
 * Deterministic canonical JSON serialization with lexicographically sorted object keys.
 * Ensures identical SHA-256 digests across JS runtimes and key insertion orders.
 */
export function canonicalJsonStringify(value) {
  if (value === null || value === undefined) return 'null';
  const t = typeof value;
  if (t === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Cannot canonically serialize non-finite number: ${value}`);
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (t === 'boolean' || t === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  if (t === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(value[k])}`).join(',')}}`;
  }
  throw new Error(`Unsupported value type in canonical JSON serialization: ${t}`);
}

/**
 * Compute lowercase hex SHA-256 digest of a UTF-8 string using Web Crypto API
 * (supported in modern browsers, Web Workers, and Node >= 19).
 */
export async function computeSha256Hex(text) {
  if (typeof text !== 'string') {
    throw new Error('computeSha256Hex expects a string input');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto subtle.digest is unavailable in this runtime');
  }
  const bytes = textEncoder
    ? textEncoder.encode(text)
    : Uint8Array.from(Buffer.from(text, 'utf8'));
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Compute canonical SHA-256 checksum for a dataset payload (excluding any embedded checksum field).
 */
export async function computeDatasetChecksum(dataset) {
  if (!dataset || typeof dataset !== 'object') {
    throw new Error('computeDatasetChecksum expects a dataset object');
  }
  const manifestCopy = dataset.manifest && typeof dataset.manifest === 'object'
    ? { ...dataset.manifest }
    : {};
  delete manifestCopy.checksum;
  delete manifestCopy.checksumAlgorithm;
  const payload = {
    schemaVersion: dataset.schemaVersion,
    manifest: manifestCopy,
    trajectories: dataset.trajectories,
  };
  const canonical = canonicalJsonStringify(payload);
  return computeSha256Hex(canonical);
}

/**
 * Helper to validate a finite 3-element numeric vector.
 */
export function isFiniteVec3(v) {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    typeof v[0] === 'number' && Number.isFinite(v[0]) &&
    typeof v[1] === 'number' && Number.isFinite(v[1]) &&
    typeof v[2] === 'number' && Number.isFinite(v[2])
  );
}

/**
 * Helper to validate a phase-space state { pos: [N][3], vel: [N][3] }.
 */
export function validateStateShape(state, bodyCount = EXPECTED_BODY_COUNT, path = 'state') {
  const errors = [];
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return [`${path}: must be an object with pos and vel arrays`];
  }
  if (!Array.isArray(state.pos) || state.pos.length !== bodyCount) {
    errors.push(`${path}.pos: expected array of length ${bodyCount}`);
  } else {
    for (let i = 0; i < bodyCount; i++) {
      if (!isFiniteVec3(state.pos[i])) {
        errors.push(`${path}.pos[${i}]: expected finite [x, y, z] vector`);
      }
    }
  }
  if (!Array.isArray(state.vel) || state.vel.length !== bodyCount) {
    errors.push(`${path}.vel: expected array of length ${bodyCount}`);
  } else {
    for (let i = 0; i < bodyCount; i++) {
      if (!isFiniteVec3(state.vel[i])) {
        errors.push(`${path}.vel[${i}]: expected finite [vx, vy, vz] vector`);
      }
    }
  }
  return errors;
}

/**
 * Validate a non-empty bounded string.
 */
export function isValidNonEmptyString(value, maxLength = DATASET_LIMITS.MAX_STRING_LENGTH) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

/**
 * Validate experiment config object according to schema v1.0.0.
 */
export function validateExperimentConfig(config, path = 'config') {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return [`${path}: must be a plain object`];
  }

  if (config.softeningConvention !== SOFTENING_CONVENTION) {
    errors.push(
      `${path}.softeningConvention: must be "${SOFTENING_CONVENTION}", got ${JSON.stringify(config.softeningConvention)}`
    );
  }
  if (typeof config.softeningSq !== 'number' || !Number.isFinite(config.softeningSq) || config.softeningSq < 0) {
    errors.push(`${path}.softeningSq: must be a finite number >= 0`);
  } else if (
    typeof config.softeningLength !== 'number' ||
    !Number.isFinite(config.softeningLength) ||
    config.softeningLength < 0
  ) {
    errors.push(`${path}.softeningLength: must be a finite number >= 0`);
  } else {
    const expectedLen = Math.sqrt(config.softeningSq);
    if (Math.abs(config.softeningLength - expectedLen) > 1e-12) {
      errors.push(
        `${path}.softeningLength: inconsistent with sqrt(softeningSq) (${config.softeningLength} vs ${expectedLen})`
      );
    }
  }

  if (!ALLOWED_STEP_POLICIES.includes(config.stepPolicy)) {
    errors.push(
      `${path}.stepPolicy: must be one of [${ALLOWED_STEP_POLICIES.join(', ')}], got ${JSON.stringify(config.stepPolicy)}`
    );
  }
  if (!ALLOWED_INTEGRATORS.includes(config.integrator)) {
    errors.push(
      `${path}.integrator: must be one of [${ALLOWED_INTEGRATORS.join(', ')}], got ${JSON.stringify(config.integrator)}`
    );
  } else if (
    ALLOWED_STEP_POLICIES.includes(config.stepPolicy) &&
    !STEP_POLICY_INTEGRATORS[config.stepPolicy].includes(config.integrator)
  ) {
    errors.push(
      `${path}: stepPolicy "${config.stepPolicy}" is incompatible with integrator "${config.integrator}" (allowed: [${STEP_POLICY_INTEGRATORS[config.stepPolicy].join(', ')}])`
    );
  }
  if (config.sampleMode !== undefined) {
    if (!ALLOWED_SAMPLE_MODES.includes(config.sampleMode)) {
      errors.push(
        `${path}.sampleMode: must be one of [${ALLOWED_SAMPLE_MODES.join(', ')}], got ${JSON.stringify(config.sampleMode)}`
      );
    } else if (config.sampleMode === 'dense_hermite' && config.stepPolicy !== 'adaptive_dopri45') {
      errors.push(
        `${path}.sampleMode: "dense_hermite" is only supported for stepPolicy "adaptive_dopri45"`
      );
    }
  }
  if (!ALLOWED_UNIT_KEYS.includes(config.unitKey)) {
    errors.push(
      `${path}.unitKey: must be one of [${ALLOWED_UNIT_KEYS.join(', ')}], got ${JSON.stringify(config.unitKey)}`
    );
  }

  if (!Array.isArray(config.masses) || config.masses.length !== EXPECTED_BODY_COUNT) {
    errors.push(`${path}.masses: must be an array of ${EXPECTED_BODY_COUNT} positive finite numbers`);
  } else {
    for (let i = 0; i < config.masses.length; i++) {
      const m = config.masses[i];
      if (typeof m !== 'number' || !Number.isFinite(m) || m <= 0) {
        errors.push(`${path}.masses[${i}]: must be a finite positive number, got ${m}`);
      }
    }
  }

  if (typeof config.G !== 'number' || !Number.isFinite(config.G) || config.G <= 0) {
    errors.push(`${path}.G: must be a finite positive number`);
  }
  if (typeof config.dt !== 'number' || !Number.isFinite(config.dt) || config.dt <= 0) {
    errors.push(`${path}.dt: must be a finite positive number`);
  }
  if (typeof config.duration !== 'number' || !Number.isFinite(config.duration) || config.duration <= 0) {
    errors.push(`${path}.duration: must be a finite positive number`);
  }
  if (typeof config.sampleEvery !== 'number' || !Number.isFinite(config.sampleEvery) || config.sampleEvery <= 0) {
    errors.push(`${path}.sampleEvery: must be a finite positive number`);
  }
  if (typeof config.seed !== 'number' || !Number.isInteger(config.seed)) {
    errors.push(`${path}.seed: must be an integer`);
  }

  if (config.stepPolicy === 'adaptive_dopri45' || config.stepPolicy === 'adaptive_rk4_sd') {
    if (typeof config.dtMin !== 'number' || !Number.isFinite(config.dtMin) || config.dtMin <= 0) {
      errors.push(`${path}.dtMin: required positive finite number for adaptive stepPolicy`);
    }
    if (typeof config.dtMax !== 'number' || !Number.isFinite(config.dtMax) || config.dtMax <= 0) {
      errors.push(`${path}.dtMax: required positive finite number for adaptive stepPolicy`);
    }
    if (
      typeof config.dtMin === 'number' &&
      typeof config.dtMax === 'number' &&
      config.dtMin > config.dtMax
    ) {
      errors.push(`${path}: dtMin (${config.dtMin}) cannot exceed dtMax (${config.dtMax})`);
    }
    if (typeof config.rtol !== 'number' || !Number.isFinite(config.rtol) || config.rtol < 0) {
      errors.push(`${path}.rtol: required finite number >= 0 for adaptive stepPolicy`);
    }
    if (typeof config.atolPosition !== 'number' || !Number.isFinite(config.atolPosition) || config.atolPosition <= 0) {
      errors.push(`${path}.atolPosition: required finite number > 0 for adaptive stepPolicy`);
    }
    if (typeof config.atolVelocity !== 'number' || !Number.isFinite(config.atolVelocity) || config.atolVelocity <= 0) {
      errors.push(`${path}.atolVelocity: required finite number > 0 for adaptive stepPolicy`);
    }
  }

  const cs = config.characteristicScales;
  if (!cs || typeof cs !== 'object' || Array.isArray(cs)) {
    errors.push(`${path}.characteristicScales: required object`);
  } else {
    for (const field of ['MStar', 'LStar', 'TStar', 'VStar', 'EStar', 'G']) {
      if (typeof cs[field] !== 'number' || !Number.isFinite(cs[field]) || cs[field] <= 0) {
        errors.push(`${path}.characteristicScales.${field}: must be a finite positive number`);
      }
    }
    if (!ALLOWED_UNIT_KEYS.includes(cs.unitKey)) {
      errors.push(`${path}.characteristicScales.unitKey: invalid unitKey ${JSON.stringify(cs.unitKey)}`);
    }
  }

  return errors;
}

/**
 * Validate provenance metadata.
 */
export function validateProvenance(provenance, path = 'provenance') {
  const errors = [];
  if (!provenance || typeof provenance !== 'object' || Array.isArray(provenance)) {
    return [`${path}: must be a plain object`];
  }
  if (!isValidNonEmptyString(provenance.source)) {
    errors.push(`${path}.source: required non-empty string`);
  }
  if (!isValidNonEmptyString(provenance.modelScope)) {
    errors.push(`${path}.modelScope: required non-empty string`);
  }
  if (!isValidNonEmptyString(provenance.generatorVersion, 64)) {
    errors.push(`${path}.generatorVersion: required non-empty string`);
  }
  if (!ALLOWED_METHOD_LABELS.includes(provenance.methodLabel)) {
    errors.push(
      `${path}.methodLabel: must be one of [${ALLOWED_METHOD_LABELS.join(', ')}]`
    );
  }
  if (!isValidNonEmptyString(provenance.verificationStatus, 64)) {
    errors.push(`${path}.verificationStatus: required non-empty string`);
  }
  return errors;
}

/**
 * Validate splitGroup object for leak-free grouped splitting.
 */
export function validateSplitGroup(splitGroup, path = 'splitGroup') {
  const errors = [];
  if (!splitGroup || typeof splitGroup !== 'object' || Array.isArray(splitGroup)) {
    return [`${path}: must be a plain object`];
  }
  if (!isValidNonEmptyString(splitGroup.familyId, 128)) {
    errors.push(`${path}.familyId: required non-empty string`);
  }
  if (!isValidNonEmptyString(splitGroup.regimeId, 128)) {
    errors.push(`${path}.regimeId: required non-empty string`);
  }
  if (typeof splitGroup.seed !== 'number' || !Number.isInteger(splitGroup.seed)) {
    errors.push(`${path}.seed: required integer`);
  }
  return errors;
}
