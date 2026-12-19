/**
 * Phase 3 Chaos Intelligence & Phase 2 Neural Lab JS Contract Test Suite
 *
 * Covers:
 * - Deterministic perturbation generation with explicit computed { LStar, TStar }
 * - Nondimensional scaling verification on astronomical AU/yr system (L* != 1, T* != 1)
 * - Unrenormalized finite-time divergence vs Benettin-renormalized FTLE vs variational tangent
 * - Finite-time Lyapunov dt-halving convergence check & non-proof disclaimers
 * - Honest handling of singular / non-finite / cancelled / unknown runs
 * - Bounded parameter-space chaos map reproducibility, progress, cancellation, CSV formula safety
 * - Interpretable logistic outcome classifier (heuristic labels, never overwrites reference, skips failures)
 * - Phase 2 JS Neural Lab report schema validation against committed benchmark JSON + selector helpers
 * - Optional companion raw-file SHA-256 verification in datasetValidator.js
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHAOS_SCHEMA_VERSION,
  CHAOS_LIMITS,
  validateChaosExperimentConfig,
  validateChaosMapConfig,
  deriveCharacteristicScales,
  generateSeededPerturbation,
  runPerturbationExperiment,
  runLyapunovConvergenceCheck,
  generateChaosMap,
  chaosMapToCSV,
  classifyChaosOutcome,
  fitLogisticOutcomeModel,
  evaluateOutcomeClassifier,
  CLASSIFIER_METHOD_LABEL,
} from '../src/features/chaos-lab/index.js';
import {
  parseAndValidateNeuralReportJSON,
  validateNeuralBenchmarkReport,
  buildComparisonTable,
  getHorizonCurveData,
  summarizeBestByMetric,
  formatMethodBadge,
} from '../src/features/neural-lab/index.js';
import { validateDatasetJSON } from '../src/features/experiments/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Starting Chaos Intelligence & Neural Lab Contract Test Suite...\n');

// ---------------------------------------------------------------------------
// 1. Determinism & explicit { LStar, TStar } scaling (normalized & astronomical)
// ---------------------------------------------------------------------------
{
  const r1 = runPerturbationExperiment({
    presetKey: 'figureEight',
    method: 'benettin_renormalized',
    integrator: 'dopri45',
    dt: 0.02,
    duration: 0.6,
    seed: 2026,
    perturbationMagnitude: 1e-6,
    renormEvery: 10,
  });
  const r2 = runPerturbationExperiment({
    presetKey: 'figureEight',
    method: 'benettin_renormalized',
    integrator: 'dopri45',
    dt: 0.02,
    duration: 0.6,
    seed: 2026,
    perturbationMagnitude: 1e-6,
    renormEvery: 10,
  });
  assert.strictEqual(r1.schemaVersion, CHAOS_SCHEMA_VERSION);
  assert.strictEqual(r1.terminationReason, 'completed');
  assert.strictEqual(r1.methodLabel, 'reference-numerical');
  assert.strictEqual(r1.metricType, 'finite-time-lyapunov-estimate');
  assert.strictEqual(r1.isMathematicalProof, false);
  assert.strictEqual(r1.metrics.finiteTimeLyapunovEstimate, r2.metrics.finiteTimeLyapunovEstimate);
  assert.strictEqual(r1.metrics.maxAbsRelEnergyError, r2.metrics.maxAbsRelEnergyError);
  assert(Number.isFinite(r1.metrics.finiteTimeLyapunovEstimate));
  assert(r1.characteristicScales.LStar > 0 && r1.characteristicScales.LStar !== 1);
  assert(r1.characteristicScales.TStar > 0 && r1.characteristicScales.TStar !== 1);
  assert(Math.abs(r1.metrics.initialPhaseSep - 1e-6) < 1e-11, 'initial dimensionless separation must match magnitude');
  assert(r1.metrics.maxAbsRelEnergyError < 1e-5, `figureEight DOPRI45 rel energy drift too high: ${r1.metrics.maxAbsRelEnergyError}`);
  assert(r1.metrics.maxAngularMomentumDrift < 1e-5);

  // Astronomical AU/yr scale verification (must NOT hardcode L*=1, T*=1)
  const astro = runPerturbationExperiment({
    presetKey: 'sunEarthJupiter',
    method: 'twin_perturbation',
    integrator: 'yoshida4',
    dt: 0.005,
    duration: 0.2,
    seed: 77,
    perturbationMagnitude: 1e-6,
  });
  assert.strictEqual(astro.terminationReason, 'completed');
  assert.strictEqual(astro.metricType, 'finite-time-divergence');
  assert(astro.characteristicScales.LStar > 2.0, `Expected astronomical L* > 2 AU, got ${astro.characteristicScales.LStar}`);
  assert(astro.characteristicScales.TStar > 0.5 && astro.characteristicScales.TStar !== 1.0);
  assert(Math.abs(astro.metrics.initialPhaseSep - 1e-6) < 1e-11);
  assert(astro.metrics.maxAbsRelEnergyError < 1e-7);

  // Different seed must produce different perturbation vector
  const pA = generateSeededPerturbation(
    { pos: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], vel: [[0, 0, 0], [0, 1, 0], [-1, 0, 0]] },
    1e-5,
    1,
    { LStar: 2.0, TStar: 0.5 }
  );
  const pB = generateSeededPerturbation(
    { pos: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], vel: [[0, 0, 0], [0, 1, 0], [-1, 0, 0]] },
    1e-5,
    2,
    { LStar: 2.0, TStar: 0.5 }
  );
  assert.notDeepStrictEqual(pA.delta.pos, pB.delta.pos);
  assert(Math.abs(pA.initialPhaseSep - 1e-5) < 1e-11);
  assert.throws(() => generateSeededPerturbation({ pos: [[0, 0, 0]], vel: [[0, 0, 0]] }, 1e-5, 1, null));

  console.log('  ✅ PASS: Deterministic perturbations & explicit { LStar, TStar } scaling verified (normalized & AU/yr)');
}

// ---------------------------------------------------------------------------
// 2. Variational tangent method & finite-time convergence check
// ---------------------------------------------------------------------------
{
  const varRun = runPerturbationExperiment({
    presetKey: 'lagrangeTriangle',
    method: 'variational_tangent',
    dt: 0.01,
    duration: 0.5,
    seed: 99,
    renormEvery: 10,
  });
  assert.strictEqual(varRun.terminationReason, 'completed');
  assert.strictEqual(varRun.metricType, 'finite-time-variational-lyapunov');
  assert.strictEqual(varRun.isMathematicalProof, false);
  assert(Number.isFinite(varRun.metrics.finiteTimeLyapunovEstimate));

  const conv = runLyapunovConvergenceCheck({
    presetKey: 'figureEight',
    method: 'benettin_renormalized',
    integrator: 'rk4',
    dt: 0.02,
    duration: 0.6,
    seed: 42,
    renormEvery: 10,
  });
  assert.strictEqual(conv.isMathematicalProof, false);
  assert(['consistent_within_tolerance', 'diverged_across_dt'].includes(conv.convergenceStatus));
  assert(Number.isFinite(conv.absDiff));
  assert(conv.absDiff < 0.05, `Expected RK4 coarse/fine FTLE agreement on smooth figureEight, got ${conv.absDiff}`);

  // Variational tangent must monitor mid-trajectory close encounters, drift, and preserve replayable config
  const closeMidCfg = {
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 0.01,
    initialState: {
      pos: [[-0.5, 0, 0], [0.5, 0, 0], [0, 3.0, 0]],
      vel: [[1.0, 0.2, 0], [-1.0, -0.2, 0], [0, 0, 0]],
    },
    dt: 0.005,
    duration: 1.2,
    seed: 1,
    renormEvery: 10,
    closeEncounterFactor: 0.5,
  };
  const varClose = runPerturbationExperiment({ ...closeMidCfg, method: 'variational_tangent' });
  assert.strictEqual(varClose.terminationReason, 'completed');
  assert.strictEqual(varClose.metrics.closeEncounterObserved, true);
  assert(varClose.metrics.minPairDistance < 0.2);
  assert.strictEqual(varClose.referenceOutcome, 'close_encounter');
  assert.strictEqual(validateChaosExperimentConfig(varClose.config).ok, true);
  assert.strictEqual(varClose.config.effectiveIntegrator, 'variational_rk4');

  console.log('  ✅ PASS: Variational tangent FTLE & dt-halving convergence check verified');
}

// ---------------------------------------------------------------------------
// 3. Honest failure, singularity, non-finite, and AbortSignal cancellation states
// ---------------------------------------------------------------------------
{
  const sing = runPerturbationExperiment({
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 0,
    initialState: {
      pos: [[0, 0, 0], [0, 0, 0], [1, 0, 0]],
      vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
    },
    duration: 0.5,
    dt: 0.01,
    seed: 1,
  });
  assert.strictEqual(sing.terminationReason, 'singularity');
  assert.strictEqual(sing.referenceOutcome, 'collision_or_singularity');
  assert.strictEqual(sing.metrics, null);

  // Bad non-finite state & invalid solver/threshold fields caught cleanly
  const badCheck = validateChaosExperimentConfig({
    seed: 1,
    duration: 1,
    dt: 0.01,
    integrator: 'bogus_integrator',
    renormEvery: 0,
    dtMin: 1,
    dtMax: 0.01,
    rtol: -1,
    closeEncounterFactor: -5,
    energyFailThreshold: -1,
    initialState: { pos: [[NaN, 0, 0], [1, 0, 0], [0, 1, 0]], vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] },
  });
  assert.strictEqual(badCheck.ok, false);
  assert(badCheck.errors.some((e) => e.includes('integrator')));
  assert(badCheck.errors.some((e) => e.includes('renormEvery')));
  assert(badCheck.errors.some((e) => e.includes('dtMin')));
  assert(badCheck.errors.some((e) => e.includes('rtol')));
  assert(badCheck.errors.some((e) => e.includes('closeEncounterFactor')));
  assert(badCheck.errors.some((e) => e.includes('energyFailThreshold')));

  // Collision run must return null Lyapunov estimate and be excluded by classifier
  const colRun = runPerturbationExperiment({
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 0.0001,
    initialState: {
      pos: [[-0.5, 0, 0], [0.5, 0, 0], [0, 5.0, 0]],
      vel: [[0.5, 0, 0], [-0.5, 0, 0], [0, 0, 0]],
    },
    dt: 0.01,
    duration: 2.0,
    seed: 1,
    integrator: 'rk4',
    collisionFactor: 0.2,
  });
  assert.strictEqual(colRun.terminationReason, 'collision');
  assert.strictEqual(colRun.referenceOutcome, 'collision_or_singularity');
  assert.strictEqual(colRun.metrics.finiteTimeLyapunovEstimate, null);
  assert.strictEqual(classifyChaosOutcome(colRun).predictedLabel, 'unknown_or_failed');

  // AbortSignal cancellation yields honest 'cancelled' / 'unknown' state with consistent shape
  const ac = new AbortController();
  ac.abort();
  const aborted = runPerturbationExperiment(
    { presetKey: 'figureEight', duration: 0.5, dt: 0.01, seed: 5 },
    { signal: ac.signal }
  );
  assert.strictEqual(aborted.terminationReason, 'cancelled');
  assert.strictEqual(aborted.referenceOutcome, 'unknown');
  assert.strictEqual(aborted.metrics.finiteTimeLyapunovEstimate, null);

  const acVar = new AbortController();
  acVar.abort();
  const abortedVar = runPerturbationExperiment(
    { presetKey: 'figureEight', method: 'variational_tangent', duration: 0.5, dt: 0.01, seed: 5 },
    { signal: acVar.signal }
  );
  assert.strictEqual(abortedVar.terminationReason, 'cancelled');
  assert.strictEqual(abortedVar.referenceOutcome, 'unknown');
  assert(abortedVar.config && typeof abortedVar.disclaimer === 'string' && abortedVar.characteristicScales.MStar > 0);

  console.log('  ✅ PASS: Singularity, invalid non-finite input, and AbortSignal unknown states handled honestly');
}

// ---------------------------------------------------------------------------
// 4. Parameter-space chaos map reproducibility, budgets, cancellation, CSV safety
// ---------------------------------------------------------------------------
{
  // Reject unbounded grid budgets
  const overBudget = validateChaosMapConfig({
    seed: 10,
    xAxis: { param: 'massRatio', min: 0.5, max: 2.0, steps: CHAOS_LIMITS.MAX_GRID_AXIS },
    yAxis: { param: 'velocityScale', min: 0.8, max: 1.2, steps: CHAOS_LIMITS.MAX_GRID_AXIS },
  });
  assert.strictEqual(overBudget.ok, false);
  assert(overBudget.errors.some((e) => e.includes('budget')));

  // Reject identical axes & invalid axis domains
  const dupAxes = validateChaosMapConfig({
    seed: 10,
    xAxis: { param: 'massRatio', min: 0.5, max: 2.0, steps: 2 },
    yAxis: { param: 'massRatio', min: 0.5, max: 2.0, steps: 2 },
  });
  assert.strictEqual(dupAxes.ok, false);
  const badDomain = validateChaosMapConfig({
    seed: 10,
    xAxis: { param: 'massRatio', min: -1, max: 2.0, steps: 2 },
    yAxis: { param: 'perturbationMagnitude', min: 1e-20, max: 1e-6, steps: 2 },
  });
  assert.strictEqual(badDomain.ok, false);
  assert(badDomain.errors.some((e) => e.includes('massRatio')));
  assert(badDomain.errors.some((e) => e.includes('perturbationMagnitude')));

  // Non-default solver/threshold overrides must be applied and preserved in reproductionSpec
  const overrideCfg = {
    mapId: 'override_grid_1x1',
    presetKey: 'chaos',
    seed: 42,
    method: 'benettin_renormalized',
    integrator: 'dopri45',
    dt: 0.02,
    duration: 0.4,
    renormEvery: 5,
    rtol: 1e-4,
    atolPosition: 1e-4,
    atolVelocity: 1e-4,
    dtMin: 1e-4,
    dtMax: 0.02,
    closeEncounterFactor: 0.99,
    escapeFactor: 1.5,
    collisionFactor: 0.5,
    energyFailThreshold: 1e-12,
    xAxis: { param: 'velocityScale', min: 1.0, max: 1.0, steps: 1 },
    yAxis: { param: 'separationScale', min: 1.0, max: 1.0, steps: 1 },
  };
  const overrideMap = generateChaosMap(overrideCfg);
  const oCell = overrideMap.cells[0];
  const oDirect = runPerturbationExperiment({
    ...overrideCfg,
    experimentId: oCell.cellId,
    seed: oCell.seed,
    recordSeries: false,
  });
  assert.strictEqual(oCell.referenceOutcome, oDirect.referenceOutcome);
  assert.strictEqual(oCell.reproductionSpec.energyFailThreshold, 1e-12);
  assert.strictEqual(oCell.reproductionSpec.rtol, 1e-4);
  assert.strictEqual(oCell.reproductionSpec.closeEncounterFactor, 0.99);
  assert.strictEqual(
    runPerturbationExperiment({ ...oCell.reproductionSpec, recordSeries: false }).referenceOutcome,
    oCell.referenceOutcome
  );

  let progressEvents = 0;
  const mapCfg = {
    mapId: 'test_grid_3x2',
    presetKey: 'chaos',
    seed: 123,
    method: 'benettin_renormalized',
    integrator: 'dopri45',
    dt: 0.02,
    duration: 0.4,
    renormEvery: 10,
    xAxis: { param: 'velocityScale', min: 0.8, max: 1.2, steps: 3 },
    yAxis: { param: 'separationScale', min: 0.9, max: 1.1, steps: 2 },
  };
  const map1 = generateChaosMap(mapCfg, {
    onProgress: () => { progressEvents++; },
  });
  const map2 = generateChaosMap(mapCfg);
  assert.strictEqual(progressEvents, 6);
  assert.strictEqual(map1.summary.completedCells, 6);
  assert.strictEqual(map1.summary.cancelled, false);
  assert.strictEqual(map1.isMathematicalProof, false);
  assert.strictEqual(map1.cells[0].lyapunovEstimate, map2.cells[0].lyapunovEstimate);

  // Single-cell reproduction matches map cell identically
  const cell0 = map1.cells[0];
  const replay = runPerturbationExperiment({ ...cell0.reproductionSpec, recordSeries: false });
  assert.strictEqual(replay.metrics.finiteTimeLyapunovEstimate, cell0.lyapunovEstimate);
  assert.strictEqual(replay.referenceOutcome, cell0.referenceOutcome);

  // Strict JSON-safe serialization (no NaN/Infinity)
  const serialized = JSON.stringify(map1);
  assert(!serialized.includes('NaN') && !serialized.includes('Infinity'));

  // CSV export includes headers + rows + neutralizes formula injection
  const csv = chaosMapToCSV(map1);
  const lines = csv.trim().split('\n');
  assert.strictEqual(lines.length, 7);
  assert(lines[0].includes('velocityScale,separationScale'));
  const poisonedMap = {
    ...map1,
    cells: [{ ...cell0, cellId: '=CMD|calc!A0' }],
  };
  const safeCsv = chaosMapToCSV(poisonedMap);
  assert(safeCsv.includes("'=CMD|calc!A0"), 'CSV formula injection must be neutralized');

  // Cancellation mid-map
  const acMap = new AbortController();
  const partial = generateChaosMap(mapCfg, {
    signal: acMap.signal,
    onProgress: (ev) => {
      if (ev.completed === 2) acMap.abort();
    },
  });
  assert.strictEqual(partial.summary.cancelled, true);
  assert.strictEqual(partial.summary.completedCells, 2);

  console.log('  ✅ PASS: Chaos map reproducibility, cell replay, budgets, cancellation, and CSV safety verified');
}

// ---------------------------------------------------------------------------
// 5. Interpretable logistic outcome classifier (heuristic only, never overwrites ref)
// ---------------------------------------------------------------------------
{
  const boundRun = runPerturbationExperiment({
    presetKey: 'lagrangeTriangle',
    duration: 0.6,
    dt: 0.02,
    seed: 11,
    renormEvery: 10,
  });
  const chaosRun = runPerturbationExperiment({
    presetKey: 'chaos',
    duration: 1.0,
    dt: 0.02,
    seed: 12,
    renormEvery: 10,
  });
  const failRun = runPerturbationExperiment({
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 0,
    initialState: {
      pos: [[0, 0, 0], [0, 0, 0], [1, 0, 0]],
      vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
    },
    duration: 0.2,
    dt: 0.01,
    seed: 13,
  });

  const model = fitLogisticOutcomeModel([boundRun, chaosRun, failRun], { epochs: 150 });
  assert.strictEqual(model.fittedSampleCount, 2, 'Classifier must skip failed singularity sample');
  assert.strictEqual(model.skippedSampleCount, 1);

  const predFail = classifyChaosOutcome(failRun, model);
  assert.strictEqual(predFail.methodLabel, CLASSIFIER_METHOD_LABEL);
  assert.strictEqual(predFail.isMathematicalProof, false);
  assert.strictEqual(predFail.predictedLabel, 'unknown_or_failed');
  assert.strictEqual(predFail.referenceOutcome, 'collision_or_singularity');

  const evalRes = evaluateOutcomeClassifier([boundRun, chaosRun, failRun], model);
  assert.strictEqual(evalRes.isMathematicalProof, false);
  assert.strictEqual(evalRes.unknownOrFailedCount, 1);
  assert.strictEqual(evalRes.evaluatedCount, 2);
  assert(evalRes.agreementRate !== null && evalRes.agreementRate >= 0 && evalRes.agreementRate <= 1);
  // Original referenceOutcome must remain untouched
  assert.strictEqual(failRun.referenceOutcome, 'collision_or_singularity');

  console.log('  ✅ PASS: Logistic heuristic classifier preserves reference labels & reports failures separately');
}

// ---------------------------------------------------------------------------
// 6. Phase 2 Neural Lab JS report schema & comparison selector contract
// ---------------------------------------------------------------------------
{
  const reportPath = path.join(ROOT, 'docs', 'benchmarks', 'phase2-neural-baseline.json');
  const reportJson = fs.readFileSync(reportPath, 'utf8');
  const parsed = parseAndValidateNeuralReportJSON(reportJson);
  assert.strictEqual(parsed.ok, true, `Phase 2 report validation failed: ${parsed.errors.join('; ')}`);

  const table = buildComparisonTable(parsed.report, { split: 'test', sortBy: 'positionRmse' });
  assert.strictEqual(table.rows.length, 5);
  assert.strictEqual(table.rows[0].id, 'classical-rk4-ref');
  assert.strictEqual(formatMethodBadge(table.rows[0]).display, 'Reference Solver');
  assert.strictEqual(formatMethodBadge(table.rows.find((r) => r.id === 'windowed-seq-mlp-v1')).display, 'ML Prediction');

  const curves = getHorizonCurveData(parsed.report, { split: 'ood', metric: 'positionRmse' });
  assert.strictEqual(curves.length, 5);
  assert.strictEqual(curves[0].points.length, 3);

  const summary = summarizeBestByMetric(parsed.report, { split: 'test' });
  assert.strictEqual(summary.positionRmse.beatsReference, false);
  assert.strictEqual(summary.velocityRmse.beatsReference, false);

  // Reject tampered claim saying ML replaces reference solver
  const badReport = structuredClone(parsed.report);
  badReport.scientificClaims.mlReplacesReferenceSolver = true;
  assert.strictEqual(validateNeuralBenchmarkReport(badReport).ok, false);

  // Reject negative MAE / relEnergyDrift / horizonCurve RMSE / excludedFailureCount
  const badMetricsReport = structuredClone(parsed.report);
  badMetricsReport.models[0].metrics.test.positionMae = -1;
  badMetricsReport.models[0].metrics.test.relEnergyDriftMax = -5;
  badMetricsReport.models[0].metrics.test.horizonCurve[0].positionRmse = -0.1;
  badMetricsReport.dataset.excludedFailureCount = -2;
  const badMetricsRes = validateNeuralBenchmarkReport(badMetricsReport);
  assert.strictEqual(badMetricsRes.ok, false);
  assert(badMetricsRes.errors.some((e) => e.includes('positionMae')));
  assert(badMetricsRes.errors.some((e) => e.includes('relEnergyDriftMax')));
  assert(badMetricsRes.errors.some((e) => e.includes('horizonCurve')));
  assert(badMetricsRes.errors.some((e) => e.includes('excludedFailureCount')));

  // Reject prototype pollution
  assert.strictEqual(parseAndValidateNeuralReportJSON('{"__proto__":{}}').ok, false);

  // Verify optional companion raw-file SHA-256 check in datasetValidator.js
  const samplePath = path.join(ROOT, 'docs', 'datasets', 'sample-three-body-v1.json');
  const sampleJson = fs.readFileSync(samplePath, 'utf8');
  const fileShaOk = await validateDatasetJSON(sampleJson, {
    verifyChecksum: true,
    expectedFileSha256: parsed.report.dataset.fileSha256,
  });
  assert.strictEqual(fileShaOk.ok, true);
  assert.strictEqual(fileShaOk.checksumVerified, true);
  assert.strictEqual(fileShaOk.fileSha256Verified, true);

  const fileShaBad = await validateDatasetJSON(sampleJson, {
    verifyChecksum: true,
    expectedFileSha256: '0'.repeat(64),
  });
  assert.strictEqual(fileShaBad.ok, false);
  assert.strictEqual(fileShaBad.fileSha256Verified, false);

  console.log('  ✅ PASS: Neural Lab JS schema/selector & companion raw-file SHA-256 check verified');
}

console.log('\n🎉 All Chaos Intelligence & Neural Lab contract tests PASSED!');
