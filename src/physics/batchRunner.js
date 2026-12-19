/**
 * Deterministic Seeded Monte Carlo / Parameter Sweep Runner.
 * Runs bounded ensembles of perturbed 3-body trajectories without mutating
 * the live simulator state.
 */

import { SOFTENING_SQ } from './vectorMath.js';
import { createSeededRNG } from './prng.js';
import { integrateStep } from './integrators.js';
import { computeEnergy, computePairDistances } from './conservation.js';

export function runBatchSweep({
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
} = {}) {
  const safeRuns = Math.max(1, Math.min(32, Math.floor(runs)));
  const safeSteps = Math.max(1, Math.min(2000, Math.round(duration / Math.max(1e-4, dt))));
  const rng = createSeededRNG(seed);

  // Baseline unperturbed integration
  let refState = {
    pos: baseState.pos.map((p) => [...p]),
    vel: baseState.vel.map((v) => [...v]),
  };
  for (let s = 0; s < safeSteps; s++) {
    refState = integrateStep(refState, masses, G, dt, integrator, softeningSq);
  }

  const results = [];
  for (let r = 0; r < safeRuns; r++) {
    let st = {
      pos: baseState.pos.map((p) => [
        p[0] + (rng() * 2 - 1) * perturbation,
        p[1] + (rng() * 2 - 1) * perturbation,
        p[2] + (rng() * 2 - 1) * perturbation,
      ]),
      vel: baseState.vel.map((v) => [...v]),
    };

    const e0 = computeEnergy(st, masses, G, softeningSq).total;
    let minPair = Infinity;
    for (let s = 0; s < safeSteps; s++) {
      st = integrateStep(st, masses, G, dt, integrator, softeningSq);
      const d = computePairDistances(st).min;
      if (d < minPair) minPair = d;
    }
    const e1 = computeEnergy(st, masses, G, softeningSq).total;
    const relEnergyDrift = Math.abs(e1 - e0) / (Math.abs(e0) || 1);

    let divSq = 0;
    for (let i = 0; i < st.pos.length; i++) {
      for (let c = 0; c < 3; c++) {
        const diff = st.pos[i][c] - refState.pos[i][c];
        divSq += diff * diff;
      }
    }

    results.push({
      run: r + 1,
      relEnergyDrift,
      minPairDistance: minPair,
      finalDivergence: Math.sqrt(divSq),
    });
  }

  const maxDrift = Math.max(...results.map((x) => x.relEnergyDrift));
  const meanDiv = results.reduce((a, x) => a + x.finalDivergence, 0) / results.length;

  return {
    seed,
    integrator,
    dt,
    steps: safeSteps,
    duration: safeSteps * dt,
    perturbation,
    runs: results,
    summary: { maxDrift, meanDivergence: meanDiv },
  };
}

export function batchSweepToCSV(sweep) {
  const header = 'run,rel_energy_drift,min_pair_distance,final_divergence';
  const rows = (sweep?.runs || []).map(
    (r) => `${r.run},${r.relEnergyDrift.toExponential(6)},${r.minPairDistance.toFixed(6)},${r.finalDivergence.toExponential(6)}`
  );
  return [header, ...rows].join('\n');
}
