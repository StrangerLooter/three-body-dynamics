/**
 * Deterministic Perturbation & Finite-Time Divergence / Lyapunov Runner
 *
 * Strictly calls existing `src/physics/*` without modifying the core physics engine.
 * Always computes characteristic scales `{ LStar, TStar }` via `computeCharacteristicScales`
 * and passes them explicitly into every phase-space norm, renormalization, and adaptive step.
 *
 * Scientific honesty distinctions:
 * - `twin_perturbation` reports `finite-time-divergence` (unrenormalized growth rate).
 * - `benettin_renormalized` reports `finite-time-lyapunov-estimate` (finite-window Benettin).
 * - `variational_tangent` reports `finite-time-variational-lyapunov` (linearized tangent map).
 * None of these is a mathematically proven infinite-time maximum Lyapunov exponent (MLE).
 */

import {
  PRESETS,
  SOFTENING_SQ,
  createSeededRNG,
  computeCharacteristicScales,
  integrateStep,
  stepDOPRI45,
  computeNextAdaptiveDt,
  computeEnergy,
  computeAngularMomentum,
  computeMomentum,
  computePairDistances,
  computeRelativeEnergyError,
  computePhaseSpaceSeparation,
  computeSeparation,
  renormalizeTwinState,
  estimateLyapunov,
  computeSegmentFTLE,
  stepVariationalRK4,
  stateAdd,
  PhysicsSingularityError,
} from '../../../physics/index.js';
import {
  CHAOS_SCHEMA_VERSION,
  SOFTENING_CONVENTION,
  CHAOS_LIMITS,
  validateChaosExperimentConfig,
} from '../schemas/chaosSchema.js';

function cloneState(state) {
  return {
    pos: state.pos.map((p) => [p[0], p[1], p[2]]),
    vel: state.vel.map((v) => [v[0], v[1], v[2]]),
  };
}

function isStateFinite(state) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) return false;
  for (let i = 0; i < state.pos.length; i++) {
    const p = state.pos[i];
    const v = state.vel[i];
    if (!p || !v || p.length !== 3 || v.length !== 3) return false;
    for (let k = 0; k < 3; k++) {
      if (!Number.isFinite(p[k]) || !Number.isFinite(v[k])) return false;
    }
  }
  return true;
}

function vecNorm(v) {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

function vecSubNorm(a, b) {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Compute characteristic length scale `L*` directly from the initial configuration's
 * pairwise separations so nondimensionalization adapts to both normalized (G=1)
 * and astronomical (AU/yr) systems without hardcoding `L* = 1`.
 */
export function deriveCharacteristicScales(state, masses, G = 1, unitKey = 'normalized') {
  let LStar = 1.0;
  try {
    const pd = computePairDistances(state);
    const vals = [pd.pairs.d01, pd.pairs.d02, pd.pairs.d12].filter(
      (d) => Number.isFinite(d) && d > 0
    );
    if (vals.length > 0) {
      LStar = vals.reduce((acc, x) => acc + x, 0) / vals.length;
    }
  } catch {
    LStar = 1.0;
  }
  return computeCharacteristicScales({
    masses,
    LStar: LStar > 0 && Number.isFinite(LStar) ? LStar : 1.0,
    G,
    unitKey,
  });
}

/**
 * Resolve a deterministic unit-norm perturbation direction in 6N dimensionless
 * phase space using `createSeededRNG(seed)` and scale it to `magnitude`.
 */
export function generateSeededPerturbation(state, magnitude, seed, scales) {
  if (!scales || !(scales.LStar > 0) || !(scales.TStar > 0)) {
    throw new Error('Explicit positive { LStar, TStar } scales are required');
  }
  const rng = createSeededRNG(seed);
  const n = state.pos.length;
  const rawPos = [];
  const rawVel = [];
  let normSq = 0;

  // Box-Muller normal draws for isotropic 6N perturbation direction
  const randNormal = () => {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  };

  for (let i = 0; i < n; i++) {
    const dp = [randNormal(), randNormal(), randNormal()];
    const dv = [randNormal(), randNormal(), randNormal()];
    rawPos.push(dp);
    rawVel.push(dv);
    normSq += dp[0] ** 2 + dp[1] ** 2 + dp[2] ** 2 + dv[0] ** 2 + dv[1] ** 2 + dv[2] ** 2;
  }

  const norm = Math.sqrt(normSq);
  if (!(norm > 0)) {
    rawPos[0][0] = 1;
    rawVel[0][0] = 0;
  }
  const invNorm = norm > 0 ? 1 / norm : 1;
  const VStar = scales.LStar / scales.TStar;

  // Convert unit dimensionless direction into physical coordinates scaled by `magnitude`
  const deltaPos = rawPos.map((dp) => [
    dp[0] * invNorm * magnitude * scales.LStar,
    dp[1] * invNorm * magnitude * scales.LStar,
    dp[2] * invNorm * magnitude * scales.LStar,
  ]);
  const deltaVel = rawVel.map((dv) => [
    dv[0] * invNorm * magnitude * VStar,
    dv[1] * invNorm * magnitude * VStar,
    dv[2] * invNorm * magnitude * VStar,
  ]);

  const perturbedState = {
    pos: state.pos.map((p, i) => [p[0] + deltaPos[i][0], p[1] + deltaPos[i][1], p[2] + deltaPos[i][2]]),
    vel: state.vel.map((v, i) => [v[0] + deltaVel[i][0], v[1] + deltaVel[i][1], v[2] + deltaVel[i][2]]),
  };

  const initialPhaseSep = computePhaseSpaceSeparation(state, perturbedState, {
    LStar: scales.LStar,
    TStar: scales.TStar,
  });

  return {
    delta: { pos: deltaPos, vel: deltaVel },
    perturbedState,
    initialPhaseSep,
  };
}

function advanceOneStep(state, masses, G, dt, integrator, softeningSq, scales, adaptiveOpts) {
  if (integrator === 'dopri45') {
    const dtMin = adaptiveOpts.dtMin;
    const dtMax = adaptiveOpts.dtMax;
    let h = Math.min(dt, dtMax);
    let remaining = dt;
    let cur = state;
    let iters = 0;
    let dtMinClampedSteps = 0;

    while (remaining > 1e-15) {
      if (++iters > CHAOS_LIMITS.MAX_ADAPTIVE_ITERATIONS) {
        return { ok: false, terminationReason: 'adaptive_failure', error: 'Exceeded adaptive iteration cap', dtMinClampedSteps };
      }
      const stepH = Math.min(h, remaining);
      let res;
      try {
        res = stepDOPRI45(cur, masses, G, stepH, {
          softeningSq,
          rtol: adaptiveOpts.rtol,
          atolPosition: adaptiveOpts.atolPosition,
          atolVelocity: adaptiveOpts.atolVelocity,
          LStar: scales.LStar,
          TStar: scales.TStar,
        });
      } catch (err) {
        if (err instanceof PhysicsSingularityError) {
          return { ok: false, terminationReason: 'singularity', error: err.message, dtMinClampedSteps };
        }
        return { ok: false, terminationReason: 'numerical_failure', error: err.message, dtMinClampedSteps };
      }
      if (!Number.isFinite(res.err) || !isStateFinite(res.result)) {
        return { ok: false, terminationReason: 'non_finite', error: 'DOPRI45 produced non-finite state or error', dtMinClampedSteps };
      }
      if (res.err <= 1.0 || stepH <= dtMin * 1.0001) {
        if (res.err > 1.0) dtMinClampedSteps++;
        cur = res.result;
        remaining -= stepH;
        h = computeNextAdaptiveDt(stepH, res.err, dtMin, dtMax);
      } else {
        h = computeNextAdaptiveDt(stepH, res.err, dtMin, dtMax);
      }
    }
    return { ok: true, state: cur, dtMinClampedSteps };
  }

  try {
    const next = integrateStep(state, masses, G, dt, integrator, softeningSq);
    if (!isStateFinite(next)) {
      return { ok: false, terminationReason: 'non_finite', error: `${integrator} produced non-finite state`, dtMinClampedSteps: 0 };
    }
    return { ok: true, state: next, dtMinClampedSteps: 0 };
  } catch (err) {
    if (err instanceof PhysicsSingularityError) {
      return { ok: false, terminationReason: 'singularity', error: err.message, dtMinClampedSteps: 0 };
    }
    return { ok: false, terminationReason: 'numerical_failure', error: err.message, dtMinClampedSteps: 0 };
  }
}

function classifyReferenceOutcome({
  terminationReason,
  closeEncounterObserved,
  escapeObserved,
  maxRelEnergyError,
  energyFailThreshold,
  elapsed,
  minDuration,
}) {
  if (terminationReason === 'singularity' || terminationReason === 'collision') {
    return 'collision_or_singularity';
  }
  if (
    terminationReason === 'non_finite' ||
    terminationReason === 'numerical_failure' ||
    terminationReason === 'adaptive_failure' ||
    maxRelEnergyError > energyFailThreshold
  ) {
    return 'numerical_failure';
  }
  if (terminationReason === 'cancelled' || terminationReason === 'unknown' || elapsed < minDuration * 0.5) {
    return 'unknown';
  }
  if (escapeObserved) return 'escape_observed';
  if (closeEncounterObserved) return 'close_encounter';
  return 'bound_like';
}

/**
 * Resolve base preset or custom initial configuration into explicit state, masses, G, unitKey, softeningSq.
 */
export function resolveChaosBaseConfig(config) {
  const presetKey = config.presetKey || 'figureEight';
  const preset = presetKey !== 'custom' && PRESETS[presetKey] ? PRESETS[presetKey]() : null;
  const masses = config.masses ? [...config.masses] : preset ? [...preset.masses] : [1, 1, 1];
  const G = config.G ?? preset?.G ?? 1;
  const unitKey = config.unitKey ?? preset?.unitSystem ?? 'normalized';
  const softeningSq = config.softeningSq ?? preset?.softeningSq ?? SOFTENING_SQ;
  const initialState = config.initialState
    ? cloneState(config.initialState)
    : preset
      ? cloneState(preset.state)
      : (() => {
        throw new Error(`Unknown presetKey "${presetKey}" and no initialState provided`);
      })();
  return { presetKey, masses, G, unitKey, softeningSq, initialState };
}

/**
 * Run a deterministic chaos perturbation / finite-time Lyapunov experiment.
 */
export function runPerturbationExperiment(rawConfig = {}, { signal = null } = {}) {
  const base = resolveChaosBaseConfig(rawConfig);
  const config = {
    experimentId: rawConfig.experimentId || `chaos_${base.presetKey}_s${rawConfig.seed ?? 1337}`,
    method: rawConfig.method || 'benettin_renormalized',
    presetKey: base.presetKey,
    unitKey: base.unitKey,
    masses: base.masses,
    G: base.G,
    softeningSq: base.softeningSq,
    softeningConvention: SOFTENING_CONVENTION,
    initialState: base.initialState,
    integrator: rawConfig.integrator || 'dopri45',
    dt: rawConfig.dt ?? (base.unitKey === 'astronomical' ? 0.005 : 0.01),
    duration: rawConfig.duration ?? (base.unitKey === 'astronomical' ? 1.0 : 2.0),
    seed: rawConfig.seed ?? 1337,
    perturbationMagnitude: rawConfig.perturbationMagnitude ?? 1e-6,
    renormEvery: rawConfig.renormEvery ?? 20,
    closeEncounterFactor: rawConfig.closeEncounterFactor ?? 0.25,
    escapeFactor: rawConfig.escapeFactor ?? 8.0,
    collisionFactor: rawConfig.collisionFactor ?? 1e-3,
    energyFailThreshold: rawConfig.energyFailThreshold ?? 1e-1,
    rtol: rawConfig.rtol ?? 1e-7,
    atolPosition: rawConfig.atolPosition ?? 1e-7,
    atolVelocity: rawConfig.atolVelocity ?? 1e-7,
    dtMin: rawConfig.dtMin ?? 1e-6,
    dtMax: rawConfig.dtMax ?? Math.max(rawConfig.dt ?? 0.02, 0.05),
    recordSeries: rawConfig.recordSeries !== false,
  };

  const check = validateChaosExperimentConfig(config);
  if (!check.ok) {
    throw new Error(`Invalid chaos experiment config: ${check.errors.join('; ')}`);
  }

  const totalSteps = Math.max(1, Math.min(CHAOS_LIMITS.MAX_STEPS, Math.round(config.duration / config.dt)));
  const scales = deriveCharacteristicScales(config.initialState, config.masses, config.G, config.unitKey);
  const scaleOptions = { LStar: scales.LStar, TStar: scales.TStar };
  const fullScales = {
    unitKey: config.unitKey,
    MStar: scales.MStar,
    LStar: scales.LStar,
    TStar: scales.TStar,
    VStar: scales.VStar,
    EStar: scales.EStar,
    G: scales.G,
  };
  const publicConfig = {
    presetKey: config.presetKey,
    unitKey: config.unitKey,
    masses: config.masses,
    G: config.G,
    softeningSq: config.softeningSq,
    softeningConvention: SOFTENING_CONVENTION,
    integrator: config.integrator,
    effectiveIntegrator: config.method === 'variational_tangent' ? 'variational_rk4' : config.integrator,
    dt: config.dt,
    duration: config.duration,
    seed: config.seed,
    perturbationMagnitude: config.perturbationMagnitude,
    renormEvery: config.renormEvery,
    closeEncounterFactor: config.closeEncounterFactor,
    escapeFactor: config.escapeFactor,
    collisionFactor: config.collisionFactor,
    energyFailThreshold: config.energyFailThreshold,
    rtol: config.rtol,
    atolPosition: config.atolPosition,
    atolVelocity: config.atolVelocity,
    dtMin: config.dtMin,
    dtMax: config.dtMax,
  };
  const disclaimer =
    'Finite-window numerical estimate; NOT a mathematically proven infinite-time maximum Lyapunov exponent or proof of chaos/stability.';

  // Safe initial diagnostics (handle singular initial conditions honestly!)
  let e0;
  let L0;
  let P0;
  let pd0;
  try {
    if (!isStateFinite(config.initialState)) {
      return {
        schemaVersion: CHAOS_SCHEMA_VERSION,
        experimentId: config.experimentId,
        methodLabel: 'reference-numerical',
        method: config.method,
        metricType: 'none',
        isMathematicalProof: false,
        disclaimer,
        characteristicScales: fullScales,
        config: publicConfig,
        terminationReason: 'non_finite',
        referenceOutcome: 'numerical_failure',
        error: 'Initial state contains non-finite values',
        metrics: null,
        series: [],
      };
    }
    e0 = computeEnergy(config.initialState, config.masses, config.G, config.softeningSq);
    L0 = computeAngularMomentum(config.initialState, config.masses);
    P0 = computeMomentum(config.initialState, config.masses);
    pd0 = computePairDistances(config.initialState);
  } catch (err) {
    const isSing = err instanceof PhysicsSingularityError;
    return {
      schemaVersion: CHAOS_SCHEMA_VERSION,
      experimentId: config.experimentId,
      methodLabel: 'reference-numerical',
      method: config.method,
      metricType: 'none',
      isMathematicalProof: false,
      disclaimer,
      characteristicScales: fullScales,
      config: publicConfig,
      terminationReason: isSing ? 'singularity' : 'numerical_failure',
      referenceOutcome: isSing ? 'collision_or_singularity' : 'numerical_failure',
      error: err.message,
      metrics: null,
      series: [],
    };
  }

  const energyScale = Math.max(1e-6, scales.EStar * 1e-9);
  const pert = generateSeededPerturbation(
    config.initialState,
    config.perturbationMagnitude,
    config.seed,
    scaleOptions
  );

  // Branch: linearized variational tangent equation (step-by-step via stepVariationalRK4
  // so mid-trajectory close encounters, collisions, drift, and AbortSignal are monitored)
  if (config.method === 'variational_tangent') {
    const zeroState = {
      pos: config.initialState.pos.map(() => [0, 0, 0]),
      vel: config.initialState.vel.map(() => [0, 0, 0]),
    };
    let s = cloneState(config.initialState);
    let ds = {
      pos: pert.delta.pos.map((p) => [p[0], p[1], p[2]]),
      vel: pert.delta.vel.map((v) => [v[0], v[1], v[2]]),
    };
    const norm0 = computePhaseSpaceSeparation(zeroState, ds, scaleOptions);
    if (!(norm0 > 0) || !Number.isFinite(norm0)) {
      return {
        schemaVersion: CHAOS_SCHEMA_VERSION,
        experimentId: config.experimentId,
        methodLabel: 'reference-numerical',
        method: config.method,
        metricType: 'finite-time-variational-lyapunov',
        isMathematicalProof: false,
        disclaimer,
        characteristicScales: fullScales,
        config: publicConfig,
        terminationReason: 'numerical_failure',
        referenceOutcome: 'numerical_failure',
        error: 'Initial tangent perturbation must have positive finite norm',
        metrics: null,
        series: [],
      };
    }
    ds = stateAdd(zeroState, ds, 1 / norm0);

    let elapsed = 0;
    let stepsCompleted = 0;
    let terminationReason = 'completed';
    let errorMsg = null;
    let logAccum = 0;
    let renormCount = 0;
    let maxAbsEnergyDrift = 0;
    let maxAbsRelEnergyError = 0;
    let maxMomentumDrift = 0;
    let maxAngularMomentumDrift = 0;
    let minPairDist = pd0.min;
    let maxPairDist = pd0.max;
    let closeEncounterObserved = pd0.min < config.closeEncounterFactor * scales.LStar;
    let escapeObserved = pd0.max > config.escapeFactor * scales.LStar;
    const series = [];

    for (let step = 1; step <= totalSteps; step++) {
      if (signal?.aborted) {
        terminationReason = 'cancelled';
        errorMsg = 'Experiment cancelled via AbortSignal';
        break;
      }
      let next;
      try {
        next = stepVariationalRK4(s, ds, config.masses, config.G, config.dt, config.softeningSq);
      } catch (err) {
        terminationReason = err instanceof PhysicsSingularityError ? 'singularity' : 'numerical_failure';
        errorMsg = err.message;
        break;
      }
      if (!isStateFinite(next.state) || !isStateFinite(next.deltaState)) {
        terminationReason = 'non_finite';
        errorMsg = 'Variational RK4 produced non-finite state or tangent vector';
        break;
      }
      s = next.state;
      ds = next.deltaState;
      elapsed = step * config.dt;
      stepsCompleted = step;

      let eNow;
      let lNow;
      let pNow;
      let pdNow;
      try {
        eNow = computeEnergy(s, config.masses, config.G, config.softeningSq);
        lNow = computeAngularMomentum(s, config.masses);
        pNow = computeMomentum(s, config.masses);
        pdNow = computePairDistances(s);
      } catch (err) {
        terminationReason = err instanceof PhysicsSingularityError ? 'singularity' : 'numerical_failure';
        errorMsg = err.message;
        break;
      }

      const absE = Math.abs(eNow.total - e0.total);
      const relE = computeRelativeEnergyError(eNow.total, e0.total, energyScale);
      const dP = vecSubNorm(pNow, P0);
      const dL = vecSubNorm(lNow, L0);
      if (absE > maxAbsEnergyDrift) maxAbsEnergyDrift = absE;
      if (relE > maxAbsRelEnergyError) maxAbsRelEnergyError = relE;
      if (dP > maxMomentumDrift) maxMomentumDrift = dP;
      if (dL > maxAngularMomentumDrift) maxAngularMomentumDrift = dL;
      if (pdNow.min < minPairDist) minPairDist = pdNow.min;
      if (pdNow.max > maxPairDist) maxPairDist = pdNow.max;

      if (pdNow.min < config.collisionFactor * scales.LStar) {
        closeEncounterObserved = true;
        terminationReason = 'collision';
        errorMsg = `Pair separation fell below collision threshold (${pdNow.min.toExponential(2)})`;
        break;
      }
      if (pdNow.min < config.closeEncounterFactor * scales.LStar) closeEncounterObserved = true;
      if (pdNow.max > config.escapeFactor * scales.LStar) escapeObserved = true;

      const norm = computePhaseSpaceSeparation(zeroState, ds, scaleOptions);
      if (!Number.isFinite(norm)) {
        terminationReason = 'non_finite';
        errorMsg = 'Non-finite tangent norm encountered';
        break;
      }
      if (step % config.renormEvery === 0 && norm > 0) {
        logAccum += Math.log(norm);
        ds = stateAdd(zeroState, ds, 1 / norm);
        renormCount++;
        if (config.recordSeries) {
          series.push({
            t: elapsed,
            tangentNorm: norm,
            runningLyapunov: elapsed > 0 ? logAccum / elapsed : 0,
            relEnergyError: relE,
            minPairDist: pdNow.min,
          });
        }
      } else if (config.recordSeries && (step % Math.max(1, Math.floor(totalSteps / 20)) === 0 || step === totalSteps)) {
        const tailLog = norm > 0 ? Math.log(norm) : 0;
        series.push({
          t: elapsed,
          tangentNorm: norm,
          runningLyapunov: elapsed > 0 ? (logAccum + tailLog) / elapsed : 0,
          relEnergyError: relE,
          minPairDist: pdNow.min,
        });
      }
    }

    const referenceOutcome = classifyReferenceOutcome({
      terminationReason,
      closeEncounterObserved,
      escapeObserved,
      maxRelEnergyError: maxAbsRelEnergyError,
      energyFailThreshold: config.energyFailThreshold,
      elapsed,
      minDuration: config.duration,
    });

    let finiteTimeLyapunovEstimate = null;
    if (terminationReason === 'completed' && elapsed > 1e-6) {
      finiteTimeLyapunovEstimate = logAccum / elapsed;
    }

    return {
      schemaVersion: CHAOS_SCHEMA_VERSION,
      experimentId: config.experimentId,
      methodLabel: 'reference-numerical',
      method: config.method,
      metricType: 'finite-time-variational-lyapunov',
      isMathematicalProof: false,
      disclaimer,
      characteristicScales: fullScales,
      config: publicConfig,
      terminationReason,
      referenceOutcome,
      error: errorMsg,
      metrics: {
        elapsed,
        stepsCompleted,
        initialPhaseSep: pert.initialPhaseSep,
        finalPhaseSep: null,
        finiteTimeDivergenceRate: null,
        finiteTimeLyapunovEstimate,
        renormCount,
        renormWindowConvergedFlag: renormCount >= 10,
        dtMinClampedSteps: 0,
        maxAbsEnergyDrift,
        maxAbsRelEnergyError,
        maxMomentumDrift,
        maxAngularMomentumDrift,
        minPairDistance: minPairDist,
        maxPairDistance: maxPairDist,
        closeEncounterObserved,
        escapeObserved,
      },
      series,
    };
  }

  // Twin-trajectory integration (either unrenormalized divergence or Benettin renormalized)
  let stateA = cloneState(config.initialState);
  let stateB = cloneState(pert.perturbedState);
  let elapsed = 0;
  let stepsCompleted = 0;
  let terminationReason = 'completed';
  let errorMsg = null;

  let maxAbsEnergyDrift = 0;
  let maxAbsRelEnergyError = 0;
  let maxMomentumDrift = 0;
  let maxAngularMomentumDrift = 0;
  let minPairDist = pd0.min;
  let maxPairDist = pd0.max;
  let closeEncounterObserved = pd0.min < config.closeEncounterFactor * scales.LStar;
  let escapeObserved = pd0.max > config.escapeFactor * scales.LStar;
  let dtMinClampedSteps = 0;

  let logAccum = 0;
  let renormCount = 0;
  let prevSampleSep = pert.initialPhaseSep;
  let prevSampleT = 0;
  let maxSegmentFtle = -Infinity;
  const series = [];
  const adaptiveOpts = {
    dtMin: config.dtMin,
    dtMax: config.dtMax,
    rtol: config.rtol,
    atolPosition: config.atolPosition,
    atolVelocity: config.atolVelocity,
  };

  for (let step = 1; step <= totalSteps; step++) {
    if (signal?.aborted) {
      terminationReason = 'cancelled';
      errorMsg = 'Experiment cancelled via AbortSignal';
      break;
    }

    const resA = advanceOneStep(stateA, config.masses, config.G, config.dt, config.integrator, config.softeningSq, scaleOptions, adaptiveOpts);
    dtMinClampedSteps += resA.dtMinClampedSteps || 0;
    if (!resA.ok) {
      terminationReason = resA.terminationReason;
      errorMsg = `Reference trajectory: ${resA.error}`;
      break;
    }
    const resB = advanceOneStep(stateB, config.masses, config.G, config.dt, config.integrator, config.softeningSq, scaleOptions, adaptiveOpts);
    dtMinClampedSteps += resB.dtMinClampedSteps || 0;
    if (!resB.ok) {
      terminationReason = resB.terminationReason;
      errorMsg = `Perturbed trajectory: ${resB.error}`;
      break;
    }

    stateA = resA.state;
    stateB = resB.state;
    elapsed = step * config.dt;
    stepsCompleted = step;

    let eNow;
    let lNow;
    let pNow;
    let pdNow;
    try {
      eNow = computeEnergy(stateA, config.masses, config.G, config.softeningSq);
      lNow = computeAngularMomentum(stateA, config.masses);
      pNow = computeMomentum(stateA, config.masses);
      pdNow = computePairDistances(stateA);
    } catch (err) {
      terminationReason = err instanceof PhysicsSingularityError ? 'singularity' : 'numerical_failure';
      errorMsg = err.message;
      break;
    }

    const absE = Math.abs(eNow.total - e0.total);
    const relE = computeRelativeEnergyError(eNow.total, e0.total, energyScale);
    const dP = vecSubNorm(pNow, P0);
    const dL = vecSubNorm(lNow, L0);
    if (absE > maxAbsEnergyDrift) maxAbsEnergyDrift = absE;
    if (relE > maxAbsRelEnergyError) maxAbsRelEnergyError = relE;
    if (dP > maxMomentumDrift) maxMomentumDrift = dP;
    if (dL > maxAngularMomentumDrift) maxAngularMomentumDrift = dL;
    if (pdNow.min < minPairDist) minPairDist = pdNow.min;
    if (pdNow.max > maxPairDist) maxPairDist = pdNow.max;

    if (pdNow.min < config.collisionFactor * scales.LStar) {
      closeEncounterObserved = true;
      terminationReason = 'collision';
      errorMsg = `Pair separation fell below collision threshold (${pdNow.min.toExponential(2)})`;
      break;
    }
    if (pdNow.min < config.closeEncounterFactor * scales.LStar) {
      closeEncounterObserved = true;
    }
    if (pdNow.max > config.escapeFactor * scales.LStar) {
      escapeObserved = true;
    }

    const phaseSep = computePhaseSpaceSeparation(stateA, stateB, scaleOptions);
    if (!Number.isFinite(phaseSep)) {
      terminationReason = 'non_finite';
      errorMsg = 'Non-finite phase-space separation encountered';
      break;
    }

    const isRenormStep = config.method === 'benettin_renormalized' && step % config.renormEvery === 0;
    if (isRenormStep && phaseSep > 0) {
      const preRenormPosSep = computeSeparation(stateA, stateB);
      const segFtle = computeSegmentFTLE(prevSampleSep, phaseSep, elapsed - prevSampleT);
      if (segFtle > maxSegmentFtle) maxSegmentFtle = segFtle;
      const renorm = renormalizeTwinState(stateA, stateB, config.perturbationMagnitude, scaleOptions);
      stateB = renorm.stateB;
      logAccum += renorm.logFactor;
      renormCount++;
      prevSampleSep = config.perturbationMagnitude;
      prevSampleT = elapsed;

      if (config.recordSeries) {
        series.push({
          t: elapsed,
          phaseSep,
          posSep: preRenormPosSep,
          segmentFtle: segFtle,
          runningLyapunov: elapsed > 0 ? logAccum / elapsed : 0,
          relEnergyError: relE,
          minPairDist: pdNow.min,
        });
      }
    } else if (config.recordSeries && (step % Math.max(1, Math.floor(totalSteps / 20)) === 0 || step === totalSteps)) {
      const segFtle = computeSegmentFTLE(prevSampleSep, phaseSep, elapsed - prevSampleT);
      if (segFtle > maxSegmentFtle) maxSegmentFtle = segFtle;
      prevSampleSep = phaseSep;
      prevSampleT = elapsed;
      series.push({
        t: elapsed,
        phaseSep,
        posSep: computeSeparation(stateA, stateB),
        segmentFtle: segFtle,
        runningLyapunov:
          config.method === 'benettin_renormalized'
            ? (elapsed > 0 ? (logAccum + Math.log(Math.max(phaseSep, 1e-30) / config.perturbationMagnitude)) / elapsed : 0)
            : estimateLyapunov(pert.initialPhaseSep, phaseSep, elapsed),
        relEnergyError: relE,
        minPairDist: pdNow.min,
      });
    }
  }

  const finalPhaseSep =
    isStateFinite(stateA) && isStateFinite(stateB)
      ? computePhaseSpaceSeparation(stateA, stateB, scaleOptions)
      : null;

  let finiteTimeDivergenceRate = null;
  let finiteTimeLyapunovEstimate = null;
  if (terminationReason === 'completed' && elapsed > 1e-6 && finalPhaseSep !== null && finalPhaseSep > 0) {
    if (config.method === 'benettin_renormalized') {
      const tailLog = Math.log(Math.max(finalPhaseSep, 1e-30) / config.perturbationMagnitude);
      const hasRenorms = renormCount > 0;
      finiteTimeLyapunovEstimate = hasRenorms ? (logAccum + (stepsCompleted % config.renormEvery === 0 ? 0 : tailLog)) / elapsed : tailLog / elapsed;
    } else {
      finiteTimeDivergenceRate = estimateLyapunov(pert.initialPhaseSep, finalPhaseSep, elapsed);
    }
  }

  const referenceOutcome = classifyReferenceOutcome({
    terminationReason,
    closeEncounterObserved,
    escapeObserved,
    maxRelEnergyError: maxAbsRelEnergyError,
    energyFailThreshold: config.energyFailThreshold,
    elapsed,
    minDuration: config.duration,
  });

  return {
    schemaVersion: CHAOS_SCHEMA_VERSION,
    experimentId: config.experimentId,
    methodLabel: 'reference-numerical',
    method: config.method,
    metricType:
      config.method === 'benettin_renormalized'
        ? 'finite-time-lyapunov-estimate'
        : 'finite-time-divergence',
    isMathematicalProof: false,
    disclaimer,
    characteristicScales: fullScales,
    config: publicConfig,
    terminationReason,
    referenceOutcome,
    error: errorMsg,
    metrics: {
      elapsed,
      stepsCompleted,
      initialPhaseSep: pert.initialPhaseSep,
      finalPhaseSep,
      finiteTimeDivergenceRate,
      finiteTimeLyapunovEstimate,
      maxSegmentFtle: Number.isFinite(maxSegmentFtle) ? maxSegmentFtle : null,
      renormCount,
      dtMinClampedSteps,
      maxAbsEnergyDrift,
      maxAbsRelEnergyError,
      maxMomentumDrift,
      maxAngularMomentumDrift,
      minPairDistance: minPairDist,
      maxPairDistance: maxPairDist,
      closeEncounterObserved,
      escapeObserved,
      finalComSpeed: vecNorm(computeMomentum(stateA, config.masses)) / config.masses.reduce((a, b) => a + b, 0),
    },
    series,
  };
}

/**
 * Check finite-time Lyapunov / divergence consistency across two step sizes (dt and dt/2)
 * and optional alternative perturbation magnitude. Never claims asymptotic convergence
 * unless tested explicitly; reports `convergenceStatus` honestly.
 */
export function runLyapunovConvergenceCheck(rawConfig = {}, { tolerance = 0.25 } = {}) {
  const baseDt = rawConfig.dt ?? 0.01;
  const runCoarse = runPerturbationExperiment({ ...rawConfig, dt: baseDt, recordSeries: false });
  const runFine = runPerturbationExperiment({ ...rawConfig, dt: baseDt / 2, recordSeries: false });

  const extractVal = (r) =>
    r.method === 'benettin_renormalized' || r.method === 'variational_tangent'
      ? r.metrics?.finiteTimeLyapunovEstimate
      : r.metrics?.finiteTimeDivergenceRate;

  const vCoarse = extractVal(runCoarse);
  const vFine = extractVal(runFine);

  let convergenceStatus = 'inconclusive';
  let absDiff = null;
  if (
    runCoarse.terminationReason !== 'completed' ||
    runFine.terminationReason !== 'completed' ||
    vCoarse === null ||
    vFine === null ||
    !Number.isFinite(vCoarse) ||
    !Number.isFinite(vFine)
  ) {
    convergenceStatus = 'inconclusive';
  } else {
    absDiff = Math.abs(vCoarse - vFine);
    const scale = Math.max(0.25, Math.abs(vFine));
    convergenceStatus = absDiff <= tolerance * scale ? 'consistent_within_tolerance' : 'diverged_across_dt';
  }

  return {
    schemaVersion: CHAOS_SCHEMA_VERSION,
    methodLabel: 'reference-numerical',
    isMathematicalProof: false,
    convergenceStatus,
    tolerance,
    coarseDt: baseDt,
    fineDt: baseDt / 2,
    coarseEstimate: vCoarse,
    fineEstimate: vFine,
    absDiff,
    coarseOutcome: runCoarse.referenceOutcome,
    fineOutcome: runFine.referenceOutcome,
    coarseTermination: runCoarse.terminationReason,
    fineTermination: runFine.terminationReason,
  };
}
