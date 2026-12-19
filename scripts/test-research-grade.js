import assert from 'node:assert';
import {
  PRESETS,
  stepDOPRI45,
  evaluateDenseHermite,
  advanceSimulationFrame,
  runBatchSweep,
  batchSweepToCSV,
  vSub,
  vDot,
} from '../src/physics/index.js';

console.log('🧪 Starting Research-Grade Roadmap Test Suite...\n');

// 1. DOPRI45 5th-order accuracy & dense output
{
  const masses = [0.5, 0.5];
  const s0 = { pos: [[-0.5, 0, 0], [0.5, 0, 0]], vel: [[0, -0.5, 0], [0, 0.5, 0]] };
  const T = Math.PI * 2;
  const steps = 64;
  const dt = T / steps;
  let s = JSON.parse(JSON.stringify(s0));
  let midDenseErr = 0;

  for (let i = 0; i < steps; i++) {
    const out = stepDOPRI45(s, masses, 1, dt, { softeningSq: 0 });
    if (i === 0) {
      const mid = evaluateDenseHermite(out.dense, 0.5);
      const tMid = dt * 0.5;
      const exMid = [-0.5 * Math.cos(tMid), -0.5 * Math.sin(tMid), 0];
      midDenseErr = Math.sqrt(vDot(vSub(mid.pos[0], exMid), vSub(mid.pos[0], exMid)));
    }
    s = out.result;
  }
  const finalErr = Math.sqrt(vDot(vSub(s.pos[0], s0.pos[0]), vSub(s.pos[0], s0.pos[0])));
  assert(finalErr < 1e-7, `DOPRI45 1-orbit error expected < 1e-7, got ${finalErr}`);
  assert(midDenseErr < 1e-6, `DOPRI45 dense Hermite midpoint error expected < 1e-6, got ${midDenseErr}`);

  // Translation & Galilean boost invariance
  const f8 = PRESETS.figureEight();
  const base = stepDOPRI45(f8.state, f8.masses, 1, 0.02, { softeningSq: 0 });
  const sb = stepDOPRI45(
    {
      pos: f8.state.pos.map((p) => [p[0] + 10, p[1] - 5, p[2] + 3]),
      vel: f8.state.vel.map((v) => [v[0] + 2, v[1] - 1.5, v[2] + 0.5]),
    },
    f8.masses,
    1,
    0.02,
    { softeningSq: 0 }
  );
  assert(Math.abs(base.err - sb.err) < 1e-9, `DOPRI45 error must be frame-invariant: ${base.err} vs ${sb.err}`);
  console.log(`  ✅ PASS: DOPRI45 5th-order accuracy (${finalErr.toExponential(1)}), dense output (${midDenseErr.toExponential(1)}), frame invariance`);
}

// 2. simulationClock with adaptiveMethod = 'dopri45'
{
  const f8 = PRESETS.figureEight();
  const sim = {
    running: true,
    state: JSON.parse(JSON.stringify(f8.state)),
    masses: [...f8.masses],
    G: 1,
    softeningSq: 0,
    dt: 0.02,
    dtMin: 1e-5,
    dtMax: 0.05,
    tolerance: 1e-6,
    speed: 1,
    simTime: 0,
    simAccum: 0,
    adaptiveOn: true,
    adaptiveMethod: 'dopri45',
    integrator: 'rk4',
  };
  const res = advanceSimulationFrame(sim, { frameDt: 0.04 });
  assert(res.substeps > 0 && !res.adaptiveFailure, 'DOPRI45 clock advance should succeed');
  console.log('  ✅ PASS: simulationClock DOPRI45 adaptive dispatch');
}

// 3. Deterministic seeded Monte Carlo batch sweep + CSV export
{
  const f8 = PRESETS.figureEight();
  const sw1 = runBatchSweep({ baseState: f8.state, masses: f8.masses, runs: 4, seed: 42, duration: 0.5 });
  const sw2 = runBatchSweep({ baseState: f8.state, masses: f8.masses, runs: 4, seed: 42, duration: 0.5 });
  assert.strictEqual(sw1.runs.length, 4);
  assert.strictEqual(sw1.summary.meanDivergence, sw2.summary.meanDivergence, 'Same seed must produce identical sweep');
  const csv = batchSweepToCSV(sw1);
  assert.strictEqual(csv.split('\n').length, 5, 'CSV should have header + 4 rows');
  console.log('  ✅ PASS: Seeded Monte Carlo batch sweep & CSV export\n');
}

console.log('🎉 All Research-Grade Roadmap tests passed!');
