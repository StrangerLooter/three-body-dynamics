import assert from 'node:assert';
import {
  PRESETS,
  SOFTENING_SQ,
  advanceSimulationFrame,
  stepDoubling,
  computeNextAdaptiveDt,
} from '../src/physics/index.js';

console.log('🧪 Starting Simulation Clock & Time Accounting Test Suite...\n');

function makeMockSim(presetKey = 'figureEight', overrides = {}) {
  const p = PRESETS[presetKey]();
  return {
    presetKey,
    masses: [...p.masses],
    state: JSON.parse(JSON.stringify(p.state)),
    G: 1,
    softeningSq: p.softeningSq ?? SOFTENING_SQ,
    dt: 0.005,
    dtMin: 0.0005,
    dtMax: 0.02,
    tolerance: 1e-6,
    integrator: 'rk4',
    adaptiveOn: false,
    speed: 1,
    running: true,
    simTime: 0,
    simAccum: 0,
    chaosOn: false,
    ...overrides,
  };
}

// 1. Exact time accounting across frames
{
  const sim = makeMockSim('figureEight', { speed: 2, dt: 0.004 });
  const frameDt = 0.016; // 16ms -> 0.032s sim time per frame
  for (let f = 0; f < 10; f++) {
    advanceSimulationFrame(sim, { frameDt });
  }
  const expectedTotal = 10 * frameDt * sim.speed;
  assert(
    Math.abs((sim.simTime + sim.simAccum) - expectedTotal) < 1e-12,
    `Time conservation failed: simTime+simAccum=${sim.simTime + sim.simAccum} vs expected=${expectedTotal}`
  );
  console.log('  ✅ PASS: Exact time accounting across frames (zero lost or double-counted time)');
}

// 2. Substep budget cap preserves backlog and drains cleanly
{
  const sim = makeMockSim('figureEight', { speed: 1, dt: 0.001 });
  const res1 = advanceSimulationFrame(sim, { frameDt: 0.05, maxSubsteps: 10 });
  assert.strictEqual(res1.substeps, 10, 'Should cap substeps at maxSubsteps=10');
  assert(Math.abs(sim.simTime - 0.01) < 1e-12, 'Should advance 10 * 0.001 = 0.01s');
  assert(Math.abs(sim.simAccum - 0.04) < 1e-12, 'Should preserve 0.04s unprocessed backlog');
  assert(sim.stepBudgetWarning && sim.stepBudgetWarning.includes('backlog'), 'Should set backlog warning');

  // Drain remaining 0.04s across 4 more frames with 0 new wall time
  for (let f = 0; f < 4; f++) {
    advanceSimulationFrame(sim, { frameDt: 0, maxSubsteps: 10 });
  }
  assert(Math.abs(sim.simTime - 0.05) < 1e-12, `Backlog should drain to 0.05s, got ${sim.simTime}`);
  assert(sim.simAccum < 1e-12, `Backlog should be 0 after draining, got ${sim.simAccum}`);
  console.log('  ✅ PASS: Substep budget preserves backlog and drains deterministically');
}

// 3. Pause/resume preserves state and backlog
{
  const sim = makeMockSim('figureEight', { speed: 1, dt: 0.005 });
  advanceSimulationFrame(sim, { frameDt: 0.02, maxSubsteps: 2 }); // advances 0.01, leaves 0.01
  sim.running = false;
  advanceSimulationFrame(sim, { frameDt: 0.05, maxSubsteps: 10 });
  assert(Math.abs(sim.simTime - 0.01) < 1e-12, 'Paused simulation must not advance simTime');
  assert(Math.abs(sim.simAccum - 0.01) < 1e-12, 'Paused simulation must not alter backlog');
  sim.running = true;
  advanceSimulationFrame(sim, { frameDt: 0, maxSubsteps: 10 });
  assert(Math.abs(sim.simTime - 0.02) < 1e-12, 'Resumed simulation must drain preserved backlog');
  console.log('  ✅ PASS: Pause and resume preserve simulation time and backlog');
}

// 4. Adaptive failure preserves pending backlog
{
  const sim = makeMockSim('figureEight', {
    adaptiveOn: true,
    dt: 0.01,
    dtMin: 0.01,
    dtMax: 0.02,
    tolerance: 1e-15, // Impossible at dt=0.01
  });
  const res = advanceSimulationFrame(sim, { frameDt: 0.05 });
  assert.strictEqual(res.adaptiveFailure, true, 'Should flag adaptiveFailure');
  assert.strictEqual(sim.running, false, 'Should pause on adaptive failure');
  assert(sim.simAccum > 0, 'Pending time backlog must be preserved diagnostically on adaptive failure');
  console.log('  ✅ PASS: Adaptive failure pauses and preserves pending backlog');
}

// 5. Priority 2: Adaptive validation, zero-body, non-finite error, terminal partial step, & twin sync
{
  const emptyRes = stepDoubling({ pos: [], vel: [] }, [], 1, 0.01);
  assert.strictEqual(emptyRes.err, 0, 'Zero-body stepDoubling should return err=0');

  assert.throws(
    () => stepDoubling({ pos: [[0, 0, 0]], vel: [[0, 0, 0]] }, [1], 1, 0.01, { atolPosition: 0 }),
    /Invalid absolute tolerances/,
    'Should reject non-positive atolPosition'
  );
  assert.throws(
    () => computeNextAdaptiveDt(0.01, 0.5, 0.02, 0.01),
    /Invalid timestep bounds/,
    'Should reject dtMin > dtMax'
  );
  assert.strictEqual(
    computeNextAdaptiveDt(0.01, NaN, 0.0005, 0.02),
    0.0005,
    'Non-finite error should return dtMin'
  );

  // Separate atolPosition / atolVelocity
  const f8 = PRESETS.figureEight();
  const resTightVel = stepDoubling(f8.state, f8.masses, 1, 0.05, {
    softeningSq: 0,
    atolPosition: 1e-3,
    atolVelocity: 1e-8,
    rtol: 0,
  });
  const resLooseVel = stepDoubling(f8.state, f8.masses, 1, 0.05, {
    softeningSq: 0,
    atolPosition: 1e-3,
    atolVelocity: 1e-3,
    rtol: 0,
  });
  assert(resTightVel.err > resLooseVel.err, 'Tighter atolVelocity must increase normalized error');

  // Terminal partial step (< dtMin) should complete without failing if accurate
  const simPartial = makeMockSim('figureEight', {
    adaptiveOn: true,
    dt: 0.005,
    dtMin: 0.001,
    dtMax: 0.02,
    tolerance: 1e-5,
    simAccum: 0.0002, // smaller than dtMin
  });
  const pRes = advanceSimulationFrame(simPartial, { frameDt: 0 });
  assert.strictEqual(pRes.adaptiveFailure, false, 'Accurate terminal partial step < dtMin should succeed');
  assert(Math.abs(simPartial.simTime - 0.0002) < 1e-12, 'Terminal partial step must advance exact remainder');

  // Chaos twin synchronization under adaptive mode
  const simTwin = makeMockSim('figureEight', {
    adaptiveOn: true,
    chaosOn: true,
    dt: 0.005,
    dtMin: 0.0005,
    dtMax: 0.02,
    tolerance: 1e-6,
  });
  const sysB = { state: JSON.parse(JSON.stringify(simTwin.state)) };
  sysB.state.pos[0][0] += 1e-6;
  advanceSimulationFrame(simTwin, { frameDt: 0.016, sysB });
  assert(Math.abs(simTwin.simTime - 0.016) < 1e-12, 'Adaptive twin run must reach exact requested time');
  assert(sysB.state.pos[0].every(Number.isFinite), 'Chaos twin state must remain finite');
  console.log('  ✅ PASS: Priority 2 adaptive validation, tolerances, partial steps & twin sync verified');
}

// 6. Collision, escape & non-finite state guards
{
  const simCol = makeMockSim('figureEight', { dt: 0.001 });
  simCol.state.pos[1] = [0.005, 0, 0]; // < 0.02 from body 0
  let collisionPair = null;
  let escapedBody = null;
  simCol.state.pos[2] = [100, 0, 0]; // > escapeRadius=50
  advanceSimulationFrame(simCol, {
    frameDt: 0.001,
    collisionRadius: 0.02,
    escapeRadius: 50,
    onCollisionEvent: (pair) => (collisionPair = pair),
    onEscapeEvent: (body) => (escapedBody = body),
  });
  assert.deepStrictEqual(collisionPair, [0, 1], 'Should fire onCollisionEvent for pair [0,1]');
  assert.strictEqual(escapedBody, 2, 'Should fire onEscapeEvent for body 2');
  console.log('  ✅ PASS: Collision and escape event callbacks verified\n');
}

console.log('🎉 All Simulation Clock tests completed successfully!');
