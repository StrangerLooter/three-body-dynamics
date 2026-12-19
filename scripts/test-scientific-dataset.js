/**
 * Phase 1 Scientific Dataset & Baseline Regression Test Suite
 *
 * Covers:
 * - §2.4 baseline regression gaps (per-integrator |ΔE| & |ΔL| bounds across all 6
 *   integrators, reset sanity check, runtime preset-switch validity, NaN/singularity
 *   guarding, deepened export round-trip & sanitization checks)
 * - Phase 1 scientific dataset requirements (determinism, softeningSq convention,
 *   explicit stepPolicy & characteristicScales, schema rejection, grouped-split
 *   non-leakage, failure-trajectory labeling, SHA-256 checksum verification,
 *   AbortSignal cancellation, sample fixture validation)
 * - Fixed `api/models.js` import path smoke test
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRESETS,
  SOFTENING_SQ,
  advanceSimulationFrame,
  computeAccelerations,
  computeEnergy,
  computeMomentum,
  computeAngularMomentum,
  runIntegratorComparison,
} from '../src/physics/index.js';
import {
  buildExportCSV,
  buildExperimentJSON,
  parseAndValidateExperimentJSON,
  sanitizeCsvCell,
  EXPERIMENT_SCHEMA_VERSION,
} from '../src/services/exportService.js';
import { EXPORT_KEYS, makeEmptyHistory } from '../src/constants/exportKeys.js';
import {
  DATASET_SCHEMA_VERSION,
  SOFTENING_CONVENTION,
  generateTrajectory,
  generateDataset,
  validateTrajectory,
  validateExperimentConfig,
  validateDataset,
  validateDatasetJSON,
  assignGroupedSplits,
  validateGroupedSplit,
  assertNoSplitLeakage,
  utf8ByteLength,
} from '../src/features/experiments/index.js';
import modelsHandler from '../api/models.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('🧪 Starting Scientific Dataset & Baseline Regression Test Suite...\n');

// ---------------------------------------------------------------------------
// 1. §2.4 Gap: Per-integrator |ΔE| and |ΔL| bounds across ALL 6 integrators
// ---------------------------------------------------------------------------
{
  const kepler = runIntegratorComparison({ scenarioKey: 'circularKepler' });
  const byMethod = Object.fromEntries(kepler.rows.map((r) => [r.method, r]));
  assert.deepStrictEqual(
    Object.keys(byMethod).sort(),
    ['dopri45', 'euler', 'rk4', 'stepDoubling', 'verlet', 'yoshida4'],
    'All 6 integrators must be evaluated'
  );

  for (const r of kepler.rows) {
    assert(Number.isFinite(r.relEnergyError), `${r.method}: relEnergyError must be finite`);
    assert(Number.isFinite(r.angMomentumError), `${r.method}: angMomentumError must be finite`);
    assert(Number.isFinite(r.momentumError), `${r.method}: momentumError must be finite`);
  }

  // Explicit per-integrator energy & angular momentum bounds on circularKepler (T = 2*pi, dt = 0.05)
  assert(byMethod.euler.relEnergyError < 2.0, `euler |ΔE| bound failed: ${byMethod.euler.relEnergyError}`);
  assert(byMethod.verlet.relEnergyError < 5e-3, `verlet |ΔE| bound failed: ${byMethod.verlet.relEnergyError}`);
  assert(byMethod.rk4.relEnergyError < 1e-5, `rk4 |ΔE| bound failed: ${byMethod.rk4.relEnergyError}`);
  assert(byMethod.yoshida4.relEnergyError < 1e-5, `yoshida4 |ΔE| bound failed: ${byMethod.yoshida4.relEnergyError}`);
  assert(byMethod.stepDoubling.relEnergyError < 1e-5, `stepDoubling |ΔE| bound failed: ${byMethod.stepDoubling.relEnergyError}`);
  assert(byMethod.dopri45.relEnergyError < 1e-6, `dopri45 |ΔE| bound failed: ${byMethod.dopri45.relEnergyError}`);

  assert(byMethod.verlet.angMomentumError < 1e-11, `verlet |ΔL| bound failed: ${byMethod.verlet.angMomentumError}`);
  assert(byMethod.yoshida4.angMomentumError < 1e-11, `yoshida4 |ΔL| bound failed: ${byMethod.yoshida4.angMomentumError}`);
  assert(byMethod.rk4.angMomentumError < 1e-5, `rk4 |ΔL| bound failed: ${byMethod.rk4.angMomentumError}`);
  assert(byMethod.stepDoubling.angMomentumError < 1e-5, `stepDoubling |ΔL| bound failed: ${byMethod.stepDoubling.angMomentumError}`);
  assert(byMethod.dopri45.angMomentumError < 1e-6, `dopri45 |ΔL| bound failed: ${byMethod.dopri45.angMomentumError}`);
  assert(byMethod.yoshida4.relEnergyError < byMethod.euler.relEnergyError * 1e-3, 'yoshida4 must beat euler by >1000x');

  // Cross-check on 3-body figureEight
  const f8 = runIntegratorComparison({ scenarioKey: 'figureEight', dt: 0.02, duration: 2.0 });
  const f8By = Object.fromEntries(f8.rows.map((r) => [r.method, r]));
  assert(f8By.verlet.angMomentumError < 1e-10, `figureEight verlet |ΔL| failed: ${f8By.verlet.angMomentumError}`);
  assert(f8By.yoshida4.angMomentumError < 1e-10, `figureEight yoshida4 |ΔL| failed: ${f8By.yoshida4.angMomentumError}`);
  assert(f8By.dopri45.relEnergyError < 1e-5, `figureEight dopri45 |ΔE| failed: ${f8By.dopri45.relEnergyError}`);
  assert(f8By.yoshida4.relEnergyError < 1e-4, `figureEight yoshida4 |ΔE| failed: ${f8By.yoshida4.relEnergyError}`);
  console.log('  ✅ PASS: Per-integrator |ΔE| and |ΔL| bounds verified across all 6 integrators (2-body & 3-body)');
}

// ---------------------------------------------------------------------------
// 2. §2.4 Gap: Pause/resume/step/reset determinism sanity check
// ---------------------------------------------------------------------------
{
  const makeSim = (presetKey = 'figureEight') => {
    const p = PRESETS[presetKey]();
    const initialState = JSON.parse(JSON.stringify(p.state));
    return {
      presetKey,
      masses: [...p.masses],
      G: p.G ?? 1,
      softeningSq: p.softeningSq ?? SOFTENING_SQ,
      integrator: 'yoshida4',
      dt: 0.005,
      dtMin: 0.0005,
      dtMax: 0.02,
      tolerance: 1e-6,
      adaptiveOn: false,
      speed: 1,
      running: true,
      simTime: 0,
      simAccum: 0,
      chaosOn: false,
      initialState,
      state: JSON.parse(JSON.stringify(initialState)),
    };
  };

  const sim = makeSim('figureEight');
  const e0 = computeEnergy(sim.state, sim.masses, sim.G, sim.softeningSq).total;
  const p0 = computeMomentum(sim.state, sim.masses);
  const l0 = computeAngularMomentum(sim.state, sim.masses);

  // Advance several frames
  for (let i = 0; i < 5; i++) advanceSimulationFrame(sim, { frameDt: 0.02 });
  assert(sim.simTime > 0, 'Simulation must advance before reset');
  const stateRun1 = JSON.parse(JSON.stringify(sim.state));
  const tRun1 = sim.simTime;

  // Reset
  sim.state = JSON.parse(JSON.stringify(sim.initialState));
  sim.simTime = 0;
  sim.simAccum = 0;
  sim.running = true;
  assert.strictEqual(computeEnergy(sim.state, sim.masses, sim.G, sim.softeningSq).total, e0);
  assert.deepStrictEqual(computeMomentum(sim.state, sim.masses), p0);
  assert.deepStrictEqual(computeAngularMomentum(sim.state, sim.masses), l0);

  // Re-run identically
  for (let i = 0; i < 5; i++) advanceSimulationFrame(sim, { frameDt: 0.02 });
  assert.strictEqual(sim.simTime, tRun1, 'Post-reset simTime must match exactly');
  assert.deepStrictEqual(sim.state, stateRun1, 'Post-reset trajectory must be bit-identical');
  console.log('  ✅ PASS: Reset restores exact invariants and reproduces bit-identical trajectory');
}

// ---------------------------------------------------------------------------
// 3. §2.4 Gap: Runtime preset-switch validity across all 8 presets
// ---------------------------------------------------------------------------
{
  const presetKeys = Object.keys(PRESETS);
  assert.strictEqual(presetKeys.length, 8, `Expected 8 presets, got ${presetKeys.length}`);
  for (const key of presetKeys) {
    const p = PRESETS[key]();
    assert.strictEqual(p.masses.length, 3, `${key}: must have 3 masses`);
    assert(p.masses.every((m) => Number.isFinite(m) && m > 0), `${key}: positive finite masses required`);
    assert(Number.isFinite(p.G ?? 1) && (p.G ?? 1) > 0, `${key}: G must be positive finite`);
    assert(Number.isFinite(p.softeningSq ?? SOFTENING_SQ) && (p.softeningSq ?? SOFTENING_SQ) >= 0, `${key}: invalid softeningSq`);

    const acc0 = computeAccelerations(p.state.pos, p.masses, p.G ?? 1, p.softeningSq ?? SOFTENING_SQ);
    assert(acc0.every((a) => a.every(Number.isFinite)), `${key}: initial accelerations must be finite`);

    const sim = {
      presetKey: key,
      masses: [...p.masses],
      G: p.G ?? 1,
      softeningSq: p.softeningSq ?? SOFTENING_SQ,
      integrator: 'yoshida4',
      dt: p.dtDefault || 0.004,
      dtMin: 1e-5,
      dtMax: 0.02,
      tolerance: 1e-6,
      adaptiveOn: false,
      speed: 1,
      running: true,
      simTime: 0,
      simAccum: 0,
      chaosOn: false,
      state: JSON.parse(JSON.stringify(p.state)),
    };
    advanceSimulationFrame(sim, { frameDt: 0.02 });
    assert(sim.running === true, `${key}: must remain running after valid preset switch`);
    assert(sim.state.pos.every((v) => v.every(Number.isFinite)), `${key}: positions must stay finite`);
    assert(sim.state.vel.every((v) => v.every(Number.isFinite)), `${key}: velocities must stay finite`);
    const e1 = computeEnergy(sim.state, sim.masses, sim.G, sim.softeningSq);
    assert(Number.isFinite(e1.total), `${key}: energy must stay finite`);
  }
  console.log('  ✅ PASS: Runtime validity verified across all 8 presets');
}

// ---------------------------------------------------------------------------
// 4. §2.4 Gap: Deepened export round-trip & CSV formula sanitization
// ---------------------------------------------------------------------------
{
  const f8 = PRESETS.figureEight();
  const H = makeEmptyHistory();
  EXPORT_KEYS.forEach((k, idx) => {
    H[k].push(idx === 0 ? 0 : -1.25 * (idx + 1));
    H[k].push(idx === 0 ? 0.1 : 3.5 * idx);
  });
  assert.strictEqual(sanitizeCsvCell(-12.5), -12.5, 'Negative numbers must remain numeric in CSV');
  assert.strictEqual(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)", 'Formula injection must be neutralized');
  assert.strictEqual(sanitizeCsvCell('@cmd'), "'@cmd", '@ prefix must be neutralized');
  const csv = buildExportCSV(H);
  assert(csv.split('\n')[1].includes('-2.5'), 'CSV row must preserve negative telemetry');

  const json = buildExperimentJSON(
    {
      presetKey: 'figureEight',
      masses: [...f8.masses],
      radii: [...f8.radii],
      G: 1,
      softeningSq: 0,
      integrator: 'yoshida4',
      dt: 0.01,
      initialState: f8.state,
      state: f8.state,
    },
    H
  );
  const parsed = parseAndValidateExperimentJSON(json);
  assert.strictEqual(parsed.experiment.schemaVersion, EXPERIMENT_SCHEMA_VERSION);
  assert.strictEqual(parsed.experiment.history[0].p0x, -2.5, 'Row-level numeric value must round-trip');
  assert.strictEqual(parsed.experiment.history[1].t, 0.1, 'Row-level timestamp must round-trip');
  assert.strictEqual(parsed.experiment.config.softeningLength, 0, 'softeningLength must match sqrt(softeningSq)');

  // UTF-8 byte length helper must exceed UTF-16 length on multibyte characters
  assert(utf8ByteLength('M☉') > 'M☉'.length, 'utf8ByteLength must count UTF-8 bytes, not UTF-16 code units');
  console.log('  ✅ PASS: Deepened export round-trip, CSV sanitization, and UTF-8 byte counting verified');
}

// ---------------------------------------------------------------------------
// 5. Phase 1: Determinism, softeningConvention, stepPolicy & characteristicScales
// ---------------------------------------------------------------------------
{
  const specs = [
    {
      id: 'det_fig8_y4',
      presetKey: 'figureEight',
      stepPolicy: 'fixed_unscaled',
      integrator: 'yoshida4',
      softeningSq: 0,
      dt: 0.01,
      duration: 0.5,
      sampleEvery: 0.1,
      seed: 42,
      splitGroup: { familyId: 'f1', regimeId: 'r1', seed: 42 },
    },
    {
      id: 'det_jpl_d45',
      presetKey: 'solarSystemJPL',
      stepPolicy: 'adaptive_dopri45',
      integrator: 'dopri45',
      softeningSq: 0,
      dt: 0.002,
      duration: 0.05,
      sampleEvery: 0.01,
      rtol: 1e-8,
      atolPosition: 1e-8,
      atolVelocity: 1e-8,
      seed: 43,
      splitGroup: { familyId: 'f2', regimeId: 'r2', seed: 43 },
    },
    {
      id: 'det_rk4sd_hier',
      presetKey: 'hierarchical',
      stepPolicy: 'adaptive_rk4_sd',
      integrator: 'stepDoubling',
      softeningSq: 1e-4,
      dt: 0.01,
      duration: 0.3,
      sampleEvery: 0.1,
      rtol: 1e-6,
      atolPosition: 1e-6,
      atolVelocity: 1e-6,
      seed: 44,
      splitGroup: { familyId: 'f3', regimeId: 'r3', seed: 44 },
    },
  ];
  const splitOpts = {
    splitStrategy: 'grouped',
    groupBy: ['familyId', 'regimeId', 'seed'],
    groupKeyMode: 'disjoint',
    ratios: { train: 0.5, val: 0.25, test: 0.25 },
    splitSeed: 7,
  };

  const dsA = await generateDataset({ datasetId: 'det-check', specs, splitOptions: splitOpts, createdAt: 'fixed' });
  const dsB = await generateDataset({ datasetId: 'det-check', specs, splitOptions: splitOpts, createdAt: 'fixed' });
  assert.strictEqual(JSON.stringify(dsA), JSON.stringify(dsB), 'Identical runs must be byte-for-byte deterministic');
  assert.strictEqual(dsA.manifest.checksum, dsB.manifest.checksum, 'SHA-256 checksums must match identically');
  assert.strictEqual(dsA.manifest.softeningConvention, SOFTENING_CONVENTION);

  // Verify astronomical preset captures non-unit G and inferred non-unit LStar
  const jpl = dsA.trajectories.find((t) => t.id === 'det_jpl_d45');
  assert.strictEqual(jpl.config.unitKey, 'astronomical');
  assert(Math.abs(jpl.config.G - 4 * Math.PI * Math.PI) < 1e-9, 'JPL preset must use G = 4*pi^2');
  assert(Math.abs(jpl.config.characteristicScales.LStar - 1.0) > 0.1, 'Astronomical LStar must not silently default to 1.0');
  assert.strictEqual(jpl.samples.length, 6, 'Dense Hermite DOPRI45 should emit exact cadence samples (0..0.05 step 0.01)');

  // Verify softeningLength === sqrt(softeningSq)
  const hier = dsA.trajectories.find((t) => t.id === 'det_rk4sd_hier');
  assert.strictEqual(hier.config.softeningConvention, 'plummer_epsilon_squared');
  assert(Math.abs(hier.config.softeningLength - 0.01) < 1e-12, 'softeningLength must equal sqrt(1e-4) = 0.01');

  // Verify invalid stepPolicy rejection (no silent closeFactor mixing)
  assert.throws(
    () => generateTrajectory({ presetKey: 'figureEight', stepPolicy: 'fixed_close_factor' }),
    /Unsupported stepPolicy/
  );
  assert.throws(
    () => generateTrajectory({ presetKey: 'figureEight', stepPolicy: 'adaptive_dopri45', integrator: 'rk4' }),
    /requires integrator "dopri45"/
  );
  // Invalid adaptive bounds (dtMin > dtMax) and fixed_unscaled step-cap truncation must throw
  assert.throws(
    () => generateTrajectory({ presetKey: 'figureEight', stepPolicy: 'adaptive_dopri45', dt: 0.01, dtMin: 0.05, dtMax: 0.01, duration: 0.1 }),
    /cannot exceed dtMax/
  );
  assert.throws(
    () => generateTrajectory({ presetKey: 'figureEight', stepPolicy: 'fixed_unscaled', integrator: 'yoshida4', dt: 0.01, duration: 1.0, maxSteps: 5 }),
    /exceeding maxSteps/
  );
  assert.throws(
    () => generateTrajectory({ presetKey: 'figureEight', stepPolicy: 'fixed_unscaled', sampleMode: 'dense_hermite' }),
    /only supported for stepPolicy "adaptive_dopri45"/
  );

  // adaptive_dopri45 exact_step default must avoid cubic Hermite drift spikes
  const f8Exact = generateTrajectory({
    presetKey: 'figureEight',
    stepPolicy: 'adaptive_dopri45',
    integrator: 'dopri45',
    softeningSq: 0,
    dt: 0.02,
    duration: 2.0,
    sampleEvery: 0.1,
    rtol: 1e-8,
    atolPosition: 1e-8,
    atolVelocity: 1e-8,
    seed: 101,
  });
  assert.strictEqual(f8Exact.config.sampleMode, 'exact_step');
  assert(
    f8Exact.driftSummary.maxAbsRelEnergyError < 1e-6,
    `exact_step DOPRI45 |ΔE| should be << 1e-6, got ${f8Exact.driftSummary.maxAbsRelEnergyError}`
  );
  assert(
    f8Exact.driftSummary.maxAngularMomentumDrift < 1e-6,
    `exact_step DOPRI45 |ΔL| should be << 1e-6, got ${f8Exact.driftSummary.maxAngularMomentumDrift}`
  );

  // Opt-in dense_hermite mode still functions and records sampleMode
  const f8Dense = generateTrajectory({
    presetKey: 'figureEight',
    stepPolicy: 'adaptive_dopri45',
    sampleMode: 'dense_hermite',
    softeningSq: 0,
    dt: 0.02,
    duration: 0.5,
    sampleEvery: 0.1,
    rtol: 1e-8,
    atolPosition: 1e-8,
    atolVelocity: 1e-8,
    seed: 101,
  });
  assert.strictEqual(f8Dense.config.sampleMode, 'dense_hermite');
  assert.strictEqual(f8Dense.samples.length, 6);

  // generateDataset fails fast when maxTotalSamples is exceeded mid-generation
  await assert.rejects(
    () => generateDataset({
      datasetId: 'cap-test',
      specs: [
        { presetKey: 'figureEight', dt: 0.01, duration: 0.5, sampleEvery: 0.1, splitGroup: { familyId: 'a', regimeId: 'r', seed: 1 } },
        { presetKey: 'figureEight', dt: 0.01, duration: 0.5, sampleEvery: 0.1, splitGroup: { familyId: 'b', regimeId: 'r', seed: 2 } },
      ],
      maxTotalSamples: 8,
    }),
    /exceeded maxTotalSamples/
  );
  console.log('  ✅ PASS: Determinism, softeningSq convention, stepPolicy, exact_step DOPRI45 accuracy, maxTotalSamples & astronomical characteristicScales verified');

  // -------------------------------------------------------------------------
  // 6. Phase 1: Checksum verification & tamper detection
  // -------------------------------------------------------------------------
  const validRes = await validateDataset(dsA, {
    verifyChecksum: true,
    checkSplitLeakage: true,
    splitMode: 'disjoint',
    allowUnassignedSplits: false,
  });
  assert.strictEqual(validRes.ok, true, `Expected valid dataset, got errors: ${validRes.errors.join('; ')}`);
  assert.strictEqual(validRes.checksumVerified, true, 'Checksum must verify cleanly');

  const tampered = JSON.parse(JSON.stringify(dsA));
  tampered.trajectories[0].samples[1].pos[0][0] += 1e-7;
  const tamperedRes = await validateDataset(tampered, { verifyChecksum: true });
  assert.strictEqual(tamperedRes.ok, false, 'Tampered sample must fail SHA-256 verification');
  assert(tamperedRes.errors.some((e) => e.includes('checksum mismatch')), 'Error must mention checksum mismatch');
  console.log('  ✅ PASS: SHA-256 checksum verification and tamper detection verified');

  // -------------------------------------------------------------------------
  // 7. Phase 1: Schema rejection (malformed, NaN, Infinity, neg mass, bad t, proto, size)
  // -------------------------------------------------------------------------
  const badChecks = [];

  // Wrong schemaVersion
  const badVer = JSON.parse(JSON.stringify(dsA));
  badVer.schemaVersion = '9.9.9';
  badChecks.push((await validateDataset(badVer, { verifyChecksum: false })).ok === false);

  // Mismatched softeningLength vs sqrt(softeningSq)
  const badSoft = JSON.parse(JSON.stringify(dsA));
  badSoft.trajectories[0].config.softeningLength = 1e-4; // wrong: should be 0
  badChecks.push((await validateDataset(badSoft, { verifyChecksum: false })).ok === false);

  // Negative mass
  const badMass = JSON.parse(JSON.stringify(dsA));
  badMass.trajectories[0].config.masses[1] = -1;
  badChecks.push((await validateDataset(badMass, { verifyChecksum: false })).ok === false);

  // Wrong body count
  const badBody = JSON.parse(JSON.stringify(dsA));
  badBody.trajectories[0].config.masses.push(1);
  badChecks.push((await validateDataset(badBody, { verifyChecksum: false })).ok === false);

  // NaN in sample
  const badNaN = JSON.parse(JSON.stringify(dsA));
  badNaN.trajectories[0].samples[0].pos[0][0] = NaN;
  assert.strictEqual(validateTrajectory(badNaN.trajectories[0]).ok, false, 'NaN sample must be rejected');

  // Infinity in sample
  const badInf = JSON.parse(JSON.stringify(dsA));
  badInf.trajectories[0].samples[0].vel[1][2] = Infinity;
  assert.strictEqual(validateTrajectory(badInf.trajectories[0]).ok, false, 'Infinity sample must be rejected');

  // Non-monotonic timestamp
  const badMono = JSON.parse(JSON.stringify(dsA));
  badMono.trajectories[0].samples[2].t = badMono.trajectories[0].samples[1].t - 0.01;
  assert.strictEqual(validateTrajectory(badMono.trajectories[0]).ok, false, 'Non-monotonic timestamp must be rejected');

  // Duplicate timestamp
  const badDup = JSON.parse(JSON.stringify(dsA));
  badDup.trajectories[0].samples[2].t = badDup.trajectories[0].samples[1].t;
  assert.strictEqual(validateTrajectory(badDup.trajectories[0]).ok, false, 'Duplicate timestamp must be rejected');

  // Missing provenance
  const badProv = JSON.parse(JSON.stringify(dsA));
  delete badProv.trajectories[0].provenance.source;
  assert.strictEqual(validateTrajectory(badProv.trajectories[0]).ok, false, 'Missing provenance must be rejected');

  // Prototype pollution in raw JSON
  const protoJson = '{"schemaVersion":"1.0.0","__proto__":{"polluted":true},"manifest":{},"trajectories":[]}';
  const protoRes = await validateDatasetJSON(protoJson);
  assert.strictEqual(protoRes.ok, false, 'Prototype-pollution key must be rejected');
  assert(protoRes.errors.some((e) => e.includes('prototype-pollution') || e.includes('__proto__')));

  // Oversized UTF-8 payload
  const smallCapRes = await validateDatasetJSON(JSON.stringify(dsA), { maxBytes: 128 });
  assert.strictEqual(smallCapRes.ok, false, 'Oversized UTF-8 payload must be rejected');
  assert(smallCapRes.errors.some((e) => e.includes('UTF-8 byte limit')));

  // Invalid terminationReason
  const badTerm = JSON.parse(JSON.stringify(dsA));
  badTerm.trajectories[0].terminationReason = 'exploded_magic';
  assert.strictEqual(validateTrajectory(badTerm.trajectories[0]).ok, false, 'Unknown terminationReason must be rejected');

  // Incompatible stepPolicy + integrator combo must fail schema validation
  const badPolicyCfg = JSON.parse(JSON.stringify(dsA.trajectories[0].config));
  badPolicyCfg.stepPolicy = 'fixed_unscaled';
  badPolicyCfg.integrator = 'dopri45';
  assert(validateExperimentConfig(badPolicyCfg).length > 0, 'Incompatible stepPolicy/integrator must be rejected');

  // Negative t, negative KE, negative pair distance, tampered/non-numeric driftSummary, and 0-sample completed
  const badPhys = JSON.parse(JSON.stringify(dsA.trajectories[0]));
  badPhys.samples[0].t = -0.1;
  assert.strictEqual(validateTrajectory(badPhys).ok, false, 'Negative sample timestamp must be rejected');
  const badKE = JSON.parse(JSON.stringify(dsA.trajectories[0]));
  badKE.samples[0].diagnostics.KE = -1;
  assert.strictEqual(validateTrajectory(badKE).ok, false, 'Negative KE must be rejected');
  const badDist = JSON.parse(JSON.stringify(dsA.trajectories[0]));
  badDist.samples[0].diagnostics.d01 = -0.5;
  assert.strictEqual(validateTrajectory(badDist).ok, false, 'Negative pair distance must be rejected');
  const badDriftType = JSON.parse(JSON.stringify(dsA.trajectories[0]));
  badDriftType.driftSummary.maxAbsRelEnergyError = 'tampered';
  assert.strictEqual(validateTrajectory(badDriftType).ok, false, 'Non-numeric driftSummary field must be rejected');
  const badDriftVal = JSON.parse(JSON.stringify(dsA.trajectories[0]));
  badDriftVal.driftSummary.initialEnergy += 10;
  assert.strictEqual(validateTrajectory(badDriftVal).ok, false, 'Tampered driftSummary.initialEnergy must be rejected');
  const emptyDone = JSON.parse(JSON.stringify(dsA.trajectories[0]));
  emptyDone.samples = [];
  assert.strictEqual(validateTrajectory(emptyDone).ok, false, 'Completed trajectory with 0 samples must be rejected');

  // Invalid manifest.methodLabel and non-integer manifest counts
  const badManifest = JSON.parse(JSON.stringify(dsA));
  badManifest.manifest.methodLabel = 'quantum-magic';
  assert.strictEqual((await validateDataset(badManifest, { verifyChecksum: false })).ok, false);
  const badCountType = JSON.parse(JSON.stringify(dsA));
  badCountType.manifest.totalSamples = '999';
  assert.strictEqual((await validateDataset(badCountType, { verifyChecksum: false })).ok, false);

  assert(badChecks.every(Boolean), 'All schema rejection cases must fail validation');
  console.log('  ✅ PASS: Schema, finiteness, monotonicity, physical bounds, drift integrity, provenance, proto-pollution & UTF-8 cap rejections verified');
}

// ---------------------------------------------------------------------------
// 8. Phase 1: Failure-trajectory labeling & cancellation
// ---------------------------------------------------------------------------
{
  // Singularity
  const sing = generateTrajectory({
    id: 'fail_sing',
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 0,
    initialState: {
      pos: [[0, 0, 0], [0, 0, 0], [2, 0, 0]],
      vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
    },
    dt: 0.01,
    duration: 0.5,
  });
  assert.strictEqual(sing.terminationReason, 'singularity');
  assert.strictEqual(validateTrajectory(sing).ok, true, 'Labeled singularity trajectory must remain schema-valid');

  // Non-finite input
  const nonFin = generateTrajectory({
    id: 'fail_nan',
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 1e-4,
    initialState: {
      pos: [[NaN, 0, 0], [1, 0, 0], [-1, 0, 0]],
      vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
    },
    dt: 0.01,
    duration: 0.5,
  });
  assert.strictEqual(nonFin.terminationReason, 'non_finite');
  assert.strictEqual(validateTrajectory(nonFin).ok, true, 'Labeled non_finite failure trajectory must validate');

  // Collision
  const col = generateTrajectory({
    id: 'fail_col',
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 1e-4,
    initialState: {
      pos: [[-0.2, 0, 0], [0.2, 0, 0], [5, 0, 0]],
      vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
    },
    collisionRadius: 0.5,
    dt: 0.01,
    duration: 1.0,
  });
  assert.strictEqual(col.terminationReason, 'collision');

  // Escape
  const esc = generateTrajectory({
    id: 'fail_esc',
    presetKey: 'custom',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 1e-4,
    initialState: {
      pos: [[0, 0, 0], [1, 0, 0], [4, 0, 0]],
      vel: [[0, 0, 0], [0, 0, 0], [5, 0, 0]],
    },
    escapeRadius: 4.1,
    dt: 0.01,
    duration: 1.0,
  });
  assert.strictEqual(esc.terminationReason, 'escape');

  // Adaptive failure
  const adaptFail = generateTrajectory({
    id: 'fail_adapt',
    presetKey: 'figureEight',
    stepPolicy: 'adaptive_dopri45',
    integrator: 'dopri45',
    softeningSq: 0,
    dt: 0.1,
    dtMin: 0.1,
    dtMax: 0.2,
    rtol: 1e-16,
    atolPosition: 1e-16,
    atolVelocity: 1e-16,
    duration: 1.0,
  });
  assert.strictEqual(adaptFail.terminationReason, 'adaptive_failure');

  // Adaptive RK4 step-doubling failure & cancellation
  const rk4SdFail = generateTrajectory({
    id: 'fail_rk4sd',
    presetKey: 'figureEight',
    stepPolicy: 'adaptive_rk4_sd',
    integrator: 'stepDoubling',
    softeningSq: 0,
    dt: 0.1,
    dtMin: 0.1,
    dtMax: 0.2,
    rtol: 1e-16,
    atolPosition: 1e-16,
    atolVelocity: 1e-16,
    duration: 1.0,
  });
  assert.strictEqual(rk4SdFail.terminationReason, 'adaptive_failure');

  const rk4Abort = new AbortController();
  let rk4Progress = 0;
  const rk4Cancelled = generateTrajectory(
    { presetKey: 'figureEight', stepPolicy: 'adaptive_rk4_sd', dt: 0.01, duration: 5.0, sampleEvery: 0.05 },
    {
      signal: rk4Abort.signal,
      progressIntervalSamples: 2,
      onProgress: () => {
        rk4Progress++;
        if (rk4Progress >= 2) rk4Abort.abort();
      },
    }
  );
  assert.strictEqual(rk4Cancelled.terminationReason, 'cancelled');
  assert(rk4Cancelled.actualDuration < 5.0);

  // Pre-aborted cancellation
  const preAbort = new AbortController();
  preAbort.abort();
  const cPre = generateTrajectory({ presetKey: 'figureEight', duration: 1.0 }, { signal: preAbort.signal });
  assert.strictEqual(cPre.terminationReason, 'cancelled');
  assert.strictEqual(cPre.samples.length, 0);

  // Mid-run cancellation
  const midAbort = new AbortController();
  let progressCalls = 0;
  const cMid = generateTrajectory(
    { presetKey: 'figureEight', dt: 0.005, duration: 5.0, sampleEvery: 0.05 },
    {
      signal: midAbort.signal,
      progressIntervalSamples: 2,
      onProgress: () => {
        progressCalls++;
        if (progressCalls >= 2) midAbort.abort();
      },
    }
  );
  assert.strictEqual(cMid.terminationReason, 'cancelled');
  assert(cMid.actualDuration < 5.0, 'Mid-run cancellation must stop early');
  assert(cMid.samples.length > 0, 'Mid-run cancellation preserves samples emitted prior to abort');
  console.log('  ✅ PASS: All failure labels (singularity, non_finite, collision, escape, adaptive_failure) & AbortSignal cancellation verified');
}

// ---------------------------------------------------------------------------
// 9. Phase 1: Grouped-split non-leakage & random-split rejection
// ---------------------------------------------------------------------------
{
  const records = [
    { id: 'a1', splitGroup: { familyId: 'F1', regimeId: 'R1', seed: 1 } },
    { id: 'a2', splitGroup: { familyId: 'F1', regimeId: 'R1', seed: 1 } },
    { id: 'b1', splitGroup: { familyId: 'F2', regimeId: 'R2', seed: 2 } },
    { id: 'c1', splitGroup: { familyId: 'F3', regimeId: 'R3', seed: 3 } },
    { id: 'd1', splitGroup: { familyId: 'F4', regimeId: 'R4', seed: 4 } },
    { id: 'ood1', splitGroup: { familyId: 'F9', regimeId: 'R_OOD', seed: 9 } },
  ];

  // Reject random splitting
  assert.throws(
    () => assignGroupedSplits(records, { splitStrategy: 'random' }),
    /Random sample-level splits are disallowed/
  );

  // Disjoint mode keeps F1 together and OOD isolated
  const { trajectories, splitMetadata } = assignGroupedSplits(records, {
    groupBy: ['familyId', 'regimeId', 'seed'],
    groupKeyMode: 'disjoint',
    oodRegimes: ['R_OOD'],
    ratios: { train: 0.5, val: 0.25, test: 0.25 },
    splitSeed: 2026,
  });
  assert.strictEqual(splitMetadata.counts.ood, 1);
  assert.strictEqual(trajectories.find((r) => r.id === 'ood1').split, 'ood');
  assert.strictEqual(
    trajectories.find((r) => r.id === 'a1').split,
    trajectories.find((r) => r.id === 'a2').split,
    'Same family must stay in same split'
  );
  assertNoSplitLeakage(trajectories, { fields: ['familyId', 'regimeId', 'seed'], mode: 'disjoint' });

  // Inject leakage and assert detector catches it
  const leaked = trajectories.map((r) => ({ ...r }));
  const a1Split = leaked.find((r) => r.id === 'a1').split;
  leaked.find((r) => r.id === 'a2').split = a1Split === 'train' ? 'test' : 'train';
  const leakCheck = validateGroupedSplit(leaked, { fields: ['familyId', 'regimeId', 'seed'], mode: 'disjoint' });
  assert.strictEqual(leakCheck.ok, false, 'Leak detector must fail on leaked family');
  assert(leakCheck.leaks.some((l) => l.field === 'familyId' && l.value === 'F1'));

  // Disjoint transitive union-find test (shares seed across different families)
  const sharedSeed = [
    { id: 'x1', splitGroup: { familyId: 'FX', regimeId: 'RX', seed: 77 } },
    { id: 'y1', splitGroup: { familyId: 'FY', regimeId: 'RY', seed: 77 } },
    { id: 'z1', splitGroup: { familyId: 'FZ', regimeId: 'RZ', seed: 88 } },
  ];
  const ufRes = assignGroupedSplits(sharedSeed, { groupKeyMode: 'disjoint', ratios: { train: 0.5, val: 0, test: 0.5 } });
  assert.strictEqual(
    ufRes.trajectories.find((r) => r.id === 'x1').split,
    ufRes.trajectories.find((r) => r.id === 'y1').split,
    'Disjoint mode must keep records sharing seed in the same cluster'
  );
  assertNoSplitLeakage(ufRes.trajectories, { fields: ['familyId', 'regimeId', 'seed'], mode: 'disjoint' });

  // Composite key delimiter collision resistance
  const colliding = [
    { id: 'c1', splitGroup: { familyId: 'a|regimeId=b', regimeId: 'c', seed: 1 } },
    { id: 'c2', splitGroup: { familyId: 'a', regimeId: 'b|regimeId=c', seed: 1 } },
    { id: 'c3', splitGroup: { familyId: 'x', regimeId: 'y', seed: 2 } },
  ];
  const colRes = assignGroupedSplits(colliding, {
    groupKeyMode: 'composite',
    groupBy: ['familyId', 'regimeId'],
    ratios: { train: 0.5, val: 0, test: 0.5 },
  });
  assert.strictEqual(colRes.splitMetadata.clusterCount, 3, 'Composite keys must not collide on "|" or "=" delimiters');

  // Degenerate cluster counts (1 ID cluster & all-OOD)
  const oneId = assignGroupedSplits(
    [{ id: 'only1', splitGroup: { familyId: 'F1', regimeId: 'R1', seed: 1 } }],
    { ratios: { train: 0.7, val: 0.15, test: 0.15 } }
  );
  assert.strictEqual(oneId.splitMetadata.counts.train, 1);
  const allOod = assignGroupedSplits(
    [{ id: 'ood_only', splitGroup: { familyId: 'F1', regimeId: 'R_OOD', seed: 1 } }],
    { oodRegimes: ['R_OOD'] }
  );
  assert.strictEqual(allOod.splitMetadata.counts.ood, 1);
  assert.strictEqual(allOod.splitMetadata.counts.train, 0);
  console.log('  ✅ PASS: Grouped-split non-leakage (disjoint/composite/collision-safe/degenerate/OOD) and random-split rejection verified');
}

// ---------------------------------------------------------------------------
// 10. Validate committed sample dataset fixture & manifest
// ---------------------------------------------------------------------------
{
  const fixturePath = path.join(ROOT, 'docs', 'datasets', 'sample-three-body-v1.json');
  const manifestPath = path.join(ROOT, 'docs', 'datasets', 'sample-three-body-v1.manifest.json');
  assert(fs.existsSync(fixturePath), 'Sample dataset fixture must exist');
  assert(fs.existsSync(manifestPath), 'Sample dataset manifest must exist');

  const rawJson = fs.readFileSync(fixturePath, 'utf8');
  const res = await validateDatasetJSON(rawJson, {
    verifyChecksum: true,
    checkSplitLeakage: true,
    splitMode: 'disjoint',
    splitFields: ['familyId', 'regimeId', 'seed'],
    allowUnassignedSplits: false,
  });
  assert.strictEqual(res.ok, true, `Sample fixture failed validation: ${res.errors.join('; ')}`);
  assert.strictEqual(res.checksumVerified, true, 'Sample fixture checksum must verify');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.strictEqual(manifest.checksum, res.computedChecksum, 'Standalone manifest checksum must match dataset');
  assert.strictEqual(manifest.schemaVersion, DATASET_SCHEMA_VERSION);
  assert(manifest.terminationCounts.singularity === 1, 'Sample fixture must preserve labeled singularity example');
  console.log(`  ✅ PASS: Sample fixture validated (${res.stats.trajectoryCount} trajectories, ${res.stats.totalSamples} samples, SHA-256 ok)`);
}

// ---------------------------------------------------------------------------
// 11. Fixed `api/models.js` import path smoke check
// ---------------------------------------------------------------------------
{
  const makeMockRes = () => {
    const out = { statusCode: 200, body: null };
    return {
      out,
      status(code) { out.statusCode = code; return this; },
      json(body) { out.body = body; return this; },
    };
  };

  const getRes = makeMockRes();
  modelsHandler({ method: 'GET' }, getRes);
  assert.strictEqual(getRes.out.statusCode, 200);
  assert.strictEqual(getRes.out.body.provider, 'groq');
  assert(Array.isArray(getRes.out.body.models) && getRes.out.body.models.length > 0, 'MODEL_REGISTRY must be returned');

  const postRes = makeMockRes();
  modelsHandler({ method: 'POST' }, postRes);
  assert.strictEqual(postRes.out.statusCode, 405);
  console.log('  ✅ PASS: api/models.js import path fix verified (GET 200 / POST 405)');
}

// ---------------------------------------------------------------------------
// 12. datasetWorker.js message handling & duplicate-jobId race regression test
// ---------------------------------------------------------------------------
{
  const messages = [];
  const prevSelf = globalThis.self;
  globalThis.self = {
    onmessage: null,
    postMessage(msg) { messages.push(msg); },
  };
  try {
    await import('../src/workers/datasetWorker.js');
    // Normal trajectory generation
    await globalThis.self.onmessage({
      data: {
        type: 'generate',
        jobId: 'w1',
        payload: { mode: 'trajectory', spec: { presetKey: 'figureEight', dt: 0.01, duration: 0.2, sampleEvery: 0.1 } },
      },
    });
    assert(messages.some((m) => m.jobId === 'w1' && m.type === 'result'), 'Worker must emit result message');

    // Invalid message type
    await globalThis.self.onmessage({ data: { type: 'bogus', jobId: 'w_bad' } });
    assert(messages.some((m) => m.jobId === 'w_bad' && m.type === 'error'), 'Worker must reject unknown message type');

    // Superseding duplicate jobId: launching job 2 with same id must not lose abort handle when job 1 settles
    const p1 = globalThis.self.onmessage({
      data: {
        type: 'generate',
        jobId: 'dup',
        payload: {
          mode: 'dataset',
          options: {
            specs: [{ presetKey: 'figureEight', dt: 0.01, duration: 0.2, sampleEvery: 0.1, splitGroup: { familyId: 'f', regimeId: 'r', seed: 1 } }],
          },
        },
      },
    });
    const p2 = globalThis.self.onmessage({
      data: {
        type: 'generate',
        jobId: 'dup',
        payload: {
          mode: 'dataset',
          options: {
            specs: [{ presetKey: 'figureEight', dt: 0.01, duration: 0.2, sampleEvery: 0.1, splitGroup: { familyId: 'f', regimeId: 'r', seed: 2 } }],
          },
        },
      },
    });
    await Promise.all([p1, p2]);
    const dupMsgs = messages.filter((m) => m.jobId === 'dup');
    assert(dupMsgs.some((m) => m.type === 'cancelled'), 'Superseded job 1 must report cancelled');
    assert(dupMsgs.some((m) => m.type === 'result'), 'Superseding job 2 must complete with result');

    await globalThis.self.onmessage({ data: { type: 'dispose' } });
  } finally {
    globalThis.self = prevSelf;
  }
  console.log('  ✅ PASS: datasetWorker.js message handling & duplicate-jobId superseding verified\n');
}

console.log('🎉 All Scientific Dataset & Baseline Regression tests completed successfully!');
