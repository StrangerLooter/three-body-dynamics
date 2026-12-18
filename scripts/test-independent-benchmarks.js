import assert from 'node:assert';
import {
  vSub,
  vDot,
  computeEnergy,
  integrateStep,
  PRESETS,
} from '../src/physics/index.js';

console.log('🧪 Starting Independent Scientific Benchmarks Test Suite...\n');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

function statePosErr(sA, sB) {
  return Math.sqrt(
    sA.pos.reduce((acc, p, i) => acc + vDot(vSub(p, sB.pos[i]), vSub(p, sB.pos[i])), 0)
  );
}

function stateVelErr(sA, sB) {
  return Math.sqrt(
    sA.vel.reduce((acc, v, i) => acc + vDot(vSub(v, sB.vel[i]), vSub(v, sB.vel[i])), 0)
  );
}

// 1. Independent Two-Body Circular Kepler Analytical Reference & Verlet 2nd-Order Convergence
test('Two-Body Circular Kepler Reference & Velocity Verlet 2nd-Order Convergence', () => {
  // Two equal masses m1=m2=1, G=1, separation R=2 -> r1=(-1,0,0), r2=(1,0,0)
  // Centripetal: v^2 / 1 = G*m / R^2 = 1/4 => v = 0.5, omega = 0.5, period T = 4*pi
  const masses = [1, 1];
  const G = 1;
  const omega = 0.5;
  const T = (2 * Math.PI) / omega; // 4*pi

  const analyticalState = (t) => {
    const c = Math.cos(omega * t);
    const s = Math.sin(omega * t);
    return {
      pos: [
        [-c, -s, 0],
        [c, s, 0],
      ],
      vel: [
        [omega * s, -omega * c, 0],
        [-omega * s, omega * c, 0],
      ],
    };
  };

  const runVerlet = (steps) => {
    let state = analyticalState(0);
    const dt = T / steps;
    for (let i = 0; i < steps; i++) {
      state = integrateStep(state, masses, G, dt, 'verlet', 0);
    }
    const exact = analyticalState(T);
    return {
      posErr: statePosErr(state, exact),
      velErr: stateVelErr(state, exact),
    };
  };

  const e1 = runVerlet(200);
  const e2 = runVerlet(400);
  const ratio = e1.posErr / e2.posErr;
  assert(ratio > 3.7 && ratio < 4.3, `Velocity Verlet 2nd-order ratio expected ~4, got ${ratio}`);
  assert(e2.posErr < 1e-3 && e2.velErr < 1e-3, 'Circular Kepler position/velocity error too high');
});

// 2. Independent Two-Body Eccentric Kepler Reference (Newton-Raphson on M = E - e sin E)
test('Two-Body Eccentric Kepler Analytical Reference (e = 0.5)', () => {
  const masses = [1, 1];
  const G = 1;
  const muTotal = 2; // G*(m1+m2)
  const a = 1.0;
  const e = 0.5;
  const n = Math.sqrt(muTotal / (a * a * a)); // mean motion

  // Solve Kepler's equation M = E - e*sin(E) independently
  const solveKepler = (M) => {
    let E = M;
    for (let k = 0; k < 20; k++) {
      E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    }
    return E;
  };

  const exactEccentricBarycentric = (t) => {
    const M = n * t;
    const E = solveKepler(M);
    const cosE = Math.cos(E);
    const sinE = Math.sin(E);
    const r = a * (1 - e * cosE);
    const xRel = a * (cosE - e);
    const yRel = a * Math.sqrt(1 - e * e) * sinE;
    const factor = (n * a * a) / r;
    const vxRel = -factor * sinE;
    const vyRel = factor * Math.sqrt(1 - e * e) * cosE;
    // Equal masses -> r1 = -0.5*rRel, r2 = +0.5*rRel
    return {
      pos: [
        [-0.5 * xRel, -0.5 * yRel, 0],
        [0.5 * xRel, 0.5 * yRel, 0],
      ],
      vel: [
        [-0.5 * vxRel, -0.5 * vyRel, 0],
        [0.5 * vxRel, 0.5 * vyRel, 0],
      ],
    };
  };

  const tTarget = 1.5;
  const steps = 600;
  const dt = tTarget / steps;
  let state = exactEccentricBarycentric(0);
  for (let i = 0; i < steps; i++) {
    state = integrateStep(state, masses, G, dt, 'rk4', 0);
  }
  const exact = exactEccentricBarycentric(tTarget);
  assert(statePosErr(state, exact) < 1e-7, `Eccentric Kepler posErr=${statePosErr(state, exact)}`);
  assert(stateVelErr(state, exact) < 1e-7, `Eccentric Kepler velErr=${stateVelErr(state, exact)}`);
});

// 3. Long-Duration Energy Behavior: Symplectic Verlet vs RK4
test('Long-Duration Energy Behavior (Symplectic Verlet Bounded vs RK4)', () => {
  const f8 = PRESETS.figureEight();
  const masses = [...f8.masses];
  const dt = 0.01;
  const steps = 4000; // ~6.3 periods

  let sVerlet = JSON.parse(JSON.stringify(f8.state));
  let sRK4 = JSON.parse(JSON.stringify(f8.state));
  const E0 = computeEnergy(sVerlet, masses, 1, 0).total;

  let maxVerletErr = 0;
  for (let i = 0; i < steps; i++) {
    sVerlet = integrateStep(sVerlet, masses, 1, dt, 'verlet', 0);
    sRK4 = integrateStep(sRK4, masses, 1, dt, 'rk4', 0);
    if (i % 100 === 0) {
      const eV = Math.abs(computeEnergy(sVerlet, masses, 1, 0).total - E0);
      if (eV > maxVerletErr) maxVerletErr = eV;
    }
  }
  const finalRK4Err = Math.abs(computeEnergy(sRK4, masses, 1, 0).total - E0);
  assert(maxVerletErr < 5e-3, `Verlet energy should remain bounded, maxErr=${maxVerletErr}`);
  assert(finalRK4Err < 1e-4, `RK4 energy drift too high: ${finalRK4Err}`);
});

// 4. Figure-8 Position & Velocity Recurrence with Timestep Refinement
test('Figure-8 Position & Velocity Recurrence with Timestep Refinement', () => {
  const f8 = PRESETS.figureEight();
  const T = 6.32591398;

  const run = (steps) => {
    let s = JSON.parse(JSON.stringify(f8.state));
    const dt = T / steps;
    for (let i = 0; i < steps; i++) {
      s = integrateStep(s, f8.masses, 1, dt, 'rk4', 0);
    }
    return {
      posErr: statePosErr(s, f8.state),
      velErr: stateVelErr(s, f8.state),
    };
  };

  const coarse = run(150);
  const fine = run(300);
  assert(fine.posErr < coarse.posErr, 'Timestep refinement must reduce Figure-8 position return error');
  assert(fine.velErr < coarse.velErr, 'Timestep refinement must reduce Figure-8 velocity return error');
  assert(fine.posErr < 1e-4 && fine.velErr < 1e-4, 'Fine Figure-8 recurrence should be < 1e-4');
});

// 5. Translation, Rotation, Galilean Boost & Permutation Invariance
test('Translation, Rotation, Galilean Boost & Body Permutation Invariance', () => {
  const f8 = PRESETS.figureEight();
  const masses = [...f8.masses];
  const dt = 0.005;
  const steps = 100;
  const T = dt * steps;

  let base = JSON.parse(JSON.stringify(f8.state));
  for (let i = 0; i < steps; i++) base = integrateStep(base, masses, 1, dt, 'rk4', 0);

  // Translation invariance
  const shift = [3.2, -1.7, 0.9];
  let trans = {
    pos: f8.state.pos.map((p) => [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]]),
    vel: f8.state.vel.map((v) => [...v]),
  };
  for (let i = 0; i < steps; i++) trans = integrateStep(trans, masses, 1, dt, 'rk4', 0);
  const transBack = {
    pos: trans.pos.map((p) => [p[0] - shift[0], p[1] - shift[1], p[2] - shift[2]]),
    vel: trans.vel,
  };
  assert(statePosErr(transBack, base) < 1e-12, 'Translation invariance violated');

  // Rotation covariance (around z-axis by theta)
  const theta = 0.73;
  const rotVec = (v) => [
    v[0] * Math.cos(theta) - v[1] * Math.sin(theta),
    v[0] * Math.sin(theta) + v[1] * Math.cos(theta),
    v[2],
  ];
  let rot = {
    pos: f8.state.pos.map(rotVec),
    vel: f8.state.vel.map(rotVec),
  };
  for (let i = 0; i < steps; i++) rot = integrateStep(rot, masses, 1, dt, 'rk4', 0);
  const baseRot = { pos: base.pos.map(rotVec), vel: base.vel.map(rotVec) };
  assert(statePosErr(rot, baseRot) < 1e-12, 'Rotation covariance violated');

  // Galilean boost invariance
  const boost = [0.4, -0.25, 0.15];
  let boosted = {
    pos: f8.state.pos.map((p) => [...p]),
    vel: f8.state.vel.map((v) => [v[0] + boost[0], v[1] + boost[1], v[2] + boost[2]]),
  };
  for (let i = 0; i < steps; i++) boosted = integrateStep(boosted, masses, 1, dt, 'rk4', 0);
  const unboosted = {
    pos: boosted.pos.map((p) => [p[0] - boost[0] * T, p[1] - boost[1] * T, p[2] - boost[2] * T]),
    vel: boosted.vel.map((v) => [v[0] - boost[0], v[1] - boost[1], v[2] - boost[2]]),
  };
  assert(statePosErr(unboosted, base) < 1e-12, 'Galilean boost invariance violated');

  // Body permutation invariance: swap bodies (0, 1, 2) -> (1, 2, 0)
  const perm = [1, 2, 0];
  let pState = {
    pos: perm.map((idx) => [...f8.state.pos[idx]]),
    vel: perm.map((idx) => [...f8.state.vel[idx]]),
  };
  const pMasses = perm.map((idx) => masses[idx]);
  for (let i = 0; i < steps; i++) pState = integrateStep(pState, pMasses, 1, dt, 'rk4', 0);
  const unperm = {
    pos: [pState.pos[2], pState.pos[0], pState.pos[1]],
    vel: [pState.vel[2], pState.vel[0], pState.vel[1]],
  };
  assert(statePosErr(unperm, base) < 1e-12, 'Body permutation invariance violated');
});

console.log(`\n🎉 All ${passed} Independent Scientific Benchmarks Passed Successfully!\n`);
