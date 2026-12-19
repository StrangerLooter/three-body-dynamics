/**
 * Interpretable Dynamical-Difficulty & Close-Encounter Estimator
 *
 * Pure ES module (zero `three`, `katex`, or ML runtime imports).
 * Computes dimensionless physical indicators from classical Newtonian 3-body state
 * to estimate local numerical integration difficulty without claiming black-box ML certainty.
 *
 * Softening convention: `softeningSq` stores ε² (Plummer softening squared), matching `src/physics/`.
 */

import {
  SOFTENING_SQ,
  computeAccelerations,
  computeCharacteristicScales,
  computePairDistances,
} from '../../physics/index.js';

export const ADAPTIVE_ASSIST_SCHEMA_VERSION = '1.0.0';
export const SOFTENING_CONVENTION = 'plummer_epsilon_squared';
export const ESTIMATOR_METHOD_LABEL = 'ml-assisted-heuristic';

function isFiniteVec3(v) {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    typeof v[0] === 'number' && Number.isFinite(v[0]) &&
    typeof v[1] === 'number' && Number.isFinite(v[1]) &&
    typeof v[2] === 'number' && Number.isFinite(v[2])
  );
}

function validatePhysicsInputs(state, masses, G, softeningSq) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) {
    return { ok: false, reason: 'Invalid state: expected { pos, vel } arrays.' };
  }
  const n = state.pos.length;
  if (n < 2 || state.vel.length !== n) {
    return { ok: false, reason: 'Invalid state: pos and vel must have matching length >= 2.' };
  }
  if (!Array.isArray(masses) || masses.length !== n) {
    return { ok: false, reason: 'Invalid masses: must match body count.' };
  }
  for (let i = 0; i < n; i++) {
    if (!isFiniteVec3(state.pos[i]) || !isFiniteVec3(state.vel[i])) {
      return { ok: false, reason: `Non-finite position or velocity at body ${i}.` };
    }
    if (typeof masses[i] !== 'number' || !Number.isFinite(masses[i]) || masses[i] <= 0) {
      return { ok: false, reason: `Mass must be positive finite number at body ${i}.` };
    }
  }
  if (typeof G !== 'number' || !Number.isFinite(G) || G <= 0) {
    return { ok: false, reason: 'Gravitational constant G must be a positive finite number.' };
  }
  if (typeof softeningSq !== 'number' || !Number.isFinite(softeningSq) || softeningSq < 0) {
    return { ok: false, reason: 'softeningSq (ε²) must be a non-negative finite number.' };
  }
  return { ok: true, n };
}

function sigmoid(x) {
  if (x >= 40) return 1;
  if (x <= -40) return 0;
  return 1 / (1 + Math.exp(-x));
}

function resolveScales(state, masses, G, unitKey, explicitScales) {
  if (
    explicitScales &&
    Number.isFinite(explicitScales.LStar) && explicitScales.LStar > 0 &&
    Number.isFinite(explicitScales.TStar) && explicitScales.TStar > 0
  ) {
    return {
      unitKey,
      LStar: explicitScales.LStar,
      TStar: explicitScales.TStar,
      VStar: explicitScales.VStar > 0 ? explicitScales.VStar : explicitScales.LStar / explicitScales.TStar,
      MStar: explicitScales.MStar > 0 ? explicitScales.MStar : masses.reduce((a, b) => a + b, 0),
    };
  }
  let LStar = 1.0;
  try {
    if (state.pos.length === 3) {
      const pd = computePairDistances(state);
      const vals = [pd.pairs.d01, pd.pairs.d02, pd.pairs.d12].filter((d) => Number.isFinite(d) && d > 0);
      if (vals.length > 0) {
        LStar = vals.reduce((a, b) => a + b, 0) / vals.length;
      }
    } else {
      let sum = 0;
      let count = 0;
      for (let i = 0; i < state.pos.length; i++) {
        for (let j = i + 1; j < state.pos.length; j++) {
          const dx = state.pos[j][0] - state.pos[i][0];
          const dy = state.pos[j][1] - state.pos[i][1];
          const dz = state.pos[j][2] - state.pos[i][2];
          const d = Math.hypot(dx, dy, dz);
          if (Number.isFinite(d) && d > 0) {
            sum += d;
            count++;
          }
        }
      }
      if (count > 0) LStar = sum / count;
    }
  } catch {
    LStar = 1.0;
  }
  const computed = computeCharacteristicScales({
    masses,
    LStar: LStar > 0 && Number.isFinite(LStar) ? LStar : 1.0,
    G,
    unitKey,
  });
  return {
    unitKey: computed.unitKey,
    LStar: computed.LStar,
    TStar: computed.TStar,
    VStar: computed.VStar,
    MStar: computed.MStar,
  };
}

/**
 * Extract interpretable dimensionless dynamical-difficulty features.
 * Throws only when `throwOnInvalid: true`; otherwise returns `{ ok: false, reason }`.
 */
export function extractDynamicalFeatures(
  state,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  { unitKey = 'normalized', scales = null } = {}
) {
  const check = validatePhysicsInputs(state, masses, G, softeningSq);
  if (!check.ok) {
    return { ok: false, reason: check.reason, features: null };
  }
  const { n } = check;
  const sc = resolveScales(state, masses, G, unitKey, scales);
  const AStar = sc.LStar / (sc.TStar * sc.TStar);
  const softeningLength = Math.sqrt(softeningSq);

  let minPairDist = Infinity;
  let maxPairDist = 0;
  let maxRelSpeed = 0;
  let minFreeFallTime = Infinity;
  let minApproachTime = Infinity;
  let closestPair = [0, 1];

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const rx = state.pos[j][0] - state.pos[i][0];
      const ry = state.pos[j][1] - state.pos[i][1];
      const rz = state.pos[j][2] - state.pos[i][2];
      const vx = state.vel[j][0] - state.vel[i][0];
      const vy = state.vel[j][1] - state.vel[i][1];
      const vz = state.vel[j][2] - state.vel[i][2];

      const distSq = rx * rx + ry * ry + rz * rz;
      const dist = Math.sqrt(distSq);
      const effDistSq = distSq + softeningSq;
      if (effDistSq <= 0) {
        return {
          ok: false,
          reason: `Singularity detected: overlapping bodies ${i} and ${j} with softeningSq=0.`,
          features: null,
        };
      }
      const relSpeed = Math.hypot(vx, vy, vz);
      const pairMass = masses[i] + masses[j];
      const tFreeFall = Math.sqrt(Math.pow(effDistSq, 1.5) / (G * pairMass));

      const rDotV = rx * vx + ry * vy + rz * vz;
      if (rDotV < 0 && dist > 0) {
        const closingSpeed = -rDotV / dist;
        if (closingSpeed > 1e-15) {
          const tApp = dist / closingSpeed;
          if (tApp < minApproachTime) minApproachTime = tApp;
        }
      }

      if (dist < minPairDist) {
        minPairDist = dist;
        closestPair = [i, j];
      }
      if (dist > maxPairDist) maxPairDist = dist;
      if (relSpeed > maxRelSpeed) maxRelSpeed = relSpeed;
      if (tFreeFall < minFreeFallTime) minFreeFallTime = tFreeFall;
    }
  }

  let accs;
  try {
    accs = computeAccelerations(state.pos, masses, G, softeningSq);
  } catch (err) {
    return { ok: false, reason: err.message, features: null };
  }

  let maxAcc = 0;
  for (let i = 0; i < n; i++) {
    const a = accs[i];
    if (!isFiniteVec3(a)) {
      return { ok: false, reason: `Non-finite acceleration at body ${i}.`, features: null };
    }
    const mag = Math.hypot(a[0], a[1], a[2]);
    if (mag > maxAcc) maxAcc = mag;
  }

  const minSeparationDimless = minPairDist / sc.LStar;
  const relSpeedDimless = maxRelSpeed / sc.VStar;
  const freeFallRatio = minFreeFallTime / sc.TStar;
  const approachRatio = Number.isFinite(minApproachTime) ? minApproachTime / sc.TStar : null;
  const accelerationRatio = AStar > 0 ? maxAcc / AStar : 0;
  const softeningProximity =
    softeningLength > 0
      ? softeningLength / Math.max(minPairDist, softeningLength * 1e-6)
      : 0;

  const features = {
    softeningConvention: SOFTENING_CONVENTION,
    softeningSq,
    softeningLength,
    closestPair,
    minPairDistance: minPairDist,
    maxPairDistance: maxPairDist,
    minSeparationDimless,
    maxRelativeSpeed: maxRelSpeed,
    relSpeedDimless,
    freeFallTimescale: minFreeFallTime,
    freeFallRatio,
    approachTimescale: Number.isFinite(minApproachTime) ? minApproachTime : null,
    approachRatio,
    maxAcceleration: maxAcc,
    accelerationRatio,
    softeningProximity,
    characteristicScales: sc,
  };

  for (const [k, v] of Object.entries(features)) {
    if (typeof v === 'number' && !Number.isFinite(v)) {
      return { ok: false, reason: `Non-finite feature "${k}".`, features: null };
    }
  }

  return { ok: true, features };
}

/**
 * Default interpretable logistic weights over log-scaled dimensionless difficulty indicators.
 * Intentionally explicit and auditable (no opaque weights).
 */
export const DEFAULT_DIFFICULTY_WEIGHTS = Object.freeze({
  bias: -1.65,
  invSeparation: 0.95,      // ln(1 / max(minSepDimless, 1e-4))
  relSpeed: 0.45,           // ln(1 + relSpeedDimless)
  invFreeFall: 1.05,        // ln(1 / max(freeFallRatio, 1e-4))
  acceleration: 0.55,       // ln(1 + accelerationRatio)
  softeningProximity: 1.2,  // min(softeningProximity, 5)
  approachingBoost: 0.4,    // ln(1 + 1 / max(approachRatio, 1e-3)) when approaching
});

/**
 * Estimate local numerical difficulty & close-encounter risk in [0, 1].
 * Never mutates input state and never throws on invalid/NaN/singularity inputs.
 */
export function estimateDynamicalDifficulty(
  state,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  options = {}
) {
  const disclaimer =
    'Interpretable heuristic difficulty estimator (ml-assisted-heuristic). Does NOT replace authoritative DOPRI45/stepDoubling error control.';

  const extracted = extractDynamicalFeatures(state, masses, G, softeningSq, options);
  if (!extracted.ok) {
    return {
      ok: false,
      schemaVersion: ADAPTIVE_ASSIST_SCHEMA_VERSION,
      methodLabel: ESTIMATOR_METHOD_LABEL,
      modelType: 'interpretable-logistic-feature-scorer',
      score: 1,
      regime: 'extreme',
      closeEncounterRisk: true,
      recommendedScaleFactor: 0.1,
      features: null,
      reason: extracted.reason,
      disclaimer,
    };
  }

  const f = extracted.features;
  const w = options.weights || DEFAULT_DIFFICULTY_WEIGHTS;

  const sepTerm = Math.log(1 / Math.max(f.minSeparationDimless, 1e-4));
  const speedTerm = Math.log(1 + Math.max(f.relSpeedDimless, 0));
  const ffTerm = Math.log(1 / Math.max(f.freeFallRatio, 1e-4));
  const accTerm = Math.log(1 + Math.max(f.accelerationRatio, 0));
  const softTerm = Math.min(Math.max(f.softeningProximity, 0), 5);
  const appTerm =
    f.approachRatio !== null ? Math.log(1 + 1 / Math.max(f.approachRatio, 1e-3)) : 0;

  const logit =
    w.bias +
    w.invSeparation * Math.max(0, sepTerm) +
    w.relSpeed * speedTerm +
    w.invFreeFall * Math.max(0, ffTerm) +
    w.acceleration * accTerm +
    w.softeningProximity * softTerm +
    w.approachingBoost * appTerm;

  const score = Number.isFinite(logit) ? sigmoid(logit) : 1;

  let regime = 'smooth';
  if (score >= 0.85 || f.minSeparationDimless < 0.08 || f.softeningProximity >= 0.5) {
    regime = 'extreme';
  } else if (score >= 0.6 || f.minSeparationDimless < 0.25) {
    regime = 'close_encounter';
  } else if (score >= 0.35) {
    regime = 'moderate';
  }

  // Conservative multiplicative timestep suggestion around a nominal baseDt
  let recommendedScaleFactor = 1.0;
  if (regime === 'extreme') {
    recommendedScaleFactor = Math.max(0.05, Math.min(0.25, f.freeFallRatio * 0.5));
  } else if (regime === 'close_encounter') {
    recommendedScaleFactor = Math.max(0.15, Math.min(0.55, f.freeFallRatio * 0.65));
  } else if (regime === 'moderate') {
    recommendedScaleFactor = 0.75;
  } else {
    recommendedScaleFactor = 1.0;
  }

  return {
    ok: true,
    schemaVersion: ADAPTIVE_ASSIST_SCHEMA_VERSION,
    methodLabel: ESTIMATOR_METHOD_LABEL,
    modelType: 'interpretable-logistic-feature-scorer',
    score,
    regime,
    closeEncounterRisk: regime === 'close_encounter' || regime === 'extreme',
    recommendedScaleFactor,
    features: f,
    disclaimer,
  };
}

