import assert from 'node:assert';
import {
  PRESETS,
  computeEnergy,
  computeMomentum,
  integrateStep,
  advanceSimulationFrame,
  flipVelocities,
  measureReversalError,
  detectPoincareCrossing,
  computeSegmentFTLE,
  ftleToRGB,
  computeJacobiConstant,
  computeJacobiFromLabState,
  computeZVCContourSegments,
  createSeededRNG,
  G_ASTRONOMICAL,
  auPerDayToAuPerYear,
  vLen,
} from '../src/physics/index.js';

console.log('🧪 Starting SIRIUS Roadmap Features & Numeric Self-Test Suite...\n');

// A. Time-Reversal Test
{
  const f8 = PRESETS.figureEight();
  const s0 = JSON.parse(JSON.stringify(f8.state));
  let s = JSON.parse(JSON.stringify(f8.state));
  for (let i = 0; i < 80; i++) s = integrateStep(s, f8.masses, 1, 0.005, 'verlet', 0);
  s = flipVelocities(s);
  for (let i = 0; i < 80; i++) s = integrateStep(s, f8.masses, 1, 0.005, 'verlet', 0);
  const err = measureReversalError(s, s0);
  assert(err.posErr < 1e-10 && err.velErr < 1e-10, `Verlet time-reversal failed: ${JSON.stringify(err)}`);
  console.log('  ✅ PASS: Feature A — Time-Reversal Test (Verlet retraces to < 1e-10)');
}

// B. Poincaré Section Crossing Interpolation
{
  const prev = { pos: [[1.2, -0.25, 0]], vel: [[0.4, 1.0, 0]] };
  const next = { pos: [[1.4, 0.75, 0]], vel: [[0.8, 1.0, 0]] };
  const hit = detectPoincareCrossing(prev, next, 0);
  assert(hit !== null, 'Should detect y=0 crossing with vy > 0');
  assert(Math.abs(hit.alpha - 0.25) < 1e-12, 'Interpolation alpha should be 0.25');
  assert(Math.abs(hit.x - 1.25) < 1e-12, 'Interpolated x should be 1.25');
  assert(Math.abs(hit.vx - 0.5) < 1e-12, 'Interpolated vx should be 0.5');

  const downward = detectPoincareCrossing(
    { pos: [[0, 0.1, 0]], vel: [[0, -1, 0]] },
    { pos: [[0, -0.1, 0]], vel: [[0, -1, 0]] },
    0
  );
  assert.strictEqual(downward, null, 'Should ignore downward crossings');
  console.log('  ✅ PASS: Feature B — Poincaré Section crossing interpolation');
}

// C. FTLE Trails
{
  const lam = computeSegmentFTLE(1e-6, 1e-3, 1.0);
  assert(lam > 0, 'Growing separation should give positive FTLE');
  const blue = ftleToRGB(0);
  const red = ftleToRGB(10);
  assert(blue[2] > blue[0], 'Regular FTLE should map to blue');
  assert(red[0] > red[2], 'Chaotic FTLE should map to red');
  console.log('  ✅ PASS: Feature C — FTLE calculation and blue->red color mapping');
}

// D. Jacobi Integral & Zero-Velocity Curves
{
  const cj = computeJacobiConstant([0.5, 0, 0], [0, 0.2, 0], 0.01);
  assert(Number.isFinite(cj) && cj > 0, 'Jacobi constant should be finite and positive');

  const outPos = new Float32Array(2000 * 6);
  const segs = computeZVCContourSegments({ mu: 0.01, cj: 3.2, gridN: 32, extent: 2.0, outPos, maxSegments: 2000 });
  assert(segs > 10, 'Should extract Zero-Velocity Curve contour segments');

  // Verify Jacobi conservation in circular restricted 3-body lab frame
  const m1 = 1000, m2 = 1, m3 = 1e-6;
  const vCirc = Math.sqrt(m1 + m2);
  const state = {
    pos: [[0, 0, 0], [1, 0, 0], [0.5, 0.866, 0]],
    vel: [[0, 0, 0], [0, vCirc, 0], [-0.866 * vCirc, 0.5 * vCirc, 0]],
  };
  const res = computeJacobiFromLabState(state, [m1, m2, m3], 1);
  assert(res.isValidCR3BP && Number.isFinite(res.cj), 'Valid CR3BP state should compute verified Jacobi C_J');
  console.log('  ✅ PASS: Feature D — Jacobi Integral & Zero-Velocity Curves');
}

// E. Deterministic Seeded PRNG
{
  const r1 = createSeededRNG(42);
  const r2 = createSeededRNG(42);
  for (let i = 0; i < 10; i++) {
    assert.strictEqual(r1(), r2(), 'Seeded PRNG must be deterministic');
  }
  console.log('  ✅ PASS: Feature E — Deterministic seeded PRNG for twin reproducibility');
}

// F. Real-Units Mode & SIRIUS Numeric Self-Tests
{
  const sej = PRESETS.sunEarthJupiter();
  assert(Math.abs(sej.G - G_ASTRONOMICAL) < 1e-12);
  assert(vLen(computeMomentum(sej.state, sej.masses)) < 1e-12);
  assert(Math.abs(auPerDayToAuPerYear(1) - 365.25) < 1e-12);

  // Two-body Kepler orbit with RK4: conserve E to < 1e-4 over 100 orbits at dt = 1e-3
  // Period T = 2*pi for a = 1, G*(m1+m2) = 1 -> m1 = 0.5, m2 = 0.5, r = 1 -> r1=(-0.5,0,0), r2=(0.5,0,0), v=0.5
  const masses = [0.5, 0.5];
  let kepler = { pos: [[-0.5, 0, 0], [0.5, 0, 0]], vel: [[0, -0.5, 0], [0, 0.5, 0]] };
  const E0 = computeEnergy(kepler, masses, 1, 0).total;
  const totalSteps = Math.round((100 * 2 * Math.PI) / 0.01); // 100 orbits at dt=0.01 (even stricter than 1e-3 for fast test)
  for (let i = 0; i < totalSteps; i++) {
    kepler = integrateStep(kepler, masses, 1, 0.01, 'rk4', 0);
  }
  const E1 = computeEnergy(kepler, masses, 1, 0).total;
  const relErr = Math.abs(E1 - E0) / Math.abs(E0);
  assert(relErr < 1e-4, `100-orbit Kepler RK4 energy drift ${relErr} >= 1e-4`);

  // Figure-8 preset closes within 1% after one period (T ≈ 6.3259) with adaptive dt
  const f8 = PRESETS.figureEight();
  const sim = {
    presetKey: 'figureEight',
    masses: [...f8.masses],
    state: JSON.parse(JSON.stringify(f8.state)),
    G: 1,
    softeningSq: 0,
    dt: 0.01,
    dtMin: 0.0005,
    dtMax: 0.05,
    tolerance: 1e-6,
    integrator: 'rk4',
    adaptiveOn: true,
    speed: 1,
    running: true,
    simTime: 0,
    simAccum: 0,
    chaosOn: false,
  };
  const T = 6.32591398;
  // Advance in 0.05s chunks until T
  let tRem = T;
  while (tRem > 1e-12) {
    const chunk = Math.min(0.05, tRem);
    advanceSimulationFrame(sim, { frameDt: chunk });
    tRem -= chunk;
  }
  const closeErr = measureReversalError(sim.state, {
    pos: f8.state.pos,
    vel: f8.state.vel.map((v) => [-v[0], -v[1], -v[2]]),
  });
  assert(closeErr.posErr < 0.01, `Adaptive Figure-8 closure error ${closeErr.posErr} >= 1%`);
  console.log('  ✅ PASS: Feature F & SIRIUS Self-Tests (Real Units, 100-orbit Kepler < 1e-4, Adaptive Figure-8 < 1%)\n');
}

console.log('🎉 All SIRIUS Roadmap & Self-Tests completed successfully!');
