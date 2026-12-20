/**
 * Deterministic Seeded Monte Carlo / Parameter Sweep Runner.
 * Runs bounded ensembles of perturbed 3-body trajectories without mutating
 * the live simulator state.
 */

import { SOFTENING_SQ } from './vectorMath.js';
import { createSeededRNG } from './prng.js';
import { integrateStep } from './integrators.js';
import { computeEnergy, computePairDistances } from './conservation.js';
import { PhysicsSingularityError } from './gravity.js';
import { sanitizeCsvCell } from '../services/exportService.js';

export const ALLOWED_BATCH_INTEGRATORS = Object.freeze(['euler', 'verlet', 'rk4', 'yoshida4']);
export const MAX_BATCH_RUNS = 32;
export const MAX_BATCH_STEPS = 2000;

function cloneVec3Array(arr) {
  return arr.map((row) => [Number(row[0]), Number(row[1]), Number(row[2])]);
}

function cloneState(state) {
  return {
    pos: cloneVec3Array(state.pos),
    vel: cloneVec3Array(state.vel),
  };
}

function isStateFinite(state) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) return false;
  for (let i = 0; i < state.pos.length; i++) {
    const p = state.pos[i];
    const v = state.vel[i];
    if (!Array.isArray(p) || p.length !== 3 || !Array.isArray(v) || v.length !== 3) return false;
    if (
      !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2]) ||
      !Number.isFinite(v[0]) || !Number.isFinite(v[1]) || !Number.isFinite(v[2])
    ) {
      return false;
    }
  }
  return true;
}

function validateAndNormalizeConfig({
  baseState,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  integrator = 'yoshida4',
  dt = 0.01,
  duration = 2.0,
  runs = 8,
  perturbation = 1e-4,
  seed = 1337,
  closeEncounterRadius = null,
} = {}) {
  if (!baseState || typeof baseState !== 'object' || !Array.isArray(baseState.pos) || !Array.isArray(baseState.vel)) {
    throw new Error('Invalid baseState: expected { pos, vel } arrays');
  }
  if (baseState.pos.length !== 3 || baseState.vel.length !== 3) {
    throw new Error(`Invalid baseState: expected 3 bodies, got pos=${baseState.pos.length}, vel=${baseState.vel.length}`);
  }
  for (let i = 0; i < 3; i++) {
    const p = baseState.pos[i];
    const v = baseState.vel[i];
    if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) {
      throw new Error(`Invalid baseState.pos[${i}]: expected 3 finite numbers`);
    }
    if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
      throw new Error(`Invalid baseState.vel[${i}]: expected 3 finite numbers`);
    }
  }

  if (!Array.isArray(masses) || masses.length !== 3 || !masses.every((m) => typeof m === 'number' && Number.isFinite(m) && m > 0)) {
    throw new Error('Invalid masses: expected 3 positive finite numbers');
  }
  if (typeof G !== 'number' || !Number.isFinite(G) || G <= 0) {
    throw new Error(`Invalid gravitational constant G=${G}: expected finite number > 0`);
  }
  if (typeof softeningSq !== 'number' || !Number.isFinite(softeningSq) || softeningSq < 0) {
    throw new Error(`Invalid softeningSq=${softeningSq}: expected finite number >= 0`);
  }
  if (typeof integrator !== 'string' || !ALLOWED_BATCH_INTEGRATORS.includes(integrator)) {
    throw new Error(`Invalid integrator="${integrator}": expected one of ${ALLOWED_BATCH_INTEGRATORS.join(', ')}`);
  }
  if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) {
    throw new Error(`Invalid timestep dt=${dt}: expected finite number > 0`);
  }
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
    throw new Error(`Invalid duration=${duration}: expected finite number > 0`);
  }
  if (typeof runs !== 'number' || !Number.isInteger(runs) || runs < 1 || runs > MAX_BATCH_RUNS) {
    throw new Error(`Invalid runs=${runs}: expected integer in [1, ${MAX_BATCH_RUNS}]`);
  }
  if (typeof perturbation !== 'number' || !Number.isFinite(perturbation) || perturbation <= 0) {
    throw new Error(`Invalid perturbation=${perturbation}: expected finite number > 0`);
  }
  if (typeof seed !== 'number' || !Number.isInteger(seed)) {
    throw new Error(`Invalid seed=${seed}: expected integer`);
  }
  if (closeEncounterRadius !== null && (typeof closeEncounterRadius !== 'number' || !Number.isFinite(closeEncounterRadius) || closeEncounterRadius < 0)) {
    throw new Error(`Invalid closeEncounterRadius=${closeEncounterRadius}: expected null or finite number >= 0`);
  }

  const normalizedSeed = seed >>> 0;
  const requestedSteps = Math.max(1, Math.round(duration / dt));
  const safeSteps = Math.min(MAX_BATCH_STEPS, requestedSteps);
  const stepBudgetExceeded = requestedSteps > MAX_BATCH_STEPS;

  return {
    baseState: cloneState(baseState),
    masses: masses.map((m) => Number(m)),
    G,
    softeningSq,
    integrator,
    dt,
    duration,
    requestedSteps,
    safeSteps,
    stepBudgetExceeded,
    runs,
    perturbation,
    seed: normalizedSeed,
    closeEncounterRadius,
  };
}

function classifyError(err) {
  if (err instanceof PhysicsSingularityError || err?.name === 'PhysicsSingularityError' || err?.code === 'PHYSICS_SINGULARITY') {
    return { status: 'singularity', reason: err.message || 'Gravitational singularity encountered' };
  }
  return { status: 'non_finite', reason: err?.message || 'Numerical integration error' };
}

function runBaselineTrajectory(cfg) {
  let refState = cloneState(cfg.baseState);
  let stepsCompleted = 0;
  let status = 'completed';
  let reason = null;

  try {
    const e0 = computeEnergy(refState, cfg.masses, cfg.G, cfg.softeningSq).total;
    const d0 = computePairDistances(refState).min;
    if (!Number.isFinite(e0) || !Number.isFinite(d0)) {
      return { refState: null, stepsCompleted: 0, status: 'non_finite', reason: 'Baseline initial energy or pair distance is non-finite' };
    }

    for (let s = 0; s < cfg.safeSteps; s++) {
      const next = integrateStep(refState, cfg.masses, cfg.G, cfg.dt, cfg.integrator, cfg.softeningSq);
      if (!isStateFinite(next)) {
        status = 'non_finite';
        reason = `Baseline trajectory became non-finite at step ${s + 1}`;
        refState = null;
        break;
      }
      const d = computePairDistances(next).min;
      const e = computeEnergy(next, cfg.masses, cfg.G, cfg.softeningSq).total;
      if (!Number.isFinite(d) || !Number.isFinite(e)) {
        status = 'non_finite';
        reason = `Baseline energy or distance became non-finite at step ${s + 1}`;
        refState = null;
        break;
      }
      if (cfg.closeEncounterRadius !== null && d <= cfg.closeEncounterRadius) {
        refState = null;
        stepsCompleted = s + 1;
        status = 'close_encounter';
        reason = `Baseline close encounter (d=${d.toExponential(2)} <= ${cfg.closeEncounterRadius})`;
        break;
      }
      refState = next;
      stepsCompleted = s + 1;
    }

    if (status === 'completed' && cfg.stepBudgetExceeded) {
      status = 'step_budget';
      reason = `Baseline capped at step budget (${MAX_BATCH_STEPS} of ${cfg.requestedSteps} requested steps)`;
    }
  } catch (err) {
    const info = classifyError(err);
    return { refState: null, stepsCompleted, status: info.status, reason: info.reason };
  }

  return { refState, stepsCompleted, status, reason };
}

function executeSingleRun(runIndex, initialRunState, cfg, baseline) {
  let st = initialRunState;
  let stepsCompleted = 0;
  let minPair = Infinity;

  let e0;
  try {
    e0 = computeEnergy(st, cfg.masses, cfg.G, cfg.softeningSq).total;
    const d0 = computePairDistances(st).min;
    if (!Number.isFinite(e0) || !Number.isFinite(d0) || !isStateFinite(st)) {
      return {
        run: runIndex,
        status: 'non_finite',
        reason: 'Initial perturbed state or energy is non-finite',
        stepsCompleted: 0,
        actualDuration: 0,
        relEnergyDrift: null,
        minPairDistance: null,
        finalDivergence: null,
      };
    }
    minPair = d0;
    if (cfg.closeEncounterRadius !== null && d0 <= cfg.closeEncounterRadius) {
      return {
        run: runIndex,
        status: 'close_encounter',
        reason: `Initial separation ${d0.toExponential(2)} <= threshold ${cfg.closeEncounterRadius}`,
        stepsCompleted: 0,
        actualDuration: 0,
        relEnergyDrift: 0,
        minPairDistance: d0,
        finalDivergence: null,
      };
    }

    for (let s = 0; s < cfg.safeSteps; s++) {
      const next = integrateStep(st, cfg.masses, cfg.G, cfg.dt, cfg.integrator, cfg.softeningSq);
      if (!isStateFinite(next)) {
        return {
          run: runIndex,
          status: 'non_finite',
          reason: `Non-finite position or velocity at step ${s + 1}`,
          stepsCompleted,
          actualDuration: stepsCompleted * cfg.dt,
          relEnergyDrift: null,
          minPairDistance: Number.isFinite(minPair) ? minPair : null,
          finalDivergence: null,
        };
      }
      const d = computePairDistances(next).min;
      const eStep = computeEnergy(next, cfg.masses, cfg.G, cfg.softeningSq).total;
      if (!Number.isFinite(d) || !Number.isFinite(eStep)) {
        return {
          run: runIndex,
          status: 'non_finite',
          reason: `Non-finite distance or energy at step ${s + 1}`,
          stepsCompleted,
          actualDuration: stepsCompleted * cfg.dt,
          relEnergyDrift: null,
          minPairDistance: Number.isFinite(minPair) ? minPair : null,
          finalDivergence: null,
        };
      }

      st = next;
      stepsCompleted = s + 1;
      if (d < minPair) minPair = d;

      if (cfg.closeEncounterRadius !== null && d <= cfg.closeEncounterRadius) {
        const relDrift = Math.abs(eStep - e0) / (Math.abs(e0) || 1);
        return {
          run: runIndex,
          status: 'close_encounter',
          reason: `Close encounter at step ${stepsCompleted} (d=${d.toExponential(2)})`,
          stepsCompleted,
          actualDuration: stepsCompleted * cfg.dt,
          relEnergyDrift: Number.isFinite(relDrift) ? relDrift : null,
          minPairDistance: minPair,
          finalDivergence: null,
        };
      }
    }

    const e1 = computeEnergy(st, cfg.masses, cfg.G, cfg.softeningSq).total;
    if (!Number.isFinite(e1)) {
      return {
        run: runIndex,
        status: 'non_finite',
        reason: 'Final energy is non-finite',
        stepsCompleted,
        actualDuration: stepsCompleted * cfg.dt,
        relEnergyDrift: null,
        minPairDistance: Number.isFinite(minPair) ? minPair : null,
        finalDivergence: null,
      };
    }

    const relEnergyDrift = Math.abs(e1 - e0) / (Math.abs(e0) || 1);
    let finalDivergence = null;
    if (baseline.refState) {
      let divSq = 0;
      for (let i = 0; i < st.pos.length; i++) {
        for (let c = 0; c < 3; c++) {
          const diff = st.pos[i][c] - baseline.refState.pos[i][c];
          divSq += diff * diff;
        }
      }
      const div = Math.sqrt(divSq);
      finalDivergence = Number.isFinite(div) ? div : null;
    }

    if (!Number.isFinite(relEnergyDrift)) {
      return {
        run: runIndex,
        status: 'non_finite',
        reason: 'Relative energy drift became non-finite',
        stepsCompleted,
        actualDuration: stepsCompleted * cfg.dt,
        relEnergyDrift: null,
        minPairDistance: Number.isFinite(minPair) ? minPair : null,
        finalDivergence: null,
      };
    }

    if (cfg.stepBudgetExceeded) {
      return {
        run: runIndex,
        status: 'step_budget',
        reason: `Capped at step budget (${MAX_BATCH_STEPS} of ${cfg.requestedSteps} requested steps)`,
        stepsCompleted,
        actualDuration: stepsCompleted * cfg.dt,
        relEnergyDrift,
        minPairDistance: minPair,
        finalDivergence,
      };
    }

    return {
      run: runIndex,
      status: 'completed',
      reason: null,
      stepsCompleted,
      actualDuration: stepsCompleted * cfg.dt,
      relEnergyDrift,
      minPairDistance: minPair,
      finalDivergence,
    };
  } catch (err) {
    const info = classifyError(err);
    return {
      run: runIndex,
      status: info.status,
      reason: info.reason,
      stepsCompleted,
      actualDuration: stepsCompleted * cfg.dt,
      relEnergyDrift: null,
      minPairDistance: Number.isFinite(minPair) ? minPair : null,
      finalDivergence: null,
    };
  }
}

function buildSweepResult(cfg, baseline, results, cancelled = false) {
  const completedRuns = results.filter((r) => r.status === 'completed');
  const completedCount = completedRuns.length;
  const failedCount = results.length - completedCount;

  const validDrifts = completedRuns.map((r) => r.relEnergyDrift).filter(Number.isFinite);
  const validDivs = completedRuns.map((r) => r.finalDivergence).filter(Number.isFinite);

  const maxDrift = validDrifts.length > 0 ? Math.max(...validDrifts) : null;
  const meanDivergence = validDivs.length > 0
    ? validDivs.reduce((acc, v) => acc + v, 0) / validDivs.length
    : null;
  const actualDuration = cfg.safeSteps * cfg.dt;

  return {
    seed: cfg.seed,
    integrator: cfg.integrator,
    dt: cfg.dt,
    steps: cfg.safeSteps,
    duration: actualDuration,
    actualDuration,
    perturbation: cfg.perturbation,
    baselineStatus: baseline.status,
    baselineReason: baseline.reason,
    cancelled,
    runs: results,
    summary: {
      totalRuns: results.length,
      completedCount,
      failedCount,
      maxDrift,
      meanDivergence,
      actualDuration,
      steps: cfg.safeSteps,
      seed: cfg.seed,
      integrator: cfg.integrator,
    },
  };
}

function generatePerturbedInitialStates(cfg) {
  const rng = createSeededRNG(cfg.seed);
  const states = [];
  for (let r = 0; r < cfg.runs; r++) {
    states.push({
      pos: cfg.baseState.pos.map((p) => [
        p[0] + (rng() * 2 - 1) * cfg.perturbation,
        p[1] + (rng() * 2 - 1) * cfg.perturbation,
        p[2] + (rng() * 2 - 1) * cfg.perturbation,
      ]),
      vel: cfg.baseState.vel.map((v) => [...v]),
    });
  }
  return states;
}

export function runBatchSweep(config = {}) {
  const cfg = validateAndNormalizeConfig(config);
  const signal = config?.signal;
  const perturbedStates = generatePerturbedInitialStates(cfg);

  if (signal?.aborted) {
    const cancelledRun = {
      run: 1,
      status: 'cancelled',
      reason: 'Aborted prior to execution',
      stepsCompleted: 0,
      actualDuration: 0,
      relEnergyDrift: null,
      minPairDistance: null,
      finalDivergence: null,
    };
    return buildSweepResult(cfg, { refState: null, status: 'cancelled', reason: 'Aborted' }, [cancelledRun], true);
  }

  const baseline = runBaselineTrajectory(cfg);
  const results = [];

  for (let r = 0; r < cfg.runs; r++) {
    if (signal?.aborted) {
      results.push({
        run: r + 1,
        status: 'cancelled',
        reason: 'Aborted by caller',
        stepsCompleted: 0,
        actualDuration: 0,
        relEnergyDrift: null,
        minPairDistance: null,
        finalDivergence: null,
      });
      return buildSweepResult(cfg, baseline, results, true);
    }
    results.push(executeSingleRun(r + 1, perturbedStates[r], cfg, baseline));
  }

  return buildSweepResult(cfg, baseline, results, false);
}

function yieldToMainThread() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Chunked asynchronous Monte Carlo sweep runner supporting AbortSignal cancellation
 * so UI interactions remain responsive on larger run counts/step counts.
 */
export async function runBatchSweepAsync(config = {}) {
  const cfg = validateAndNormalizeConfig(config);
  const signal = config?.signal;
  const onProgress = typeof config?.onProgress === 'function' ? config.onProgress : null;
  const perturbedStates = generatePerturbedInitialStates(cfg);

  if (signal?.aborted) {
    return buildSweepResult(
      cfg,
      { refState: null, status: 'cancelled', reason: 'Aborted prior to execution' },
      [{
        run: 1,
        status: 'cancelled',
        reason: 'Aborted prior to execution',
        stepsCompleted: 0,
        actualDuration: 0,
        relEnergyDrift: null,
        minPairDistance: null,
        finalDivergence: null,
      }],
      true
    );
  }

  await yieldToMainThread();
  if (signal?.aborted) {
    return buildSweepResult(
      cfg,
      { refState: null, status: 'cancelled', reason: 'Aborted prior to baseline' },
      [{
        run: 1,
        status: 'cancelled',
        reason: 'Aborted prior to baseline',
        stepsCompleted: 0,
        actualDuration: 0,
        relEnergyDrift: null,
        minPairDistance: null,
        finalDivergence: null,
      }],
      true
    );
  }

  const baseline = runBaselineTrajectory(cfg);
  const results = [];

  for (let r = 0; r < cfg.runs; r++) {
    if (signal?.aborted) {
      results.push({
        run: r + 1,
        status: 'cancelled',
        reason: 'Aborted by caller',
        stepsCompleted: 0,
        actualDuration: 0,
        relEnergyDrift: null,
        minPairDistance: null,
        finalDivergence: null,
      });
      return buildSweepResult(cfg, baseline, results, true);
    }

    results.push(executeSingleRun(r + 1, perturbedStates[r], cfg, baseline));
    onProgress?.({ completedRuns: r + 1, totalRuns: cfg.runs });

    if (r + 1 < cfg.runs) {
      await yieldToMainThread();
    }
  }

  return buildSweepResult(cfg, baseline, results, false);
}

function formatCsvExp(val, digits = 6) {
  return typeof val === 'number' && Number.isFinite(val) ? val.toExponential(digits) : 'N/A';
}

function formatCsvFixed(val, digits = 6) {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(digits) : 'N/A';
}

export function batchSweepToCSV(sweep) {
  const header = 'run,rel_energy_drift,min_pair_distance,final_divergence,status,reason,steps_completed,actual_duration';
  const rows = (sweep?.runs || []).map((r) => {
    const cells = [
      sanitizeCsvCell(r.run),
      sanitizeCsvCell(formatCsvExp(r.relEnergyDrift, 6)),
      sanitizeCsvCell(formatCsvFixed(r.minPairDistance, 6)),
      sanitizeCsvCell(formatCsvExp(r.finalDivergence, 6)),
      sanitizeCsvCell(r.status || 'completed'),
      sanitizeCsvCell(r.reason ?? ''),
      sanitizeCsvCell(Number.isFinite(r.stepsCompleted) ? r.stepsCompleted : 0),
      sanitizeCsvCell(formatCsvFixed(r.actualDuration, 6)),
    ];
    return cells.join(',');
  });
  return [header, ...rows].join('\n');
}
