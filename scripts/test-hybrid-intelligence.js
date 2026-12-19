/**
 * Master Prompt XVIII — Phases 4, 5 & 6 Hybrid Intelligence Test Suite
 *
 * Covers:
 * - Phase 4: Adaptive-Assist difficulty estimator, bounded timestep recommender
 *   (clamping, NaN/Infinity/throw/singularity fallback, non-mutation), and honest benchmark helper.
 * - Phase 5: Quantum Research Lab pure-JS 1–4 qubit statevector simulator (unitarity,
 *   Bell state, bit ordering, rotations, schema rejection, seed determinism, zero-advantage labels),
 *   circuit visualizer descriptor, and 2–3 qubit orbital QAOA demo vs classical-exhaustive baseline.
 * - Phase 6: JARVIS research workflow tools (`get_neural_baseline_summary`,
 *   `recommend_adaptive_timestep`, `run_chaos_perturbation_check`, `run_quantum_sim_demo`),
 *   exact parity with `docs/benchmarks/phase2-neural-baseline.json`, strict confirmation gating,
 *   TOOL_CATALOG count parity, and Landing/Knowledge asset isolation.
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PRESETS, computeAccelerations } from '../src/physics/index.js';
import {
  extractDynamicalFeatures,
  estimateDynamicalDifficulty,
  recommendTimestep,
  benchmarkAdaptiveAssist,
  ADAPTIVE_ASSIST_SCHEMA_VERSION,
} from '../src/features/adaptive-assist/index.js';
import {
  QUANTUM_METHOD_LABEL,
  MIN_QUBITS,
  MAX_QUBITS,
  SUPPORTED_GATES,
  validateCircuitSchema,
  verifyGateUnitarity,
  simulateCircuit,
  createBellStateCircuit,
  buildCircuitDescriptor,
  buildQaoaCircuit,
  runOrbitalQaoaDemo,
  CLASSICAL_BASELINE_LABEL,
} from '../src/features/quantum-lab/index.js';
import { PHASE2_BASELINE_SUMMARY } from '../src/features/neural-lab/index.js';
import {
  EXECUTION_MODES,
  createAgentRuntime,
  createAppAdapter,
  listTools,
  validateToolCall,
} from '../src/features/agent-control/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Starting Hybrid Intelligence Test Suite (Phases 4, 5 & 6)...\n');

// ===========================================================================
// PHASE 4: ML-Assisted Numerical Computation (adaptive-assist)
// ===========================================================================
{
  const fig8 = PRESETS.figureEight();
  const astro = PRESETS.sunEarthJupiter();
  const fig8Snapshot = JSON.stringify(fig8.state);

  // Smooth vs close-encounter dynamical features
  const featSmooth = extractDynamicalFeatures(fig8.state, fig8.masses, fig8.G, fig8.softeningSq);
  assert.strictEqual(featSmooth.ok, true);
  assert.strictEqual(featSmooth.features.softeningConvention, 'plummer_epsilon_squared');
  assert.strictEqual(featSmooth.features.softeningLength, Math.sqrt(fig8.softeningSq));
  assert(Number.isFinite(featSmooth.features.freeFallRatio) && featSmooth.features.freeFallRatio > 0);
  assert(Number.isFinite(featSmooth.features.accelerationRatio) && featSmooth.features.accelerationRatio > 0);

  // Astronomical scaling check (L* != 1, T* != 1)
  const featAstro = extractDynamicalFeatures(astro.state, astro.masses, astro.G, astro.softeningSq, {
    unitKey: 'astronomical',
  });
  assert.strictEqual(featAstro.ok, true);
  assert(featAstro.features.characteristicScales.LStar !== 1);
  assert(featAstro.features.characteristicScales.TStar !== 1);

  // Close-encounter configuration must score strictly higher than smooth figure-eight
  const closeState = {
    pos: [[-0.02, 0, 0], [0.02, 0, 0], [2.5, 0, 0]],
    vel: [[2.5, 0, 0], [-2.5, 0, 0], [0, 0.2, 0]],
  };
  const diffSmooth = estimateDynamicalDifficulty(fig8.state, fig8.masses, fig8.G, fig8.softeningSq);
  const diffClose = estimateDynamicalDifficulty(closeState, [1, 1, 1], 1, 1e-4);
  assert.strictEqual(diffSmooth.ok, true);
  assert.strictEqual(diffClose.ok, true);
  assert(diffClose.score > diffSmooth.score, `Expected close score (${diffClose.score}) > smooth score (${diffSmooth.score})`);
  assert.strictEqual(diffClose.closeEncounterRisk, true);
  assert(diffClose.recommendedScaleFactor < diffSmooth.recommendedScaleFactor);
  assert(diffClose.features.softeningProximity > 0);

  // Bounded clamping for custom advisor outputs (above max, below min)
  const recHigh = recommendTimestep({
    state: fig8.state,
    masses: fig8.masses,
    G: fig8.G,
    softeningSq: fig8.softeningSq,
    dtMin: 1e-4,
    dtMax: 0.02,
    baseDt: 0.005,
    advisorFn: () => 5.0,
  });
  assert.strictEqual(recHigh.schemaVersion, ADAPTIVE_ASSIST_SCHEMA_VERSION);
  assert.strictEqual(recHigh.recommendedDt, 0.02);
  assert.strictEqual(recHigh.clamped, true);
  assert.strictEqual(recHigh.usedFallback, false);

  const recLow = recommendTimestep({
    state: fig8.state,
    masses: fig8.masses,
    G: fig8.G,
    softeningSq: fig8.softeningSq,
    dtMin: 1e-4,
    dtMax: 0.02,
    baseDt: 0.005,
    advisorFn: () => 1e-9,
  });
  assert.strictEqual(recLow.recommendedDt, 1e-4);
  assert.strictEqual(recLow.clamped, true);
  assert.strictEqual(recLow.usedFallback, false);

  // Fault-injection fallbacks: throw, NaN, Infinity, negative, zero, invalid shape
  const badAdvisors = [
    () => { throw new Error('boom'); },
    () => NaN,
    () => Infinity,
    () => -0.001,
    () => 0,
    () => ({ dt: NaN }),
    () => 'not-a-number',
  ];
  for (const [idx, fn] of badAdvisors.entries()) {
    const res = recommendTimestep({
      state: fig8.state,
      masses: fig8.masses,
      G: fig8.G,
      softeningSq: fig8.softeningSq,
      dtMin: 1e-4,
      dtMax: 0.02,
      baseDt: 0.005,
      fallbackMethod: idx % 2 === 0 ? 'dopri45' : 'stepDoubling',
      advisorFn: fn,
    });
    assert.strictEqual(res.usedFallback, true, `Advisor #${idx} must trigger fallback`);
    assert.strictEqual(res.source, 'authoritative-fallback');
    assert.strictEqual(res.methodLabel, 'reference-numerical');
    assert.strictEqual(res.stateCorrupted, false);
    assert(res.recommendedDt >= 1e-4 && res.recommendedDt <= 0.02);
  }

  // NaN input state, overlapping zero-softening singularity, and inverted bounds
  const nanState = {
    pos: [[NaN, 0, 0], [1, 0, 0], [2, 0, 0]],
    vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
  };
  const nanRes = recommendTimestep({ state: nanState, masses: [1, 1, 1], dtMin: 1e-4, dtMax: 0.02, baseDt: 0.005 });
  assert.strictEqual(nanRes.usedFallback, true);
  assert(nanRes.recommendedDt >= 1e-4 && nanRes.recommendedDt <= 0.02);

  const singState = {
    pos: [[0, 0, 0], [0, 0, 0], [1, 0, 0]],
    vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
  };
  const singRes = recommendTimestep({ state: singState, masses: [1, 1, 1], softeningSq: 0, dtMin: 1e-4, dtMax: 0.02, baseDt: 0.005 });
  assert.strictEqual(singRes.usedFallback, true);

  const invBounds = recommendTimestep({ state: fig8.state, masses: fig8.masses, dtMin: 0.05, dtMax: 0.001, baseDt: 0.01 });
  assert.strictEqual(invBounds.boundsSanitized, true);
  assert(invBounds.recommendedDt >= 0.001 && invBounds.recommendedDt <= 0.05);

  // Confirm caller state was never mutated
  assert.strictEqual(JSON.stringify(fig8.state), fig8Snapshot, 'recommendTimestep must never mutate caller state');

  // Reproducible benchmark helper
  const bench = benchmarkAdaptiveAssist({
    presetKey: 'figureEight',
    duration: 0.4,
    dt: 0.01,
    rtol: 1e-7,
    atol: 1e-7,
  });
  assert.strictEqual(bench.results.length, 3);
  const [rk4, dopri, adv] = bench.results;
  assert.strictEqual(rk4.solverId, 'fixed-rk4');
  assert.strictEqual(dopri.solverId, 'adaptive-dopri45');
  assert.strictEqual(adv.solverId, 'advisor-seeded-dopri45');
  for (const r of bench.results) {
    assert.strictEqual(r.terminationReason, 'completed');
    assert(r.rhsEvaluations > 0);
    assert(Number.isFinite(r.maxAbsEnergyDrift) && r.maxAbsEnergyDrift >= 0);
    assert(Number.isFinite(r.maxAngularMomentumDrift) && r.maxAngularMomentumDrift >= 0);
    assert(Number.isFinite(r.wallTimeMs) && r.wallTimeMs >= 0);
  }
  assert.strictEqual(adv.advisorCalls, 1);
  // Speedup flag must strictly reflect measured evals AND wall time
  const expectedSpeedup = adv.rhsEvaluations < dopri.rhsEvaluations && adv.wallTimeMs < dopri.wallTimeMs;
  assert.strictEqual(bench.comparison.speedupMeasured, expectedSpeedup);

  // Benchmark input validation rejects invalid duration/dt/bounds/tolerances
  assert.throws(() => benchmarkAdaptiveAssist({ presetKey: 'figureEight', duration: 0, dt: 0.01 }), /duration/);
  assert.throws(() => benchmarkAdaptiveAssist({ presetKey: 'figureEight', duration: -1, dt: 0.01 }), /duration/);
  assert.throws(() => benchmarkAdaptiveAssist({ presetKey: 'figureEight', duration: 0.2, dt: NaN }), /dt/);
  assert.throws(() => benchmarkAdaptiveAssist({ presetKey: 'figureEight', duration: 0.2, dt: 0.01, dtMin: 0.05, dtMax: 0.01 }), /bounds/);
  assert.throws(() => benchmarkAdaptiveAssist({ presetKey: 'figureEight', duration: 0.2, dt: 0.01, atol: 0 }), /tolerances/);

  // Faulty advisor inside benchmark must fall back cleanly without failing run
  const benchFault = benchmarkAdaptiveAssist({
    presetKey: 'figureEight',
    duration: 0.2,
    dt: 0.01,
    advisorFn: () => { throw new Error('advisor offline'); },
  });
  assert.strictEqual(benchFault.results[2].terminationReason, 'completed');
  assert.strictEqual(benchFault.results[2].advisorFallbacks, 1);

  console.log('  ✅ PASS: Phase 4 adaptive-assist features, bounds, NaN/throw fallbacks & honest benchmark verified');
}

// ===========================================================================
// PHASE 5: Quantum Research Lab (quantum-lab)
// ===========================================================================
{
  // Unitarity of every allowlisted gate
  for (const g of SUPPORTED_GATES) {
    for (const angle of [0, 0.37, Math.PI / 2, Math.PI, -1.23]) {
      const check = verifyGateUnitarity(g, angle);
      assert.strictEqual(check.ok, true, `Gate ${g}(${angle}) failed unitarity check: ${check.maxDeviation}`);
    }
  }

  // Big-endian bit ordering check: X(0) -> |10> (index 2), then CNOT(0,1) -> |11> (index 3)
  const x0 = simulateCircuit({ numQubits: 2, gates: [{ gate: 'X', target: 0 }] }, { shots: 50, seed: 1 });
  assert(Math.abs(x0.probabilities[2] - 1) < 1e-12, 'X(0) on 2 qubits must map |00> to |10> (index 2)');
  assert.strictEqual(x0.counts['10'], 50);

  const x0Cnot = simulateCircuit(
    { numQubits: 2, gates: [{ gate: 'X', target: 0 }, { gate: 'CNOT', control: 0, target: 1 }] },
    { shots: 50, seed: 1 }
  );
  assert(Math.abs(x0Cnot.probabilities[3] - 1) < 1e-12, 'X(0)->CNOT(0,1) must map |00> to |11> (index 3)');
  assert.strictEqual(x0Cnot.counts['11'], 50);

  // Rotation gate algebraic identity checks: H -> RZ(pi) -> H == X (up to global phase)
  const hz = simulateCircuit(
    { numQubits: 1, gates: [{ gate: 'H', target: 0 }, { gate: 'RZ', target: 0, angle: Math.PI }, { gate: 'H', target: 0 }] },
    { shots: 0, seed: 1 }
  );
  assert(Math.abs(hz.probabilities[1] - 1) < 1e-12, 'H*RZ(pi)*H must flip |0> to |1>');

  const rxPi = simulateCircuit({ numQubits: 1, gates: [{ gate: 'RX', target: 0, angle: Math.PI }] }, { shots: 0, seed: 1 });
  assert(Math.abs(rxPi.probabilities[1] - 1) < 1e-12, 'RX(pi)|0> must have P(1)=1');

  const ryHalf = simulateCircuit({ numQubits: 1, gates: [{ gate: 'RY', target: 0, angle: Math.PI / 2 }] }, { shots: 0, seed: 1 });
  assert(Math.abs(ryHalf.probabilities[0] - 0.5) < 1e-12 && Math.abs(ryHalf.probabilities[1] - 0.5) < 1e-12);

  // Bell state: exact 50/50 |00> and |11>, determinism, zero-advantage labels
  const bell = createBellStateCircuit();
  const b1 = simulateCircuit(bell, { shots: 512, seed: 2026 });
  const b2 = simulateCircuit(bell, { shots: 512, seed: 2026 });
  const b3 = simulateCircuit(bell, { shots: 512, seed: 9999 });
  assert.strictEqual(b1.methodLabel, QUANTUM_METHOD_LABEL);
  assert.strictEqual(b1.hardwareExecuted, false);
  assert.strictEqual(b1.quantumAdvantageClaimed, false);
  assert.strictEqual(b1.unitarityOk, true);
  assert(b1.normError < 1e-12);
  assert(Math.abs(b1.probabilities[0] - 0.5) < 1e-12);
  assert(Math.abs(b1.probabilities[1]) < 1e-12);
  assert(Math.abs(b1.probabilities[2]) < 1e-12);
  assert(Math.abs(b1.probabilities[3] - 0.5) < 1e-12);
  assert.strictEqual((b1.counts['01'] || 0), 0);
  assert.strictEqual((b1.counts['10'] || 0), 0);
  assert.strictEqual(b1.counts['00'] + b1.counts['11'], 512);
  assert.deepStrictEqual(b1.counts, b2.counts, 'Seeded sampling must be strictly deterministic');
  assert.strictEqual(b3.counts['00'] + b3.counts['11'], 512);
  assert.notDeepStrictEqual(b1.counts, b3.counts, 'Distinct seeds should produce distinct Bell shot counts');

  // 4-qubit maximum supported circuit check
  const q4 = simulateCircuit(
    {
      numQubits: MAX_QUBITS,
      gates: [
        { gate: 'H', target: 0 },
        { gate: 'CNOT', control: 0, target: 1 },
        { gate: 'CNOT', control: 1, target: 2 },
        { gate: 'CNOT', control: 2, target: 3 },
      ],
    },
    { shots: 200, seed: 7 }
  );
  assert.strictEqual(q4.unitarityOk, true);
  assert(Math.abs(q4.probabilities[0] - 0.5) < 1e-12);
  assert(Math.abs(q4.probabilities[15] - 0.5) < 1e-12);

  // Strict schema rejection (0 qubits, 5 qubits, CNOT self, NaN angle, bad gate, __proto__)
  assert.strictEqual(validateCircuitSchema({ numQubits: MIN_QUBITS - 1, gates: [] }).ok, false);
  assert.strictEqual(validateCircuitSchema({ numQubits: MAX_QUBITS + 1, gates: [] }).ok, false);
  assert.throws(() => simulateCircuit({ numQubits: 5, gates: [] }), /numQubits/);
  assert.strictEqual(validateCircuitSchema({ numQubits: 2, gates: [{ gate: 'CNOT', control: 0, target: 0 }] }).ok, false);
  assert.strictEqual(validateCircuitSchema({ numQubits: 2, gates: [{ gate: 'RX', target: 0, angle: NaN }] }).ok, false);
  assert.strictEqual(validateCircuitSchema({ numQubits: 2, gates: [{ gate: 'RZ', target: 0, angle: Infinity }] }).ok, false);
  assert.strictEqual(validateCircuitSchema({ numQubits: 2, gates: [{ gate: 'TOFFOLI', target: 0 }] }).ok, false);
  assert.strictEqual(validateCircuitSchema(JSON.parse('{"numQubits":2,"gates":[],"__proto__":{"x":1}}')).ok, false);
  assert.throws(() => simulateCircuit(bell, { shots: 200000 }), /shots/);

  // Circuit visualizer descriptor
  const desc = buildCircuitDescriptor(bell);
  assert.strictEqual(desc.methodLabel, 'quantum-simulation');
  assert.strictEqual(desc.hardwareExecuted, false);
  assert.strictEqual(desc.quantumAdvantageClaimed, false);
  assert.strictEqual(desc.numQubits, 2);
  assert.strictEqual(desc.depth, 2);
  assert.strictEqual(desc.gateTable.length, 2);
  assert(desc.ascii.includes('H') && desc.ascii.includes('●') && desc.ascii.includes('⊕'));

  // Mixed-width ASCII alignment check (H, RX(1.57), CNOT, RZ(-0.50))
  const mixedDesc = buildCircuitDescriptor({
    numQubits: 3,
    gates: [
      { gate: 'H', target: 0 },
      { gate: 'RX', target: 1, angle: Math.PI / 2 },
      { gate: 'CNOT', control: 0, target: 2 },
      { gate: 'RZ', target: 2, angle: -0.5 },
      { gate: 'X', target: 0 },
    ],
  });
  const lineLengths = mixedDesc.ascii.split('\n').map((l) => l.length);
  assert.strictEqual(new Set(lineLengths).size, 1, `ASCII lines must align equally, got lengths ${lineLengths}`);

  // Exact Walsh-Hadamard Pauli-Z phase equivalence check for 2 and 3 qubits
  for (const n of [2, 3]) {
    const dim = 1 << n;
    const costs = Array.from({ length: dim }, (_, i) => ((i * 0.37 + 0.13) % 1.0) * Math.PI);
    const gamma = 0.83;
    const c = buildQaoaCircuit({ numQubits: n, normalizedCosts: costs, gammas: [gamma], betas: [0] });
    const sim = simulateCircuit(c, { shots: 0, seed: 1 });
    const a0 = sim.amplitudes[0];
    const mag0 = Math.hypot(a0.re, a0.im);
    for (let x = 0; x < dim; x++) {
      const ax = sim.amplitudes[x];
      const magx = Math.hypot(ax.re, ax.im);
      const relRe = (ax.re * a0.re + ax.im * a0.im) / (magx * mag0);
      const relIm = (ax.im * a0.re - ax.re * a0.im) / (magx * mag0);
      const dAngle = -gamma * (costs[x] - costs[0]);
      const phaseErr = Math.hypot(relRe - Math.cos(dAngle), relIm - Math.sin(dAngle));
      assert(phaseErr < 1e-12, `QAOA cost phase error at n=${n}, x=${x}: ${phaseErr}`);
    }
  }

  // Scoped 2- and 3-qubit orbital QAOA demo vs exact classical exhaustive baseline
  const qaoa2a = runOrbitalQaoaDemo({ numQubits: 2, presetKey: 'figureEight', layers: 1, maxIterations: 16, shots: 256, seed: 42 });
  const qaoa2b = runOrbitalQaoaDemo({ numQubits: 2, presetKey: 'figureEight', layers: 1, maxIterations: 16, shots: 256, seed: 42 });
  assert.strictEqual(qaoa2a.methodLabel, 'quantum-simulation');
  assert.strictEqual(qaoa2a.baselineMethodLabel, CLASSICAL_BASELINE_LABEL);
  assert.strictEqual(qaoa2a.hardwareExecuted, false);
  assert.strictEqual(qaoa2a.quantumAdvantageClaimed, false);
  assert.strictEqual(qaoa2a.classicalExhaustive.evaluations, 4);
  assert.strictEqual(qaoa2a.quantumSimulation.unitarityOk, true);
  assert.deepStrictEqual(qaoa2a.quantumSimulation.counts, qaoa2b.quantumSimulation.counts);
  assert(qaoa2a.quantumSimulation.expectedCost >= qaoa2a.classicalExhaustive.bestCost - 1e-12);

  const qaoa3 = runOrbitalQaoaDemo({ numQubits: 3, presetKey: 'lagrangeTriangle', layers: 1, maxIterations: 9, shots: 256, seed: 101 });
  assert.strictEqual(qaoa3.searchSpaceSize, 8);
  assert.strictEqual(qaoa3.classicalExhaustive.evaluations, 8);
  assert.strictEqual(qaoa3.quantumSimulation.unitarityOk, true);
  assert.strictEqual(qaoa3.quantumSimulation.methodLabel, 'quantum-simulation');
  assert.strictEqual(qaoa3.quantumSimulation.hardwareExecuted, false);
  assert.strictEqual(qaoa3.quantumSimulation.quantumAdvantageClaimed, false);
  // Confirm compiled circuit strictly uses allowlisted gate set
  for (const g of qaoa3.quantumSimulation.circuitDescriptor.gateTable) {
    assert(SUPPORTED_GATES.includes(g.gate), `Unexpected QAOA gate: ${g.gate}`);
  }
  assert.throws(() => runOrbitalQaoaDemo({ numQubits: 4 }), /2 or 3/);
  assert.throws(() => runOrbitalQaoaDemo({ numQubits: 2, presetKey: 'unknownPreset' }), /Unknown presetKey/);
  const qaoaNonSq = runOrbitalQaoaDemo({ numQubits: 2, presetKey: 'figureEight', maxIterations: 6, shots: 64, seed: 1 });
  assert.strictEqual(qaoaNonSq.quantumSimulation.evaluations, 6, 'Non-square maxIterations should use its budget');

  console.log('  ✅ PASS: Phase 5 quantum-lab unitarity, Bell state, bit order, determinism, visualizer & orbital QAOA verified');
}

// ===========================================================================
// PHASE 6: JARVIS Research Workflows & Exact Artifact Parity
// ===========================================================================
{
  // Verify exact parity between phase2BaselineSummary.js and docs/benchmarks/phase2-neural-baseline.json
  const rawReport = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'docs/benchmarks/phase2-neural-baseline.json'), 'utf8')
  );
  assert.strictEqual(PHASE2_BASELINE_SUMMARY.reportId, rawReport.reportId);
  assert.strictEqual(PHASE2_BASELINE_SUMMARY.canonicalChecksum, rawReport.dataset.canonicalChecksum);
  assert.strictEqual(PHASE2_BASELINE_SUMMARY.fileSha256, rawReport.dataset.fileSha256);
  assert.strictEqual(PHASE2_BASELINE_SUMMARY.scientificClaims.mlReplacesReferenceSolver, false);
  assert.strictEqual(PHASE2_BASELINE_SUMMARY.models.length, rawReport.models.length);
  for (let i = 0; i < rawReport.models.length; i++) {
    assert.strictEqual(PHASE2_BASELINE_SUMMARY.models[i].id, rawReport.models[i].id);
    assert.strictEqual(
      PHASE2_BASELINE_SUMMARY.models[i].metrics.test.positionRmse,
      rawReport.models[i].metrics.test.positionRmse
    );
    assert.strictEqual(
      PHASE2_BASELINE_SUMMARY.models[i].metrics.ood.positionRmse,
      rawReport.models[i].metrics.ood.positionRmse
    );
  }

  // Verify TOOL_CATALOG.md matches live listTools().length
  const toolCatalog = fs.readFileSync(path.join(ROOT, 'docs/agent-control/TOOL_CATALOG.md'), 'utf8');
  const countMatch = toolCatalog.match(/\*\*Total Allowlisted Tools:\*\*\s*(\d+)/);
  assert(countMatch, 'TOOL_CATALOG.md must declare Total Allowlisted Tools');
  assert.strictEqual(Number(countMatch[1]), listTools().length, 'TOOL_CATALOG.md tool count must match listTools().length');

  // Strict schema rejection on new tools
  assert.strictEqual(validateToolCall('get_neural_baseline_summary', { split: 'invalid' }).ok, false);
  assert.strictEqual(validateToolCall('run_quantum_sim_demo', { numQubits: 5 }).ok, false);
  assert.strictEqual(validateToolCall('run_quantum_sim_demo', { maxIterations: 999 }).ok, false);
  assert.strictEqual(validateToolCall('run_chaos_perturbation_check', { duration: 100 }).ok, false);

  // Mock adapter for JARVIS runtime testing
  const mockBodies = [
    { mass: 1, pos: [-0.97, 0.24, 0], vel: [0.46, 0.43, 0] },
    { mass: 1, pos: [0.97, -0.24, 0], vel: [0.46, 0.43, 0] },
    { mass: 1, pos: [0, 0, 0], vel: [-0.93, -0.86, 0] },
  ];
  const adapter = {
    getSnapshot: () => ({
      schemaVersion: 1,
      revision: 10,
      route: '/app',
      simulation: {
        presetKey: 'figureEight',
        running: false,
        simTime: 0,
        G: 1,
        softeningSq: 0,
        dt: 0.006,
        dtMin: 0.0005,
        dtMax: 0.02,
        adaptiveMethod: 'dopri45',
      },
      layout: {},
      visualization: {},
    }),
    getBodyState: (i) => ({ ...mockBodies[i], speed: Math.hypot(...mockBodies[i].vel) }),
  };

  const runtime = createAgentRuntime({ adapter });
  runtime.setMode(EXECUTION_MODES.OBSERVE);

  // Read-only tools must work even in OBSERVE mode
  const neuralRes = await runtime.executeDirectTool('get_neural_baseline_summary', { split: 'test' });
  assert.strictEqual(neuralRes.status, 'success');
  assert.strictEqual(neuralRes.executed[0].result.scientificClaims.mlReplacesReferenceSolver, false);

  const adaptRes = await runtime.executeDirectTool('recommend_adaptive_timestep', { dtMin: 0.0005, dtMax: 0.02 });
  assert.strictEqual(adaptRes.status, 'success');
  assert(adaptRes.executed[0].result.recommendedDt >= 0.0005 && adaptRes.executed[0].result.recommendedDt <= 0.02);

  // High-risk research tools must ALWAYS require confirmation, even in FAST mode
  runtime.setMode(EXECUTION_MODES.FAST);

  // Direct calls must also refuse unconfirmed high-risk execution
  const chaosDirect = await runtime.executeDirectTool('run_chaos_perturbation_check', {
    presetKey: 'figureEight',
    method: 'benettin_renormalized',
    integrator: 'dopri45',
    duration: 0.2,
    dt: 0.02,
    seed: 1337,
  });
  assert.strictEqual(chaosDirect.status, 'needs_confirmation');

  // Workflow runSteps creates a bound confirmation record for execution + verification
  const chaosPending = await runtime.runSteps(
    [{
      tool: 'run_chaos_perturbation_check',
      arguments: {
        presetKey: 'figureEight',
        method: 'benettin_renormalized',
        integrator: 'dopri45',
        duration: 0.2,
        dt: 0.02,
        seed: 1337,
      },
    }],
    { label: 'Chaos perturbation check' }
  );
  assert.strictEqual(chaosPending.status, 'needs_confirmation');
  assert.ok(chaosPending.confirmationId);
  const chaosDone = await runtime.confirmPending(chaosPending.confirmationId);
  assert.strictEqual(chaosDone.status, 'success');
  assert.strictEqual(chaosDone.executed[0].result.methodLabel, 'reference-numerical');
  assert.strictEqual(chaosDone.executed[0].result.isMathematicalProof, false);

  const qDirect = await runtime.executeDirectTool('run_quantum_sim_demo', {
    mode: 'orbital_qaoa',
    numQubits: 2,
    layers: 1,
    maxIterations: 4,
    shots: 128,
    seed: 42,
  });
  assert.strictEqual(qDirect.status, 'needs_confirmation');

  const qPending = await runtime.runSteps(
    [{
      tool: 'run_quantum_sim_demo',
      arguments: {
        mode: 'orbital_qaoa',
        numQubits: 2,
        layers: 1,
        maxIterations: 4,
        shots: 128,
        seed: 42,
      },
    }],
    { label: 'Quantum orbital QAOA demo' }
  );
  assert.strictEqual(qPending.status, 'needs_confirmation');
  assert.ok(qPending.confirmationId);
  const qDone = await runtime.confirmPending(qPending.confirmationId);
  assert.strictEqual(qDone.status, 'success');
  assert.strictEqual(qDone.executed[0].result.methodLabel, 'quantum-simulation');
  assert.strictEqual(qDone.executed[0].result.hardwareExecuted, false);
  assert.strictEqual(qDone.executed[0].result.quantumAdvantageClaimed, false);

  const bellPending = await runtime.runSteps(
    [{
      tool: 'run_quantum_sim_demo',
      arguments: {
        mode: 'bell',
        numQubits: 2,
        shots: 64,
        seed: 9,
      },
    }],
    { label: 'Quantum Bell demo' }
  );
  assert.strictEqual(bellPending.status, 'needs_confirmation');
  assert.ok(bellPending.confirmationId);
  const bellDone = await runtime.confirmPending(bellPending.confirmationId);
  assert.strictEqual(bellDone.status, 'success');
  assert.strictEqual(bellDone.executed[0].result.methodLabel, 'quantum-simulation');
  assert.strictEqual(bellDone.executed[0].result.unitarityOk, true);

  // Confirm step-budget and qubit-cap enforcement after confirmation
  const badBudget = await runtime.runSteps(
    [{
      tool: 'run_chaos_perturbation_check',
      arguments: { duration: 2.0, dt: 0.003999 },
    }],
    { label: 'Over-budget chaos check' }
  );
  const badBudgetRes = await runtime.confirmPending(badBudget.confirmationId);
  assert.strictEqual(badBudgetRes.status, 'failed');

  const badBell = await runtime.runSteps(
    [{
      tool: 'run_quantum_sim_demo',
      arguments: { mode: 'bell', numQubits: 4 },
    }],
    { label: 'Out-of-scope Bell qubits' }
  );
  const badBellRes = await runtime.confirmPending(badBell.confirmationId);
  assert.strictEqual(badBellRes.status, 'failed');

  // Real createAppAdapter integration test verifying G, softeningSq & unitSystem propagation
  const sej = PRESETS.sunEarthJupiter();
  const realAdapter = createAppAdapter({
    getSim: () => ({
      presetKey: 'sunEarthJupiter',
      G: sej.G,
      softeningSq: sej.softeningSq,
      unitSystem: sej.unitSystem,
      state: sej.state,
      masses: sej.masses,
      dt: 0.002,
      dtMin: 0.0005,
      dtMax: 0.02,
      adaptiveMethod: 'dopri45',
    }),
    getUi: () => ({}),
  });
  const realRuntime = createAgentRuntime({ adapter: realAdapter });
  realRuntime.setMode(EXECUTION_MODES.OBSERVE);
  const sejRec = await realRuntime.executeDirectTool('recommend_adaptive_timestep', { fallbackMethod: 'dopri45' });
  assert.strictEqual(sejRec.status, 'success');
  const sejRes = sejRec.executed[0].result;
  assert.strictEqual(sejRes.difficulty.features.softeningSq, 0);
  assert.strictEqual(sejRes.difficulty.features.characteristicScales.unitKey, 'astronomical');
  const trueAccs = computeAccelerations(sej.state.pos, sej.masses, sej.G, sej.softeningSq);
  const trueMaxAcc = Math.max(...trueAccs.map((a) => Math.hypot(a[0], a[1], a[2])));
  assert(
    Math.abs(sejRes.difficulty.features.maxAcceleration - trueMaxAcc) / trueMaxAcc < 1e-12,
    `Expected maxAcceleration=${trueMaxAcc}, got ${sejRes.difficulty.features.maxAcceleration}`
  );
  realRuntime.dispose();

  const badQaoa = await runtime.runSteps(
    [{
      tool: 'run_quantum_sim_demo',
      arguments: { mode: 'orbital_qaoa', numQubits: 4 },
    }],
    { label: 'Out-of-scope QAOA' }
  );
  const badQaoaRes = await runtime.confirmPending(badQaoa.confirmationId);
  assert.strictEqual(badQaoaRes.status, 'failed');

  // Asset isolation check (LandingPage, KnowledgePage, index.html stay lean)
  for (const rel of ['index.html', 'src/pages/LandingPage.jsx', 'src/pages/KnowledgePage.jsx']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert(!src.includes('quantum-lab'), `${rel} must not import quantum-lab`);
    assert(!src.includes('adaptive-assist'), `${rel} must not import adaptive-assist`);
    assert(!src.includes('chaos-lab'), `${rel} must not import chaos-lab`);
    assert(!/from\s+['"]three['"]/.test(src), `${rel} must not import three`);
    assert(!/from\s+['"]katex['"]/.test(src), `${rel} must not import katex`);
    assert(!src.includes('.glb'), `${rel} must not preload .glb`);
  }

  runtime.dispose();
  console.log(`  ✅ PASS: Phase 6 JARVIS tools (${listTools().length} total), parity, confirmation gating & asset isolation verified`);
}

console.log('\n🎉 All Hybrid Intelligence tests (Phases 4, 5 & 6) passed!\n');
