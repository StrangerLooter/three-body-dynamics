/**
 * Reproducible Adaptive-Assist Benchmark Helper
 *
 * Compares three integrators honestly over the exact same initial condition and duration:
 *   1. `fixed-rk4`             — authoritative fixed-step RK4
 *   2. `adaptive-dopri45`      — authoritative adaptive Dormand–Prince 5(4)
 *   3. `advisor-seeded-dopri45`— authoritative adaptive DOPRI45 whose initial step is seeded
 *                                by `recommendTimestep` (all acceptance/rejection remains in DOPRI45)
 *
 * Reports exact `|ΔE|`, relative energy error, `|ΔL|`, `|ΔP|`, RHS evaluations, and wall time.
 * Never claims speedup unless actually measured lower in BOTH RHS evaluations AND wall time.
 */

import {
  PRESETS,
  SOFTENING_SQ,
  computeEnergy,
  computeAngularMomentum,
  computeMomentum,
  computePairDistances,
  computeRelativeEnergyError,
  computeCharacteristicScales,
  computeNextAdaptiveDt,
  stepRK4,
  stepDOPRI45,
  PhysicsSingularityError,
} from '../../physics/index.js';
import { ADAPTIVE_ASSIST_SCHEMA_VERSION } from './difficultyEstimator.js';
import { recommendTimestep } from './timestepAdvisor.js';

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function cloneState(state) {
  return {
    pos: state.pos.map((p) => [p[0], p[1], p[2]]),
    vel: state.vel.map((v) => [v[0], v[1], v[2]]),
  };
}

function isStateFinite(state) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) return false;
  for (let i = 0; i < state.pos.length; i++) {
    for (let k = 0; k < 3; k++) {
      if (!Number.isFinite(state.pos[i]?.[k]) || !Number.isFinite(state.vel[i]?.[k])) return false;
    }
  }
  return true;
}

function vecSubNorm(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function resolveBenchmarkSetup(opts) {
  const presetKey = opts.presetKey || 'figureEight';
  const preset = presetKey !== 'custom' && PRESETS[presetKey] ? PRESETS[presetKey]() : null;
  const masses = opts.masses ? [...opts.masses] : preset ? [...preset.masses] : [1, 1, 1];
  const G = opts.G ?? preset?.G ?? 1;
  const unitKey = opts.unitKey ?? preset?.unitSystem ?? 'normalized';
  const softeningSq = opts.softeningSq ?? preset?.softeningSq ?? SOFTENING_SQ;
  const initialState = opts.initialState
    ? cloneState(opts.initialState)
    : preset
      ? cloneState(preset.state)
      : (() => {
          throw new Error(`Unknown presetKey "${presetKey}" and no initialState provided.`);
        })();

  let LStar = 1.0;
  if (initialState.pos.length === 3) {
    const pd = computePairDistances(initialState);
    const vals = [pd.pairs.d01, pd.pairs.d02, pd.pairs.d12].filter((d) => Number.isFinite(d) && d > 0);
    if (vals.length > 0) LStar = vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  const scales = computeCharacteristicScales({ masses, LStar, G, unitKey });
  return { presetKey, masses, G, unitKey, softeningSq, initialState, scales };
}

function measureDiagnostics(state, masses, G, softeningSq, baselines, energyScale) {
  const e = computeEnergy(state, masses, G, softeningSq);
  const L = computeAngularMomentum(state, masses);
  const P = computeMomentum(state, masses);
  const pd = computePairDistances(state);
  return {
    absEnergyDrift: Math.abs(e.total - baselines.e0.total),
    relEnergyError: computeRelativeEnergyError(e.total, baselines.e0.total, energyScale),
    angularMomentumDrift: vecSubNorm(L, baselines.L0),
    momentumDrift: vecSubNorm(P, baselines.P0),
    minPairDist: pd.min,
  };
}

function runFixedRK4({ initialState, masses, G, softeningSq, duration, dt, baselines, energyScale }) {
  const tStart = nowMs();
  let state = cloneState(initialState);
  let t = 0;
  let acceptedSteps = 0;
  let rhsEvaluations = 0;
  let maxAbsEnergyDrift = 0;
  let maxRelEnergyError = 0;
  let maxAngularMomentumDrift = 0;
  let maxMomentumDrift = 0;
  let minPairDistance = baselines.pd0.min;
  let terminationReason = 'completed';

  const maxSteps = Math.max(1, Math.ceil(duration / dt) + 2);
  while (t < duration - 1e-14 && acceptedSteps < maxSteps) {
    const h = Math.min(dt, duration - t);
    try {
      const next = stepRK4(state, masses, G, h, softeningSq);
      rhsEvaluations += 4;
      if (!isStateFinite(next)) {
        terminationReason = 'non_finite';
        break;
      }
      state = next;
      t += h;
      acceptedSteps++;
      const d = measureDiagnostics(state, masses, G, softeningSq, baselines, energyScale);
      if (d.absEnergyDrift > maxAbsEnergyDrift) maxAbsEnergyDrift = d.absEnergyDrift;
      if (d.relEnergyError > maxRelEnergyError) maxRelEnergyError = d.relEnergyError;
      if (d.angularMomentumDrift > maxAngularMomentumDrift) maxAngularMomentumDrift = d.angularMomentumDrift;
      if (d.momentumDrift > maxMomentumDrift) maxMomentumDrift = d.momentumDrift;
      if (d.minPairDist < minPairDistance) minPairDistance = d.minPairDist;
    } catch (err) {
      terminationReason = err instanceof PhysicsSingularityError ? 'singularity' : 'numerical_failure';
      break;
    }
  }

  return {
    solverId: 'fixed-rk4',
    methodLabel: 'reference-numerical',
    terminationReason,
    simTimeReached: t,
    acceptedSteps,
    rejectedSteps: 0,
    rhsEvaluations,
    wallTimeMs: nowMs() - tStart,
    maxAbsEnergyDrift,
    maxRelEnergyError,
    maxAngularMomentumDrift,
    maxMomentumDrift,
    minPairDistance,
    advisorCalls: 0,
    advisorFallbacks: 0,
    initialDtUsed: dt,
  };
}

function runAdaptiveDOPRI45({
  solverId,
  initialState,
  masses,
  G,
  softeningSq,
  duration,
  initialDt,
  dtMin,
  dtMax,
  rtol,
  atol,
  scales,
  baselines,
  energyScale,
  useAdvisorSeed,
  advisorFn,
  maxIterations,
}) {
  const tStart = nowMs();
  let state = cloneState(initialState);
  let t = 0;
  let acceptedSteps = 0;
  let rejectedSteps = 0;
  let rhsEvaluations = 0;
  let iters = 0;
  let advisorCalls = 0;
  let advisorFallbacks = 0;
  let maxAbsEnergyDrift = 0;
  let maxRelEnergyError = 0;
  let maxAngularMomentumDrift = 0;
  let maxMomentumDrift = 0;
  let minPairDistance = baselines.pd0.min;
  let terminationReason = 'completed';

  let h = Math.max(dtMin, Math.min(dtMax, initialDt));
  if (useAdvisorSeed) {
    advisorCalls++;
    const rec = recommendTimestep({
      state,
      masses,
      G,
      softeningSq,
      baseDt: initialDt,
      dtMin,
      dtMax,
      scales,
      fallbackMethod: 'dopri45',
      advisorFn,
    });
    if (rec.usedFallback) advisorFallbacks++;
    h = rec.recommendedDt;
  }
  const initialDtUsed = h;

  while (t < duration - 1e-14) {
    if (++iters > maxIterations) {
      terminationReason = 'adaptive_failure';
      break;
    }
    const stepH = Math.min(h, duration - t);
    let res;
    try {
      res = stepDOPRI45(state, masses, G, stepH, {
        softeningSq,
        rtol,
        atolPosition: atol,
        atolVelocity: atol,
        LStar: scales.LStar,
        TStar: scales.TStar,
      });
      // `stepDOPRI45` evaluates k1..k7 (7 derivative calls per attempted step)
      rhsEvaluations += 7;
    } catch (err) {
      terminationReason = err instanceof PhysicsSingularityError ? 'singularity' : 'numerical_failure';
      break;
    }

    if (!Number.isFinite(res.err) || !isStateFinite(res.result)) {
      terminationReason = 'non_finite';
      break;
    }

    if (res.err <= 1.0 || stepH <= dtMin * 1.0001) {
      state = res.result;
      t += stepH;
      acceptedSteps++;
      const d = measureDiagnostics(state, masses, G, softeningSq, baselines, energyScale);
      if (d.absEnergyDrift > maxAbsEnergyDrift) maxAbsEnergyDrift = d.absEnergyDrift;
      if (d.relEnergyError > maxRelEnergyError) maxRelEnergyError = d.relEnergyError;
      if (d.angularMomentumDrift > maxAngularMomentumDrift) maxAngularMomentumDrift = d.angularMomentumDrift;
      if (d.momentumDrift > maxMomentumDrift) maxMomentumDrift = d.momentumDrift;
      if (d.minPairDist < minPairDistance) minPairDistance = d.minPairDist;
      h = computeNextAdaptiveDt(stepH, res.err, dtMin, dtMax);
    } else {
      rejectedSteps++;
      h = computeNextAdaptiveDt(stepH, res.err, dtMin, dtMax);
    }
  }

  return {
    solverId,
    methodLabel: useAdvisorSeed ? 'ml-assisted-advisor' : 'reference-numerical',
    terminationReason,
    simTimeReached: t,
    acceptedSteps,
    rejectedSteps,
    rhsEvaluations,
    wallTimeMs: nowMs() - tStart,
    maxAbsEnergyDrift,
    maxRelEnergyError,
    maxAngularMomentumDrift,
    maxMomentumDrift,
    minPairDistance,
    advisorCalls,
    advisorFallbacks,
    initialDtUsed,
  };
}

/**
 * Run a reproducible benchmark comparing fixed-step RK4, authoritative adaptive DOPRI45,
 * and advisor-seeded adaptive DOPRI45 on identical initial conditions.
 */
export function benchmarkAdaptiveAssist(options = {}) {
  const setup = resolveBenchmarkSetup(options);
  const duration = options.duration ?? 1.0;
  const fixedDt = options.dt ?? 0.01;
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`Invalid benchmark duration: ${String(duration)} (must be finite > 0).`);
  }
  if (!Number.isFinite(fixedDt) || fixedDt <= 0) {
    throw new Error(`Invalid benchmark dt: ${String(fixedDt)} (must be finite > 0).`);
  }
  const dtMin = options.dtMin ?? 1e-6;
  const dtMax = options.dtMax ?? Math.max(fixedDt * 4, 0.05);
  if (!Number.isFinite(dtMin) || dtMin <= 0 || !Number.isFinite(dtMax) || dtMax < dtMin) {
    throw new Error(`Invalid timestep bounds [dtMin=${String(dtMin)}, dtMax=${String(dtMax)}].`);
  }
  const rtol = options.rtol ?? 1e-7;
  const atol = options.atol ?? 1e-7;
  if (!Number.isFinite(rtol) || rtol < 0 || !Number.isFinite(atol) || atol <= 0) {
    throw new Error(`Invalid tolerances (rtol=${String(rtol)}, atol=${String(atol)}).`);
  }
  const maxIterations = options.maxIterations ?? 25000;
  if (!Number.isInteger(maxIterations) || maxIterations < 1) {
    throw new Error(`Invalid maxIterations: ${String(maxIterations)} (must be integer >= 1).`);
  }
  const advisorFn = options.advisorFn ?? null;

  const baselines = {
    e0: computeEnergy(setup.initialState, setup.masses, setup.G, setup.softeningSq),
    L0: computeAngularMomentum(setup.initialState, setup.masses),
    P0: computeMomentum(setup.initialState, setup.masses),
    pd0: computePairDistances(setup.initialState),
  };
  const energyScale = Math.max(1e-6, setup.scales.EStar * 1e-9);

  const fixed = runFixedRK4({
    initialState: setup.initialState,
    masses: setup.masses,
    G: setup.G,
    softeningSq: setup.softeningSq,
    duration,
    dt: fixedDt,
    baselines,
    energyScale,
  });

  const adaptive = runAdaptiveDOPRI45({
    solverId: 'adaptive-dopri45',
    initialState: setup.initialState,
    masses: setup.masses,
    G: setup.G,
    softeningSq: setup.softeningSq,
    duration,
    initialDt: fixedDt,
    dtMin,
    dtMax,
    rtol,
    atol,
    scales: setup.scales,
    baselines,
    energyScale,
    useAdvisorSeed: false,
    advisorFn: null,
    maxIterations,
  });

  const advisorSeeded = runAdaptiveDOPRI45({
    solverId: 'advisor-seeded-dopri45',
    initialState: setup.initialState,
    masses: setup.masses,
    G: setup.G,
    softeningSq: setup.softeningSq,
    duration,
    initialDt: fixedDt,
    dtMin,
    dtMax,
    rtol,
    atol,
    scales: setup.scales,
    baselines,
    energyScale,
    useAdvisorSeed: true,
    advisorFn,
    maxIterations,
  });

  const evalDeltaVsDopri = advisorSeeded.rhsEvaluations - adaptive.rhsEvaluations;
  const evalRatioVsDopri =
    adaptive.rhsEvaluations > 0 ? advisorSeeded.rhsEvaluations / adaptive.rhsEvaluations : null;
  const wallTimeRatioVsDopri =
    adaptive.wallTimeMs > 0 ? advisorSeeded.wallTimeMs / adaptive.wallTimeMs : null;

  const speedupMeasured =
    advisorSeeded.terminationReason === 'completed' &&
    adaptive.terminationReason === 'completed' &&
    advisorSeeded.rhsEvaluations < adaptive.rhsEvaluations &&
    advisorSeeded.wallTimeMs < adaptive.wallTimeMs;

  return {
    schemaVersion: ADAPTIVE_ASSIST_SCHEMA_VERSION,
    presetKey: setup.presetKey,
    unitKey: setup.unitKey,
    config: { duration, fixedDt, dtMin, dtMax, rtol, atol, softeningSq: setup.softeningSq },
    characteristicScales: setup.scales,
    results: [fixed, adaptive, advisorSeeded],
    comparison: {
      advisorMinusDopriRhsEvals: evalDeltaVsDopri,
      advisorOverDopriEvalRatio: evalRatioVsDopri,
      advisorOverDopriWallTimeRatio: wallTimeRatioVsDopri,
      speedupMeasured,
      note: speedupMeasured
        ? 'Advisor-seeded DOPRI45 used strictly fewer RHS evaluations and lower wall time on this single run; repeat across multiple trials before generalizing.'
        : 'No speedup claimed: advisor-seeded DOPRI45 did not reduce both RHS evaluations and measured wall time relative to authoritative DOPRI45 on this run.',
    },
  };
}

