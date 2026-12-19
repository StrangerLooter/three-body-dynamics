/**
 * Chaos Intelligence Lab Schema (v1.0.0)
 *
 * Pure ES module (zero `three`, `katex`, or ML runtime imports).
 * Enforces bounded parameter-sweep budgets, explicit outcome taxonomy,
 * and strict distinction between reference numerical diagnostics and heuristic ML labels.
 */

export const CHAOS_SCHEMA_VERSION = '1.0.0';
export const SOFTENING_CONVENTION = 'plummer_epsilon_squared';

export const CHAOS_OUTCOMES = Object.freeze([
  'bound_like',
  'escape_observed',
  'close_encounter',
  'collision_or_singularity',
  'numerical_failure',
  'unknown',
]);

export const CHAOS_TERMINATION_REASONS = Object.freeze([
  'completed',
  'escape',
  'collision',
  'singularity',
  'non_finite',
  'numerical_failure',
  'adaptive_failure',
  'cancelled',
  'unknown',
]);

export const CHAOS_METHODS = Object.freeze([
  'twin_perturbation',
  'benettin_renormalized',
  'variational_tangent',
]);

export const ALLOWED_CHAOS_INTEGRATORS = Object.freeze([
  'euler',
  'verlet',
  'leapfrog',
  'rk4',
  'yoshida4',
  'dopri45',
  'stepDoubling',
]);

export const ALLOWED_MAP_AXES = Object.freeze([
  'massRatio',
  'separationScale',
  'velocityScale',
  'perturbationMagnitude',
  'angularMomentumScale',
]);

export const CHAOS_LIMITS = Object.freeze({
  MAX_STEPS: 50000,
  MAX_ADAPTIVE_ITERATIONS: 50000,
  MAX_GRID_AXIS: 32,
  MAX_GRID_CELLS: 256,
  MIN_PERTURBATION: 1e-12,
  MAX_PERTURBATION: 1e-1,
});

function isFinitePositive(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function isFiniteNonNeg(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isVec3(v) {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    typeof v[0] === 'number' && Number.isFinite(v[0]) &&
    typeof v[1] === 'number' && Number.isFinite(v[1]) &&
    typeof v[2] === 'number' && Number.isFinite(v[2])
  );
}

/**
 * Validate a chaos perturbation experiment configuration.
 */
export function validateChaosExperimentConfig(config) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { ok: false, errors: ['config must be a plain object'] };
  }

  if (config.method !== undefined && !CHAOS_METHODS.includes(config.method)) {
    errors.push(`method must be one of [${CHAOS_METHODS.join(', ')}]`);
  }
  if (config.integrator !== undefined && !ALLOWED_CHAOS_INTEGRATORS.includes(config.integrator)) {
    errors.push(`integrator must be one of [${ALLOWED_CHAOS_INTEGRATORS.join(', ')}]`);
  }
  if (config.renormEvery !== undefined && (!Number.isInteger(config.renormEvery) || config.renormEvery < 1)) {
    errors.push('renormEvery must be an integer >= 1');
  }
  if (!Number.isInteger(config.seed)) {
    errors.push('seed must be an integer');
  }
  if (!isFinitePositive(config.duration)) {
    errors.push('duration must be a finite positive number');
  }
  if (!isFinitePositive(config.dt)) {
    errors.push('dt must be a finite positive number');
  }
  if (config.G !== undefined && !isFinitePositive(config.G)) {
    errors.push('G must be a finite positive number');
  }
  if (config.softeningSq !== undefined && !isFiniteNonNeg(config.softeningSq)) {
    errors.push('softeningSq must be a finite number >= 0');
  }
  if (config.rtol !== undefined && !isFiniteNonNeg(config.rtol)) {
    errors.push('rtol must be a finite number >= 0');
  }
  for (const posField of [
    'atolPosition',
    'atolVelocity',
    'dtMin',
    'dtMax',
    'closeEncounterFactor',
    'escapeFactor',
    'energyFailThreshold',
  ]) {
    if (config[posField] !== undefined && !isFinitePositive(config[posField])) {
      errors.push(`${posField} must be a finite positive number`);
    }
  }
  if (config.collisionFactor !== undefined && !isFiniteNonNeg(config.collisionFactor)) {
    errors.push('collisionFactor must be a finite number >= 0');
  }
  if (isFinitePositive(config.dtMin) && isFinitePositive(config.dtMax) && config.dtMin > config.dtMax) {
    errors.push(`dtMin (${config.dtMin}) cannot exceed dtMax (${config.dtMax})`);
  }
  if (config.perturbationMagnitude !== undefined) {
    if (
      typeof config.perturbationMagnitude !== 'number' ||
      !Number.isFinite(config.perturbationMagnitude) ||
      config.perturbationMagnitude < CHAOS_LIMITS.MIN_PERTURBATION ||
      config.perturbationMagnitude > CHAOS_LIMITS.MAX_PERTURBATION
    ) {
      errors.push(
        `perturbationMagnitude must be in [${CHAOS_LIMITS.MIN_PERTURBATION}, ${CHAOS_LIMITS.MAX_PERTURBATION}]`
      );
    }
  }
  if (config.masses !== undefined) {
    if (!Array.isArray(config.masses) || config.masses.length !== 3 || !config.masses.every(isFinitePositive)) {
      errors.push('masses must be an array of 3 positive finite numbers');
    }
  }
  if (config.initialState !== undefined) {
    const s = config.initialState;
    if (!s || !Array.isArray(s.pos) || s.pos.length !== 3 || !s.pos.every(isVec3)) {
      errors.push('initialState.pos must be 3 finite [x,y,z] vectors');
    }
    if (!s || !Array.isArray(s.vel) || s.vel.length !== 3 || !s.vel.every(isVec3)) {
      errors.push('initialState.vel must be 3 finite [x,y,z] vectors');
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Validate a parameter-space chaos map configuration.
 */
export function validateChaosMapConfig(config) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { ok: false, errors: ['map config must be a plain object'] };
  }
  if (!Number.isInteger(config.seed)) {
    errors.push('seed must be an integer');
  }
  for (const axisKey of ['xAxis', 'yAxis']) {
    const ax = config[axisKey];
    if (!ax || typeof ax !== 'object') {
      errors.push(`${axisKey} is required`);
      continue;
    }
    if (!ALLOWED_MAP_AXES.includes(ax.param)) {
      errors.push(`${axisKey}.param must be one of [${ALLOWED_MAP_AXES.join(', ')}]`);
    }
    if (typeof ax.min !== 'number' || !Number.isFinite(ax.min) || typeof ax.max !== 'number' || !Number.isFinite(ax.max)) {
      errors.push(`${axisKey}.min and max must be finite numbers`);
    } else if (ax.max < ax.min) {
      errors.push(`${axisKey}.max (${ax.max}) cannot be less than min (${ax.min})`);
    } else {
      if ((ax.param === 'massRatio' || ax.param === 'separationScale') && ax.min <= 0) {
        errors.push(`${axisKey}.min (${ax.min}) must be > 0 for param "${ax.param}"`);
      }
      if (
        ax.param === 'perturbationMagnitude' &&
        (ax.min < CHAOS_LIMITS.MIN_PERTURBATION || ax.max > CHAOS_LIMITS.MAX_PERTURBATION)
      ) {
        errors.push(
          `${axisKey} range [${ax.min}, ${ax.max}] for param "${ax.param}" must lie within [${CHAOS_LIMITS.MIN_PERTURBATION}, ${CHAOS_LIMITS.MAX_PERTURBATION}]`
        );
      }
    }
    if (!Number.isInteger(ax.steps) || ax.steps < 1 || ax.steps > CHAOS_LIMITS.MAX_GRID_AXIS) {
      errors.push(`${axisKey}.steps must be an integer in [1, ${CHAOS_LIMITS.MAX_GRID_AXIS}]`);
    }
  }
  if (config.xAxis?.param && config.yAxis?.param && config.xAxis.param === config.yAxis.param) {
    errors.push('xAxis.param and yAxis.param must be distinct');
  }
  const totalCells = (config.xAxis?.steps || 0) * (config.yAxis?.steps || 0);
  if (totalCells > CHAOS_LIMITS.MAX_GRID_CELLS) {
    errors.push(`grid cell count ${totalCells} exceeds budget ${CHAOS_LIMITS.MAX_GRID_CELLS}`);
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Neutralize spreadsheet formula injection in CSV cells (mirrors exportService.js).
 */
export function sanitizeChaosCsvCell(value) {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) && typeof value !== 'number' ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}
