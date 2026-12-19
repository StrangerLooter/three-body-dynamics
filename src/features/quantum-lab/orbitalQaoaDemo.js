/**
 * Scoped 2–3 Qubit Discrete Orbital-Parameter QAOA-Inspired Toy Demo
 *
 * Compares a pure-JS exact `quantum-simulation` (compiled strictly into
 * {H, RX, RZ, CNOT} gates via exact Walsh–Hadamard Pauli-Z expansion)
 * against a trivial `classical-exhaustive` baseline over all 2^n <= 8 states.
 *
 * ZERO quantum advantage is claimed or implied.
 */

import { PRESETS, computeEnergy } from '../../physics/index.js';
import {
  QUANTUM_METHOD_LABEL,
  QUANTUM_SCHEMA_VERSION,
  formatBasisLabel,
  simulateCircuit,
} from './statevectorSimulator.js';
import { buildCircuitDescriptor } from './circuitVisualizer.js';

export const CLASSICAL_BASELINE_LABEL = 'classical-exhaustive';
export const QAOA_DEMO_CAVEAT =
  'Tiny 2–3 qubit QAOA-inspired toy cost-minimization demo executed via exact classical statevector simulation ' +
  '(methodLabel: quantum-simulation) and compared directly against classical exhaustive evaluation over 2^n <= 8 states. ' +
  'Demonstrates ZERO quantum advantage.';

/**
 * Generate a real physics-grounded discrete orbital-parameter cost table
 * (velocity-scale / perturbation candidates evaluated via `computeEnergy` relative
 * to a target energy, yielding 2^n candidate states).
 */
export function buildDiscreteOrbitalCandidates(numQubits = 2, presetKey = 'figureEight') {
  if (!Number.isInteger(numQubits) || (numQubits !== 2 && numQubits !== 3)) {
    throw new Error('orbital QAOA demo strictly supports numQubits = 2 or 3');
  }
  if (!Object.prototype.hasOwnProperty.call(PRESETS, presetKey) || typeof PRESETS[presetKey] !== 'function') {
    throw new Error(`Unknown presetKey "${String(presetKey)}" for orbital QAOA demo.`);
  }
  const preset = PRESETS[presetKey]();
  const baseEnergy = computeEnergy(preset.state, preset.masses, preset.G, preset.softeningSq).total;
  const targetEnergy = baseEnergy;
  const dim = 1 << numQubits;

  // Symmetric discrete velocity scaling factors centered slightly off-axis so there is a unique optimum
  const scaleSpan = 0.28;
  const targetIdx = numQubits === 2 ? 2 : 5;
  const candidates = [];
  for (let x = 0; x < dim; x++) {
    const frac = (x - targetIdx) / dim;
    const velocityScale = 1.0 + frac * scaleSpan;
    const scaledState = {
      pos: preset.state.pos.map((p) => [p[0], p[1], p[2]]),
      vel: preset.state.vel.map((v) => [v[0] * velocityScale, v[1] * velocityScale, v[2] * velocityScale]),
    };
    const energy = computeEnergy(scaledState, preset.masses, preset.G, preset.softeningSq).total;
    const cost = Math.abs(energy - targetEnergy);
    candidates.push({
      index: x,
      bitstring: formatBasisLabel(x, numQubits),
      velocityScale,
      energy,
      cost,
    });
  }
  return { presetKey, targetEnergy, candidates };
}

/**
 * Exact Walsh–Hadamard transform decomposing a diagonal cost vector C(x) into
 * Pauli-Z tensor coefficients w_S: C(x) = sum_S w_S prod_{j in S} (-1)^{x_j}.
 * Big-endian bit convention matches `statevectorSimulator.js`.
 */
function walshHadamardPauliZ(costs, numQubits) {
  const dim = 1 << numQubits;
  const coeffs = new Float64Array(dim);
  for (let mask = 0; mask < dim; mask++) {
    let sum = 0;
    for (let x = 0; x < dim; x++) {
      // Parity of (mask_bits & x_bits) using big-endian qubit mapping
      let parity = 0;
      for (let q = 0; q < numQubits; q++) {
        const bit = 1 << (numQubits - 1 - q);
        if ((mask & bit) !== 0 && (x & bit) !== 0) parity ^= 1;
      }
      sum += (parity === 0 ? 1 : -1) * costs[x];
    }
    coeffs[mask] = sum / dim;
  }
  return coeffs;
}

/**
 * Compile a QAOA-inspired circuit using ONLY {H, RX, RZ, CNOT}.
 */
export function buildQaoaCircuit({ numQubits, normalizedCosts, gammas, betas }) {
  const coeffs = walshHadamardPauliZ(normalizedCosts, numQubits);
  const gates = [];

  // Uniform superposition |+>^n
  for (let q = 0; q < numQubits; q++) {
    gates.push({ gate: 'H', target: q });
  }

  for (let l = 0; l < gammas.length; l++) {
    const gamma = gammas[l];
    const beta = betas[l];

    // Cost unitary exp(-i * gamma * C_norm) via exact Pauli-Z decomposition
    for (let mask = 1; mask < (1 << numQubits); mask++) {
      const w = coeffs[mask];
      if (Math.abs(w) < 1e-12) continue;
      const qubits = [];
      for (let q = 0; q < numQubits; q++) {
        const bit = 1 << (numQubits - 1 - q);
        if ((mask & bit) !== 0) qubits.push(q);
      }
      const theta = 2 * gamma * w;
      if (qubits.length === 1) {
        gates.push({ gate: 'RZ', target: qubits[0], angle: theta });
      } else {
        for (let k = 0; k < qubits.length - 1; k++) {
          gates.push({ gate: 'CNOT', control: qubits[k], target: qubits[k + 1] });
        }
        gates.push({ gate: 'RZ', target: qubits[qubits.length - 1], angle: theta });
        for (let k = qubits.length - 2; k >= 0; k--) {
          gates.push({ gate: 'CNOT', control: qubits[k], target: qubits[k + 1] });
        }
      }
    }

    // Mixer unitary exp(-i * beta * sum X_q)
    for (let q = 0; q < numQubits; q++) {
      gates.push({ gate: 'RX', target: q, angle: 2 * beta });
    }
  }

  return {
    name: `orbital-qaoa-${numQubits}q-p${gammas.length}`,
    numQubits,
    gates,
  };
}

/**
 * Run the bounded 2–3 qubit QAOA-inspired demo vs exact classical exhaustive baseline.
 */
export function runOrbitalQaoaDemo({
  numQubits = 2,
  presetKey = 'figureEight',
  layers = 1,
  maxIterations = 25,
  shots = 512,
  seed = 1337,
  customCosts = null,
} = {}) {
  if (!Number.isInteger(numQubits) || (numQubits !== 2 && numQubits !== 3)) {
    throw new Error('runOrbitalQaoaDemo supports only numQubits = 2 or 3');
  }
  if (!Number.isInteger(layers) || layers < 1 || layers > 3) {
    throw new Error('layers must be an integer in [1, 3]');
  }
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 64) {
    throw new Error('maxIterations must be an integer in [1, 64]');
  }
  if (!Number.isInteger(seed)) {
    throw new Error('seed must be an integer');
  }

  const dim = 1 << numQubits;
  let candidates;
  let resolvedPreset = presetKey;
  let targetEnergy = null;

  if (customCosts !== null) {
    if (!Array.isArray(customCosts) || customCosts.length !== dim || !customCosts.every((c) => typeof c === 'number' && Number.isFinite(c) && c >= 0)) {
      throw new Error(`customCosts must be an array of ${dim} non-negative finite numbers`);
    }
    candidates = customCosts.map((cost, idx) => ({
      index: idx,
      bitstring: formatBasisLabel(idx, numQubits),
      velocityScale: null,
      energy: null,
      cost,
    }));
    resolvedPreset = 'custom';
  } else {
    const built = buildDiscreteOrbitalCandidates(numQubits, presetKey);
    resolvedPreset = built.presetKey;
    targetEnergy = built.targetEnergy;
    candidates = built.candidates;
  }

  const costs = candidates.map((c) => c.cost);
  const maxCost = Math.max(...costs, 1e-12);
  const minCost = Math.min(...costs);
  // Normalize to [0, pi] so single-layer QAOA angles are well-conditioned
  const normalizedCosts = costs.map((c) => (c / maxCost) * Math.PI);

  // 1. Exact classical exhaustive baseline
  let classicalBest = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].cost < classicalBest.cost) classicalBest = candidates[i];
  }

  // 2. Bounded deterministic parameter grid search via exact quantum statevector simulation
  const gSteps = Math.max(1, Math.ceil(Math.sqrt(maxIterations)));
  const bSteps = Math.max(1, Math.ceil(maxIterations / gSteps));
  let bestSim = null;
  let bestExpectedCost = Infinity;
  let bestParams = null;
  let bestCircuit = null;
  let simEvaluations = 0;

  for (let gi = 0; gi < gSteps && simEvaluations < maxIterations; gi++) {
    const gVal = ((gi + 0.5) / gSteps) * 1.4;
    for (let bi = 0; bi < bSteps && simEvaluations < maxIterations; bi++) {
      const bVal = ((bi + 0.5) / bSteps) * (Math.PI / 2);
      const gammas = Array.from({ length: layers }, (_, idx) => gVal * (1 + 0.15 * idx));
      const betas = Array.from({ length: layers }, (_, idx) => bVal * (1 - 0.15 * idx));
      const circuit = buildQaoaCircuit({ numQubits, normalizedCosts, gammas, betas });
      const sim = simulateCircuit(circuit, { shots, seed: seed + simEvaluations });
      simEvaluations++;

      let expectedCost = 0;
      for (let x = 0; x < dim; x++) {
        expectedCost += sim.probabilities[x] * costs[x];
      }
      if (expectedCost < bestExpectedCost) {
        bestExpectedCost = expectedCost;
        bestSim = sim;
        bestParams = { gammas, betas };
        bestCircuit = circuit;
      }
    }
  }

  // Find best sampled bitstring from best simulated distribution
  let bestSampled = null;
  for (const [bitstring, count] of Object.entries(bestSim.counts)) {
    if (count <= 0) continue;
    const cand = candidates.find((c) => c.bitstring === bitstring);
    if (cand && (!bestSampled || cand.cost < bestSampled.cost)) {
      bestSampled = cand;
    }
  }
  const optimalProb = bestSim.probabilities[classicalBest.index];
  const optimalityGap = bestSampled ? bestSampled.cost - classicalBest.cost : null;
  const descriptor = buildCircuitDescriptor(bestCircuit);

  return {
    schemaVersion: QUANTUM_SCHEMA_VERSION,
    methodLabel: QUANTUM_METHOD_LABEL,
    baselineMethodLabel: CLASSICAL_BASELINE_LABEL,
    hardwareExecuted: false,
    quantumAdvantageClaimed: false,
    caveat: QAOA_DEMO_CAVEAT,
    presetKey: resolvedPreset,
    targetEnergy,
    numQubits,
    searchSpaceSize: dim,
    layers,
    seed,
    shots,
    classicalExhaustive: {
      methodLabel: CLASSICAL_BASELINE_LABEL,
      evaluations: dim,
      bestBitstring: classicalBest.bitstring,
      bestCost: classicalBest.cost,
      velocityScale: classicalBest.velocityScale,
      allCandidates: candidates,
    },
    quantumSimulation: {
      methodLabel: QUANTUM_METHOD_LABEL,
      hardwareExecuted: false,
      quantumAdvantageClaimed: false,
      evaluations: simEvaluations,
      bestParams,
      expectedCost: bestExpectedCost,
      bestSampledBitstring: bestSampled?.bitstring ?? null,
      bestSampledCost: bestSampled?.cost ?? null,
      optimalStateProbability: optimalProb,
      optimalityGap,
      foundGlobalOptimum: bestSampled ? bestSampled.bitstring === classicalBest.bitstring : false,
      norm: bestSim.norm,
      normError: bestSim.normError,
      unitarityOk: bestSim.unitarityOk,
      probabilities: bestSim.probabilities,
      basisLabels: bestSim.basisLabels,
      counts: bestSim.counts,
      circuitDescriptor: descriptor,
    },
    costStats: {
      minCost,
      maxCost,
      meanCost: costs.reduce((a, b) => a + b, 0) / dim,
    },
  };
}

