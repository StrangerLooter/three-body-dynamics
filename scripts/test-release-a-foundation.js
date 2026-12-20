/**
 * Master Prompt XXIII — Release A Foundation Test Suite:
 * 1. Unified diagnostics snapshot (energy, P, L, COM pos/vel, COM-relative KE, softening convention).
 * 2. Guarded relative energy error when E(0) ≈ 0.
 * 3. Close-approach warning vs. non-collision-model explicit label.
 * 4. Invalid / non-finite state rejection (never silently continues).
 * 5. buildReplayConfig() serialization round-trip preserving softeningSq = eps^2.
 */

import assert from 'node:assert/strict';
import {
  PRESETS,
  computeSystemDiagnostics,
  computeCOMVelocity,
  classifyCloseApproach,
} from '../src/physics/index.js';
import { buildReplayConfig } from '../src/services/exportService.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running Master Prompt XXIII Release A Foundation Tests...');

test('1. computeSystemDiagnostics computes consistent invariants on Figure-8', () => {
  const p = PRESETS.figureEight();
  const diag = computeSystemDiagnostics(p.state, p.masses, {
    G: p.G ?? 1,
    softeningSq: 0,
    units: 'normalized',
    frame: 'barycentric',
    counters: { steps: 10, acceptedSteps: 10, rejectedSteps: 0, forceEvaluations: 40 },
  });
  assert.equal(diag.valid, true);
  assert.equal(diag.softeningConvention, 'plummer_epsilon_squared');
  assert.equal(diag.softeningSq, 0);
  assert.equal(diag.softeningLength, 0);
  assert.ok(diag.angularMomentum.norm < 1e-10, `Expected near-zero L, got ${diag.angularMomentum.norm}`);
  assert.ok(diag.momentum.norm < 1e-10, `Expected near-zero P, got ${diag.momentum.norm}`);
  assert.ok(diag.centerOfMass.speed < 1e-10);
  assert.equal(diag.closeApproach.level, 'nominal');
  assert.equal(diag.closeApproach.isCollisionModel, false);
  assert.equal(diag.counters.forceEvaluations, 40);
});

test('2. computeCOMVelocity & COM-relative kinetic energy separate bulk translation', () => {
  const state = {
    pos: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
    vel: [[1, 0, 0], [1, 0, 0], [1, 0, 0]],
  };
  const masses = [1, 1, 1];
  const vcm = computeCOMVelocity(state, masses);
  assert.deepEqual(vcm, [1, 0, 0]);
  const diag = computeSystemDiagnostics(state, masses, { G: 1, softeningSq: 1e-4 });
  assert.equal(diag.valid, true);
  assert.ok(diag.energy.kinetic > 1.4);
  assert.ok(diag.energy.comRelativeKinetic < 1e-14);
});

test('3. Guarded relative energy error avoids division by zero near E(0)=0', () => {
  const state = { pos: [[-10, 0, 0], [10, 0, 0], [0, 10, 0]], vel: [[0.1, 0, 0], [-0.1, 0, 0], [0, 0, 0]] };
  const diag = computeSystemDiagnostics(state, [1, 1, 1], { initialEnergy: 0, energyScale: 1e-6 });
  assert.equal(diag.valid, true);
  assert.ok(Number.isFinite(diag.energy.relError));
});

test('4. Close-approach warning is explicitly flagged isCollisionModel: false', () => {
  const c1 = classifyCloseApproach(0.01, { closeApproachThreshold: 0.15, criticalThreshold: 0.02, softeningSq: 0.0004 });
  assert.equal(c1.level, 'critical_close_approach');
  assert.equal(c1.isCollisionModel, false);
  assert.equal(c1.belowSofteningLength, true);

  const c2 = classifyCloseApproach(0.10, { closeApproachThreshold: 0.15, criticalThreshold: 0.02, softeningSq: 0 });
  assert.equal(c2.level, 'close_approach_warning');
  assert.equal(c2.isCollisionModel, false);
});

test('5. Invalid / NaN state corruption returns valid: false cleanly', () => {
  const bad = { pos: [[NaN, 0, 0], [1, 0, 0], [0, 1, 0]], vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] };
  const res = computeSystemDiagnostics(bad, [1, 1, 1]);
  assert.equal(res.valid, false);
  assert.ok(typeof res.reason === 'string' && res.reason.length > 0);
});

test('6. buildReplayConfig preserves softeningSq convention & round-trips cleanly', () => {
  const p = PRESETS.figureEight();
  const cfg = buildReplayConfig({
    presetKey: 'figureEight',
    G: 1,
    softeningSq: 1e-4,
    masses: p.masses,
    initialState: p.state,
    integrator: 'yoshida4',
    dt: 0.005,
  }, { commitSha: 'e583212' });
  const parsed = JSON.parse(JSON.stringify(cfg));
  assert.equal(parsed.softeningConvention, 'plummer_epsilon_squared');
  assert.equal(parsed.softeningSq, 1e-4);
  assert.equal(parsed.softeningLength, 0.01);
  assert.equal(parsed.integrator, 'yoshida4');
  assert.equal(parsed.commitSha, 'e583212');
  assert.equal(parsed.replayPolicy, 'numerical_agreement_not_guaranteed_bitwise_cross_platform');
});

console.log(`\nALL ${passed}/${passed} Release A Foundation tests PASSED.`);
