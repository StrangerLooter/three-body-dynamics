/**
 * Unified System Diagnostics Engine (Master Prompt XXIII — Release A).
 * Consolidates kinetic/potential/total energy, guarded relative energy drift,
 * linear & angular momentum, center-of-mass position & velocity, COM-relative KE,
 * pairwise separations, close-approach warning classification, softening metadata,
 * and solver counters into one canonical pure snapshot for UI, exports, and labs.
 *
 * Reuses src/physics/conservation.js directly — zero duplicated force/potential math.
 */

import { SOFTENING_SQ, vAdd, vSub, vScale, vDot, vLen } from './vectorMath.js';
import {
  computeEnergy,
  computeMomentum,
  computeAngularMomentum,
  computeCOM,
  computePairDistances,
  computeRelativeEnergyError,
} from './conservation.js';

export const DEFAULT_CLOSE_APPROACH_FACTOR = 0.15;
export const DEFAULT_SINGULARITY_WARN_FACTOR = 0.02;

function isFiniteVec3(v) {
  return Array.isArray(v) && v.length === 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);
}

function isStateFinite(state, n) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) return false;
  if (state.pos.length !== n || state.vel.length !== n) return false;
  for (let i = 0; i < n; i++) {
    if (!isFiniteVec3(state.pos[i]) || !isFiniteVec3(state.vel[i])) return false;
  }
  return true;
}

/**
 * Center-of-mass velocity: V_CM = (sum m_i * v_i) / M_total.
 */
export function computeCOMVelocity(state, masses) {
  let p = [0, 0, 0];
  let M = 0;
  for (let i = 0; i < masses.length; i++) {
    p = vAdd(p, vScale(state.vel[i], masses[i]));
    M += masses[i];
  }
  return M > 0 ? vScale(p, 1 / M) : [0, 0, 0];
}

/**
 * Classify pairwise separation as a WARNING threshold — NOT a physical collision model.
 */
export function classifyCloseApproach(
  minSep,
  {
    closeApproachThreshold = DEFAULT_CLOSE_APPROACH_FACTOR,
    criticalThreshold = DEFAULT_SINGULARITY_WARN_FACTOR,
    softeningSq = SOFTENING_SQ,
  } = {}
) {
  if (!Number.isFinite(minSep)) {
    return {
      level: 'invalid',
      message: 'Non-finite pairwise separation detected.',
      isCollisionModel: false,
    };
  }
  const softLen = Math.sqrt(Math.max(0, softeningSq));
  if (minSep <= criticalThreshold) {
    return {
      level: 'critical_close_approach',
      message: `Critical close approach (d_min=${minSep.toExponential(3)} <= ${criticalThreshold}). Warning only; no physical merger/collision solver is active.`,
      belowSofteningLength: softLen > 0 && minSep < softLen,
      isCollisionModel: false,
    };
  }
  if (minSep <= closeApproachThreshold) {
    return {
      level: 'close_approach_warning',
      message: `Close approach warning (d_min=${minSep.toExponential(3)} <= ${closeApproachThreshold}). Consider adaptive DOPRI45 if fixed-step drift rises.`,
      belowSofteningLength: softLen > 0 && minSep < softLen,
      isCollisionModel: false,
    };
  }
  return {
    level: 'nominal',
    message: 'Pairwise separations within nominal regime.',
    belowSofteningLength: softLen > 0 && minSep < softLen,
    isCollisionModel: false,
  };
}

/**
 * Compute one canonical, export-ready diagnostics snapshot.
 * Never mutates inputs; returns { valid: false, reason } cleanly on non-finite state corruption.
 */
export function computeSystemDiagnostics(
  state,
  masses,
  {
    G = 1,
    softeningSq = SOFTENING_SQ,
    units = 'normalized',
    frame = 'barycentric',
    initialEnergy = null,
    energyScale = 1e-6,
    initialMomentum = null,
    initialAngularMomentum = null,
    closeApproachThreshold = DEFAULT_CLOSE_APPROACH_FACTOR,
    criticalThreshold = DEFAULT_SINGULARITY_WARN_FACTOR,
    counters = {},
  } = {}
) {
  if (!Array.isArray(masses) || masses.length === 0 || !masses.every((m) => Number.isFinite(m) && m > 0)) {
    return { valid: false, reason: 'Invalid masses array (must contain finite positive numbers).' };
  }
  if (!Number.isFinite(G) || G <= 0) {
    return { valid: false, reason: 'Invalid gravitational constant G.' };
  }
  if (!Number.isFinite(softeningSq) || softeningSq < 0) {
    return { valid: false, reason: 'Invalid softeningSq (must be finite and >= 0).' };
  }
  if (!isStateFinite(state, masses.length)) {
    return { valid: false, reason: 'Non-finite or malformed position/velocity state.' };
  }

  let energy;
  try {
    energy = computeEnergy(state, masses, G, softeningSq);
  } catch (err) {
    return { valid: false, reason: err?.message || 'Energy evaluation singularity.' };
  }

  const momentum = computeMomentum(state, masses);
  const angularMomentum = computeAngularMomentum(state, masses);
  const comPos = computeCOM(state, masses);
  const comVel = computeCOMVelocity(state, masses);

  // COM-relative kinetic energy (internal motion only)
  let comRelativeKE = 0;
  for (let i = 0; i < masses.length; i++) {
    const vRel = vSub(state.vel[i], comVel);
    comRelativeKE += 0.5 * masses[i] * vDot(vRel, vRel);
  }

  const pairDistances = computePairDistances(state);
  const e0 = Number.isFinite(initialEnergy) ? initialEnergy : energy.total;
  const relEnergyError = computeRelativeEnergyError(energy.total, e0, energyScale);
  const absEnergyError = Math.abs(energy.total - e0);
  const momentumDrift = Array.isArray(initialMomentum)
    ? vLen(vSub(momentum, initialMomentum))
    : 0;
  const angularMomentumDrift = Array.isArray(initialAngularMomentum)
    ? vLen(vSub(angularMomentum, initialAngularMomentum))
    : 0;

  const closeApproach = classifyCloseApproach(pairDistances.min, {
    closeApproachThreshold,
    criticalThreshold,
    softeningSq,
  });

  return {
    valid: true,
    units,
    frame,
    softeningConvention: 'plummer_epsilon_squared',
    softeningSq,
    softeningLength: Math.sqrt(softeningSq),
    energy: {
      kinetic: energy.KE,
      potential: energy.PE,
      total: energy.total,
      comRelativeKinetic: comRelativeKE,
      absError: absEnergyError,
      relError: relEnergyError,
      energyScaleUsed: energyScale,
      note: 'Good energy conservation alone does not prove trajectory accuracy.',
    },
    momentum: {
      vector: momentum,
      norm: vLen(momentum),
      drift: momentumDrift,
    },
    angularMomentum: {
      vector: angularMomentum,
      norm: vLen(angularMomentum),
      drift: angularMomentumDrift,
    },
    centerOfMass: {
      position: comPos,
      velocity: comVel,
      speed: vLen(comVel),
    },
    separations: pairDistances,
    closeApproach,
    counters: {
      steps: counters.steps ?? null,
      acceptedSteps: counters.acceptedSteps ?? null,
      rejectedSteps: counters.rejectedSteps ?? null,
      forceEvaluations: counters.forceEvaluations ?? null,
      elapsedMs: counters.elapsedMs ?? null,
    },
  };
}
