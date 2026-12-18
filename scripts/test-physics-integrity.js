import assert from 'node:assert';
import {
  vAdd,
  vSub,
  vScale,
  vDot,
  vCross,
  vLen,
  SOFTENING_LENGTH,
  SOFTENING_SQ,
  computeAccelerations,
  computePotentialAt,
  computePotentialAtCoords,
  PhysicsSingularityError,
  computeEnergy,
  computeMomentum,
  computeAngularMomentum,
  integrateStep,
  stepDoubling,
  computeNextAdaptiveDt,
  computeLagrangePoints,
  solveCR3BPLagrange,
  verifyCircularPrimaryAssumptions,
  computeCR3BPResidual,
  isTriangularStable,
  computePhaseSpaceSeparation,
  renormalizeTwinState,
  integrateFieldLines,
  computePotentialContours,
  stepTestParticleRK4,
  PRESETS,
} from '../src/physics/index.js';

console.log('🧪 Starting Physics & Mathematical Integrity Test Suite...\n');

let passedTests = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

// ─────────────────────────────────────────────────────────────
// 1. Vector Math Integrity
// ─────────────────────────────────────────────────────────────
test('Vector Addition, Subtraction, and Scaling', () => {
  const a = [1, 2, 3];
  const b = [4, 5, 6];
  assert.deepStrictEqual(vAdd(a, b), [5, 7, 9]);
  assert.deepStrictEqual(vSub(b, a), [3, 3, 3]);
  assert.deepStrictEqual(vScale(a, 2), [2, 4, 6]);
  assert.strictEqual(vDot(a, b), 4 + 10 + 18);
  assert.strictEqual(vLen([3, 4, 0]), 5);
});

test('Vector Cross Product Right-Hand Rule', () => {
  const x = [1, 0, 0];
  const y = [0, 1, 0];
  const z = vCross(x, y);
  assert.deepStrictEqual(z, [0, 0, 1]);
});

// ─────────────────────────────────────────────────────────────
// 2. Gravitational Potential Math
// ─────────────────────────────────────────────────────────────
test('computePotentialAtCoords matches computePotentialAt (Zero-Allocation Equivalence)', () => {
  const positions = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ];
  const masses = [1, 1, 1];
  const G = 1;
  const point = [0.5, 0.5, 0.5];

  const uOld = computePotentialAt(point, positions, masses, G);
  const uNew = computePotentialAtCoords(point[0], point[1], point[2], positions, masses, G);

  assert(Math.abs(uOld - uNew) < 1e-12, `Potentials differ: ${uOld} vs ${uNew}`);
  assert(Number.isFinite(uNew) && uNew < 0, 'Potential must be negative and finite');
});

// ─────────────────────────────────────────────────────────────
// 3. Conservation of Energy in RK4
// ─────────────────────────────────────────────────────────────
test('Figure-8 Orbit Energy Conservation over 100 RK4 Steps', () => {
  const f8 = PRESETS.figureEight();
  let state = JSON.parse(JSON.stringify(f8.state));
  const masses = [...f8.masses];
  const G = f8.G || 1;
  const dt = 0.005;

  const initialE = computeEnergy(state, masses, G).total;

  for (let step = 0; step < 100; step++) {
    state = integrateStep(state, masses, G, dt, 'rk4');
  }

  const finalE = computeEnergy(state, masses, G).total;
  const dE = Math.abs(finalE - initialE);
  const relError = dE / Math.abs(initialE);

  // RK4 4th order accuracy check
  assert(relError < 1e-4, `RK4 energy drift too high: relative error = ${relError}`);
});

// ─────────────────────────────────────────────────────────────
// 4. Conservation of Linear and Angular Momentum
// ─────────────────────────────────────────────────────────────
test('Angular Momentum Conservation in Velocity Verlet', () => {
  const f8 = PRESETS.figureEight();
  let state = JSON.parse(JSON.stringify(f8.state));
  const masses = [...f8.masses];
  const G = f8.G || 1;
  const dt = 0.005;

  const L0 = computeAngularMomentum(state, masses);

  for (let step = 0; step < 100; step++) {
    state = integrateStep(state, masses, G, dt, 'verlet');
  }

  const L1 = computeAngularMomentum(state, masses);
  assert(Math.abs(L1[0] - L0[0]) < 1e-6);
  assert(Math.abs(L1[1] - L0[1]) < 1e-6);
  assert(Math.abs(L1[2] - L0[2]) < 1e-6);
});

// ─────────────────────────────────────────────────────────────
// 5. Lagrange Points Calculation
// ─────────────────────────────────────────────────────────────
test('Lagrange Points Solver (L1 to L5 exist and are non-null)', () => {
  const positions = [
    [-1, 0, 0],
    [1, 0, 0],
    [0, 2, 0],
  ];
  const masses = [10, 1, 0.001];
  const G = 1;

  const lPoints = computeLagrangePoints(positions, masses, G);
  assert(Array.isArray(lPoints), 'Lagrange points should return an array');
  assert(lPoints.length === 5, 'Should compute 5 Lagrange points (L1-L5)');
  for (let i = 0; i < 5; i++) {
    assert(lPoints[i] && Array.isArray(lPoints[i].pos), `Lagrange point ${i + 1} position must be valid array`);
    assert(lPoints[i].pos.every(Number.isFinite), `Lagrange point ${i + 1} must have finite coordinates`);
  }
  const mu = 1 / (10 + 1);
  for (let i = 0; i < 3; i++) {
    const residual = Math.abs(computeCR3BPResidual(lPoints[i].xNorm, mu));
    assert(residual < 1e-10, `L${i + 1} CR3BP residual too large: ${residual}`);
  }
});

test('Lagrange Stability Classification Follows Gascheau Criterion', () => {
  // Equal masses -> Gascheau ratio 1/3 > 1/27 -> NOT linearly stable
  assert.strictEqual(isTriangularStable(1, 1, 1), false, 'Equal 3-body masses must not be linearly stable');
  const eqPoints = computeLagrangePoints([[-1, 0, 0], [1, 0, 0], [0, 2, 0]], [1, 1, 0.001]);
  assert(!eqPoints[3].stability.includes('Linearly Stable'), 'Equal primary pair L4 must not be labeled Linearly Stable');

  // Sun-Jupiter mass ratio (~1000:1) -> mu*(1-mu) < 1/27 -> Linearly Stable when CR3BP circularity is verified
  assert.strictEqual(isTriangularStable(1000, 1, 0), true, 'Restricted Trojan mass ratio must be linearly stable');
  const trojanPoints = solveCR3BPLagrange({ m1: 1000, m2: 1, p1: [0, 0, 0], p2: [1, 0, 0], isCircularVerified: true });
  assert(trojanPoints[3].stability.includes('Linearly Stable'), 'Verified Trojan L4 should be labeled Linearly Stable');
});

test('Pair-Force Symmetry & Net Internal Force Zero', () => {
  const positions = [[0.2, -0.4, 0.1], [-1.1, 0.7, -0.3], [0.5, 1.2, 0.4]];
  const masses = [2.3, 0.9, 1.7];
  const acc = computeAccelerations(positions, masses, 1.0);
  let netForce = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    netForce = vAdd(netForce, vScale(acc[i], masses[i]));
  }
  assert(vLen(netForce) < 1e-13, `Net internal force must be zero, got ${vLen(netForce)}`);
});

test('Softening Consistency & Potential-Gradient Finite-Difference Check', () => {
  assert.strictEqual(SOFTENING_SQ, SOFTENING_LENGTH * SOFTENING_LENGTH);
  const positions = [[0, 0, 0], [1.2, 0.3, -0.2]];
  const masses = [2.0, 1.5];
  const point = [0.4, -0.5, 0.3];
  const h = 1e-6;

  // Compute numerical -grad(U) at point
  const grad = [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const pPlus = [...point];
    const pMinus = [...point];
    pPlus[axis] += h;
    pMinus[axis] -= h;
    const uPlus = computePotentialAt(pPlus, positions, masses, 1.0, SOFTENING_SQ);
    const uMinus = computePotentialAt(pMinus, positions, masses, 1.0, SOFTENING_SQ);
    grad[axis] = -(uPlus - uMinus) / (2 * h);
  }

  // Test particle acceleration at point matches -grad(U)
  const accAll = computeAccelerations([...positions, point], [...masses, 1.0], 1.0, SOFTENING_SQ);
  const diff = vLen(vSub(accAll[2], grad));
  assert(diff < 1e-8, `Acceleration disagrees with -grad(U): diff=${diff}`);
});

test('Linear Momentum Conservation in RK4', () => {
  const f8 = PRESETS.figureEight();
  let state = JSON.parse(JSON.stringify(f8.state));
  const masses = [...f8.masses];
  const p0 = computeMomentum(state, masses);
  for (let i = 0; i < 200; i++) {
    state = integrateStep(state, masses, 1, 0.005, 'rk4');
  }
  const p1 = computeMomentum(state, masses);
  assert(vLen(vSub(p1, p0)) < 1e-12, `Linear momentum drifted: ${vLen(vSub(p1, p0))}`);
});

test('RK4 (4th-order) and Euler (1st-order) Convergence Rates', () => {
  const tri = PRESETS.lagrangeTriangle();
  const masses = [...tri.masses];
  const T = 0.4;

  // Reference solution with very fine RK4
  let ref = JSON.parse(JSON.stringify(tri.state));
  for (let i = 0; i < 4000; i++) {
    ref = integrateStep(ref, masses, 1, T / 4000, 'rk4');
  }

  const runMethod = (method, steps) => {
    let s = JSON.parse(JSON.stringify(tri.state));
    const dt = T / steps;
    for (let i = 0; i < steps; i++) s = integrateStep(s, masses, 1, dt, method);
    return Math.sqrt(s.pos.reduce((acc, p, idx) => acc + vDot(vSub(p, ref.pos[idx]), vSub(p, ref.pos[idx])), 0));
  };

  const errRK4_1 = runMethod('rk4', 20);
  const errRK4_2 = runMethod('rk4', 40);
  const ratioRK4 = errRK4_1 / errRK4_2;
  assert(ratioRK4 > 14 && ratioRK4 < 18, `RK4 convergence ratio expected ~16, got ${ratioRK4}`);

  const errEuler_1 = runMethod('euler', 200);
  const errEuler_2 = runMethod('euler', 400);
  const ratioEuler = errEuler_1 / errEuler_2;
  assert(ratioEuler > 1.8 && ratioEuler < 2.2, `Euler convergence ratio expected ~2, got ${ratioEuler}`);
});

test('Velocity Verlet Time Reversibility', () => {
  const f8 = PRESETS.figureEight();
  let state = JSON.parse(JSON.stringify(f8.state));
  const masses = [...f8.masses];
  const dt = 0.005;
  for (let i = 0; i < 100; i++) state = integrateStep(state, masses, 1, dt, 'verlet');
  for (let i = 0; i < 100; i++) state = integrateStep(state, masses, 1, -dt, 'verlet');
  const posErr = Math.sqrt(state.pos.reduce((acc, p, i) => acc + vDot(vSub(p, f8.state.pos[i]), vSub(p, f8.state.pos[i])), 0));
  assert(posErr < 1e-11, `Velocity Verlet reversibility error too high: ${posErr}`);
});

test('Figure-8 Planarity & One-Period Recurrence', () => {
  const f8 = PRESETS.figureEight();
  let state = JSON.parse(JSON.stringify(f8.state));
  const masses = [...f8.masses];
  const T = 6.32591398;
  const steps = 2000;
  const dt = T / steps;

  for (let i = 0; i < steps; i++) {
    state = integrateStep(state, masses, 1, dt, 'rk4', f8.softeningSq);
    for (let b = 0; b < 3; b++) {
      assert(Math.abs(state.pos[b][2]) < 1e-12, 'Figure-8 z position must stay zero');
      assert(Math.abs(state.vel[b][2]) < 1e-12, 'Figure-8 z velocity must stay zero');
    }
  }

  const returnErr = Math.sqrt(
    state.pos.reduce((acc, p, i) => acc + vDot(vSub(p, f8.state.pos[i]), vSub(p, f8.state.pos[i])), 0)
  );
  assert(returnErr < 1e-4, `Figure-8 one-period recurrence error too high: ${returnErr}`);
});

test('Chaos Twin Phase-Space Separation & Benettin Renormalization', () => {
  const f8 = PRESETS.figureEight();
  const stateA = JSON.parse(JSON.stringify(f8.state));
  const stateB = JSON.parse(JSON.stringify(f8.state));
  stateB.pos[0][0] += 1e-4;
  const sepBefore = computePhaseSpaceSeparation(stateA, stateB);
  assert(Math.abs(sepBefore - 1e-4) < 1e-12);
  const renorm = renormalizeTwinState(stateA, stateB, 1e-6);
  const sepAfter = computePhaseSpaceSeparation(stateA, renorm.stateB);
  assert(Math.abs(sepAfter - 1e-6) < 1e-12, `Renormalized separation expected 1e-6, got ${sepAfter}`);
  assert(renorm.logFactor > 0, 'Log factor should be positive when contracting larger separation');
});

// ─────────────────────────────────────────────────────────────
// 6. Presets Completeness Check
// ─────────────────────────────────────────────────────────────
test('All Orbital Presets Have Valid Initial Conditions', () => {
  const presetKeys = Object.keys(PRESETS);
  assert(presetKeys.length >= 4, 'Must have at least 4 presets');

  for (const key of presetKeys) {
    const p = typeof PRESETS[key] === 'function' ? PRESETS[key]() : PRESETS[key];
    assert(p.name, `Preset ${key} must have a name`);
    assert(p.masses && p.masses.length === 3, `Preset ${key} must have 3 masses`);
    assert(p.state && p.state.pos.length === 3, `Preset ${key} must have 3 positions`);
    assert(p.state && p.state.vel.length === 3, `Preset ${key} must have 3 velocities`);
    assert(p.masses.every((m) => typeof m === 'number' && m > 0), `Preset ${key} masses must be positive numbers`);
  }
});

test('Adaptive RK4 Step-Doubling Error Norm & Bounded Step Controller', () => {
  const f8 = PRESETS.figureEight();
  const resLoose = stepDoubling(f8.state, f8.masses, 1, 0.05, {
    softeningSq: f8.softeningSq,
    atol: 1e-4,
    rtol: 1e-4,
  });
  const resTight = stepDoubling(f8.state, f8.masses, 1, 0.05, {
    softeningSq: f8.softeningSq,
    atol: 1e-8,
    rtol: 1e-8,
  });
  assert(resTight.err > resLoose.err, 'Tighter tolerance must produce larger normalized error');
  assert(resTight.rawErr > 0, 'Raw phase-space error must be positive');

  const nextSmall = computeNextAdaptiveDt(0.05, 100.0, 0.0005, 0.02);
  const nextLarge = computeNextAdaptiveDt(0.01, 1e-10, 0.0005, 0.02);
  assert(nextSmall >= 0.0005 && nextSmall <= 0.02, 'Next dt must stay within [dtMin, dtMax]');
  assert(nextLarge >= 0.0005 && nextLarge <= 0.02, 'Next dt must stay within [dtMin, dtMax]');
  assert(nextSmall < 0.05 && nextLarge > 0.01, 'Controller must shrink on large error and grow on small error');
});

test('Exact Overlap Singularity Policy (softeningSq = 0 throws PhysicsSingularityError)', () => {
  const overlapPos = [[0, 0, 0], [0, 0, 0], [1, 0, 0]];
  const masses = [1, 1, 1];
  assert.throws(
    () => computeAccelerations(overlapPos, masses, 1, 0),
    (err) => err instanceof PhysicsSingularityError && err.code === 'PHYSICS_SINGULARITY',
    'computeAccelerations must throw PhysicsSingularityError on exact overlap with softeningSq=0'
  );
  assert.throws(
    () => computePotentialAt([0, 0, 0], overlapPos, masses, 1, 0),
    (err) => err instanceof PhysicsSingularityError && err.code === 'PHYSICS_SINGULARITY',
    'computePotentialAt must throw PhysicsSingularityError on exact overlap with softeningSq=0'
  );
  assert.throws(
    () => computeEnergy({ pos: overlapPos, vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] }, masses, 1, 0),
    (err) => err instanceof PhysicsSingularityError && err.code === 'PHYSICS_SINGULARITY',
    'computeEnergy must throw PhysicsSingularityError on exact overlap with softeningSq=0'
  );
  // With softeningSq > 0, no error is thrown
  const softenedAcc = computeAccelerations(overlapPos, masses, 1, SOFTENING_SQ);
  assert(softenedAcc[0].every(Number.isFinite));
});

test('CR3BP Solver Metadata, Limiting Mass Ratio & Unverified Estimate Labeling', () => {
  const verified = solveCR3BPLagrange({
    m1: 1000,
    m2: 0.01,
    p1: [0, 0, 0],
    p2: [1, 0, 0],
    isCircularVerified: true,
    angularFrequency: 1.0,
  });
  assert.strictEqual(verified.length, 5, 'Should return 5 CR3BP points at limiting mass ratio');
  assert.strictEqual(verified[0].meta.converged, true, 'L1 should report converged=true');
  assert(Math.abs(verified[0].meta.residual) < 1e-10, 'L1 residual should be < 1e-10');
  assert(Array.isArray(verified[0].meta.bracket) && verified[0].meta.bracket.length === 2);
  assert(verified[3].stability.includes('Linearly Stable'), 'Verified Trojan L4 should be Linearly Stable');

  const unverified = computeLagrangePoints([[0, 0, 0], [1, 0, 0]], [1000, 0.01]);
  assert(unverified[3].stability.includes('Unverified'), 'Live unverified estimate must not claim verified CR3BP stability');

  const invalid = solveCR3BPLagrange({ m1: 0, m2: 0, p1: [0, 0, 0], p2: [1, 0, 0] });
  assert.deepStrictEqual(invalid, [], 'Zero-mass primaries should return empty array');
});

test('Dimensionless 6N Phase-Space Separation Scaling (L*, T*)', () => {
  const stateA = { pos: [[0, 0, 0]], vel: [[0, 0, 0]] };
  const stateB = { pos: [[2, 0, 0]], vel: [[0, 4, 0]] };
  // L*=2 => dx/L* = 1; T*=0.5 => V*=L*/T*=4 => dv/V* = 1 => norm = sqrt(1 + 1) = sqrt(2)
  const norm = computePhaseSpaceSeparation(stateA, stateB, { LStar: 2, TStar: 0.5 });
  assert(Math.abs(norm - Math.SQRT2) < 1e-12, `Expected sqrt(2), got ${norm}`);
});

test('JPL J2000.0 Solar System Preset Provenance, Units & Barycentric Momentum', () => {
  const jpl = PRESETS.solarSystemJPL();
  assert(jpl.provenance && jpl.provenance.epoch.includes('2451544.5'), 'Must record J2000.0 epoch');
  assert(Math.abs(jpl.G - 4 * Math.PI * Math.PI) < 1e-12, 'Must use G = 4*pi^2 AU^3/(M_sun*yr^2)');
  const P = computeMomentum(jpl.state, jpl.masses);
  assert(vLen(P) < 1e-14, '3-body subset barycentric momentum must be zero');
});

test('CR3BP Circular Primary Assumption Verification', () => {
  // Exact circular restricted pair: m1=1000, m2=1, R=1, v_circ = sqrt(1001)
  const vCirc = Math.sqrt(1001);
  const circState = {
    pos: [[0, 0, 0], [1, 0, 0], [0, 2, 0]],
    vel: [[0, 0, 0], [0, vCirc, 0], [-0.5, 0, 0]],
  };
  const ok = verifyCircularPrimaryAssumptions(circState, [1000, 1, 1e-5], 1);
  assert.strictEqual(ok.verified, true, 'Exact circular restricted pair should pass verification');

  const eccState = {
    pos: [[0, 0, 0], [1, 0, 0], [0, 2, 0]],
    vel: [[0, 0, 0], [vCirc * 0.6, vCirc * 0.6, 0], [-0.5, 0, 0]],
  };
  const badEcc = verifyCircularPrimaryAssumptions(eccState, [1000, 1, 1e-5], 1);
  assert.strictEqual(badEcc.verified, false, 'Radial/non-circular primary motion must fail verification');

  const heavy3rd = verifyCircularPrimaryAssumptions(circState, [10, 5, 3], 1);
  assert.strictEqual(heavy3rd.verified, false, 'Non-negligible third body must fail verification');
});

test('Field Visualization: RK4 Field Lines, Marching-Squares Contours & Test-Particle Conservation', () => {
  const pos = [[0, 0, 0]];
  const masses = [1.0];
  const lineBuf = new Float32Array(200 * 6);
  const segs = integrateFieldLines({ positions: pos, masses, G: 1, softeningSq: 0, outPos: lineBuf, maxSegments: 200 });
  assert(segs > 10, 'Should integrate field line segments');
  assert(lineBuf.subarray(0, segs * 6).every(Number.isFinite));

  const contourBuf = new Float32Array(600 * 6);
  const cSegs = computePotentialContours({ positions: pos, masses, G: 1, softeningSq: 0, outPos: contourBuf, maxSegments: 600 });
  assert(cSegs > 10, 'Should extract marching-squares potential contours');

  // Test particle in circular orbit around central mass (r=1, v=1, G=1, m=1)
  const p = [1, 0, 0];
  const v = [0, 1, 0];
  const e0 = 0.5 * vDot(v, v) - 1.0 / vLen(p);
  for (let i = 0; i < 200; i++) {
    stepTestParticleRK4(p, v, pos, masses, 1, 0, 0.01);
  }
  const e1 = 0.5 * vDot(v, v) - 1.0 / vLen(p);
  assert(Math.abs(e1 - e0) < 1e-7, `Test particle RK4 energy drift too high: ${Math.abs(e1 - e0)}`);
});

console.log(`\n🎉 All ${passedTests} Physics & Math Integrity Tests Passed Successfully!\n`);
