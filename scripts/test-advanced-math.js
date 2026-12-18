import assert from 'node:assert';
import {
  PRESETS,
  SOFTENING_SQ,
  PhysicsSingularityError,
  computeAccelerations,
  computeEnergy,
  integrateStep,
  stepDoubling,
  computeVariationalAcc,
  computeTangentLyapunov,
  computeJacobiFromLabState,
  computeCR3BPEffectivePotential,
  detectPoincareCrossing,
  toJacobiCoordinates,
  fromJacobiCoordinates,
  verifyCentralConfiguration,
  computeMonodromyMatrix,
  vSub,
  vDot,
} from '../src/physics/index.js';

console.log('🧪 Starting Master Prompt VI Advanced Mathematics Test Suite...\n');

// 1. Stage 2: Coordinate-independent adaptive error scaling (translation & Galilean boost invariance)
{
  const f8 = PRESETS.figureEight();
  const base = stepDoubling(f8.state, f8.masses, 1, 0.02, { softeningSq: 0, atolPosition: 1e-6, atolVelocity: 1e-6, rtol: 1e-5 });

  // Spatial translation + Galilean velocity boost
  const shift = [12.5, -7.3, 4.1];
  const boost = [3.0, -2.5, 1.2];
  const shiftedBoosted = {
    pos: f8.state.pos.map((p) => [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]]),
    vel: f8.state.vel.map((v) => [v[0] + boost[0], v[1] + boost[1], v[2] + boost[2]]),
  };
  const sbRes = stepDoubling(shiftedBoosted, f8.masses, 1, 0.02, { softeningSq: 0, atolPosition: 1e-6, atolVelocity: 1e-6, rtol: 1e-5 });
  assert(
    Math.abs(base.err - sbRes.err) < 1e-10,
    `Adaptive error must be invariant under translation & boost: ${base.err} vs ${sbRes.err}`
  );
  console.log('  ✅ PASS: Stage 2 — Adaptive error scaling is translation & Galilean-boost invariant');
}

// 2. Stage 3: Yoshida4 4th-order convergence across 3 resolutions & Symplectic Defect test
{
  const masses = [0.5, 0.5];
  const T = 0.8;
  const omega = 1.0; // r1=(-0.5,0,0), r2=(0.5,0,0), v=0.5, period = 2*pi
  const exactPos = (t) => [
    [-0.5 * Math.cos(omega * t), -0.5 * Math.sin(omega * t), 0],
    [0.5 * Math.cos(omega * t), 0.5 * Math.sin(omega * t), 0],
  ];
  const s0 = { pos: exactPos(0), vel: [[0, -0.5, 0], [0, 0.5, 0]] };

  const errForSteps = (steps) => {
    let s = JSON.parse(JSON.stringify(s0));
    const dt = T / steps;
    for (let i = 0; i < steps; i++) s = integrateStep(s, masses, 1, dt, 'yoshida4', 0);
    const ex = exactPos(T);
    return Math.sqrt(s.pos.reduce((acc, p, i) => acc + vDot(vSub(p, ex[i]), vSub(p, ex[i])), 0));
  };

  const e1 = errForSteps(16);
  const e2 = errForSteps(32);
  const e3 = errForSteps(64);
  const p1 = Math.log2(e1 / e2);
  const p2 = Math.log2(e2 / e3);
  assert(p1 > 3.8 && p1 < 4.2 && p2 > 3.8 && p2 < 4.2, `Yoshida4 order expected ~4, got ${p1.toFixed(2)}, ${p2.toFixed(2)}`);

  // Symplectic defect ||DPhi^T J DPhi - J||_max using central finite differences in canonical (q, p = m*v)
  const computeSymplecticDefect = (method, hStep) => {
    const z0 = { pos: [[-0.5, 0, 0], [0.5, 0, 0]], vel: [[0, -0.5, 0], [0, 0.5, 0]] };
    const m = [0.5, 0.5];
    const dim = 12; // 6N for N=2
    const epsFD = 1e-6;
    const toZ = (st) => [
      ...st.pos[0], ...st.pos[1],
      ...st.vel[0].map((v) => v * m[0]), ...st.vel[1].map((v) => v * m[1]),
    ];
    const fromZ = (z) => ({
      pos: [z.slice(0, 3), z.slice(3, 6)],
      vel: [z.slice(6, 9).map((p) => p / m[0]), z.slice(9, 12).map((p) => p / m[1])],
    });
    const zBase = toZ(z0);
    const DPhi = Array.from({ length: dim }, () => new Float64Array(dim));
    for (let col = 0; col < dim; col++) {
      const zp = [...zBase]; zp[col] += epsFD;
      const zm = [...zBase]; zm[col] -= epsFD;
      const fp = toZ(integrateStep(fromZ(zp), m, 1, hStep, method, 0));
      const fm = toZ(integrateStep(fromZ(zm), m, 1, hStep, method, 0));
      for (let row = 0; row < dim; row++) {
        DPhi[row][col] = (fp[row] - fm[row]) / (2 * epsFD);
      }
    }
    // Check DPhi^T J DPhi - J (where J_ij = +1 if j=i+6, -1 if i=j+6)
    let maxDef = 0;
    const half = 6;
    for (let i = 0; i < dim; i++) {
      for (let j = 0; j < dim; j++) {
        let sum = 0;
        for (let k = 0; k < half; k++) {
          sum += DPhi[k][i] * DPhi[k + half][j] - DPhi[k + half][i] * DPhi[k][j];
        }
        const expectedJ = j === i + half ? 1 : i === j + half ? -1 : 0;
        const d = Math.abs(sum - expectedJ);
        if (d > maxDef) maxDef = d;
      }
    }
    return maxDef;
  };

  const defVerlet = computeSymplecticDefect('verlet', 0.05);
  const defYoshida = computeSymplecticDefect('yoshida4', 0.05);
  const defRK4 = computeSymplecticDefect('rk4', 0.25);
  assert(defVerlet < 1e-8, `Verlet symplectic defect should be ~0, got ${defVerlet}`);
  assert(defYoshida < 1e-8, `Yoshida4 symplectic defect should be ~0, got ${defYoshida}`);
  assert(defRK4 > 1e-6, `RK4 should have non-zero symplectic defect, got ${defRK4}`);
  console.log(`  ✅ PASS: Stage 3 — Yoshida4 4th-order & Symplectic Defect (Verlet=${defVerlet.toExponential(1)}, Yoshida4=${defYoshida.toExponential(1)}, RK4=${defRK4.toExponential(1)})`);
}

// 3. Stage 4: Analytic variational Jacobian vs Finite Differences & Tangent-Linear MLE
{
  const f8 = PRESETS.figureEight();
  const deltaPos = [[0.1, -0.2, 0.05], [-0.05, 0.15, -0.02], [0.02, 0.03, 0.01]];
  const dAccAnalytic = computeVariationalAcc(f8.state.pos, deltaPos, f8.masses, 1, SOFTENING_SQ);
  const hFD = 1e-6;
  const posPlus = f8.state.pos.map((p, i) => [p[0] + hFD * deltaPos[i][0], p[1] + hFD * deltaPos[i][1], p[2] + hFD * deltaPos[i][2]]);
  const posMinus = f8.state.pos.map((p, i) => [p[0] - hFD * deltaPos[i][0], p[1] - hFD * deltaPos[i][1], p[2] - hFD * deltaPos[i][2]]);
  const accP = computeAccelerations(posPlus, f8.masses, 1, SOFTENING_SQ);
  const accM = computeAccelerations(posMinus, f8.masses, 1, SOFTENING_SQ);
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 3; k++) {
      const fd = (accP[i][k] - accM[i][k]) / (2 * hFD);
      assert(Math.abs(dAccAnalytic[i][k] - fd) < 1e-8, `Variational Jacobian mismatch at (${i},${k})`);
    }
  }

  const chaos = PRESETS.chaos();
  const tan = computeTangentLyapunov(chaos.state, { pos: [[1, 0, 0], [0, 0, 0], [0, 0, 0]], vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] }, chaos.masses, 1, 0.005, 400);
  assert(Number.isFinite(tan.lambda) && tan.renormCount === 20, 'Tangent-linear Benettin MLE must run 20 renormalizations');
  console.log('  ✅ PASS: Stage 4 — Analytic variational Jacobian matches FD (< 1e-8) & Tangent-Linear MLE');
}

// 4. Stage 5: 3D Inclined Rotating CR3BP Jacobi Invariance & Cubic Hermite Poincaré Convergence
{
  const m1 = 1000, m2 = 1, m3 = 1e-6;
  const vCirc = Math.sqrt(m1 + m2);
  const baseState = {
    pos: [[0, 0, 0], [1, 0, 0], [0.4, 0.7, 0.1]],
    vel: [[0, 0, 0], [0, vCirc, 0], [-0.5 * vCirc, 0.3 * vCirc, 0.2]],
  };
  const cjBase = computeJacobiFromLabState(baseState, [m1, m2, m3], 1);

  // Rotate entire 3D system around x-axis by 37 degrees
  const th = 0.645;
  const rotX = (v) => [v[0], v[1] * Math.cos(th) - v[2] * Math.sin(th), v[1] * Math.sin(th) + v[2] * Math.cos(th)];
  const inclinedState = { pos: baseState.pos.map(rotX), vel: baseState.vel.map(rotX) };
  const cjInc = computeJacobiFromLabState(inclinedState, [m1, m2, m3], 1);
  assert(Math.abs(cjBase.cj - cjInc.cj) < 1e-12, `3D inclined CR3BP Jacobi mismatch: ${cjBase.cj} vs ${cjInc.cj}`);

  assert.throws(
    () => computeCR3BPEffectivePotential(-0.01, 0, 0, 0.01),
    (e) => e instanceof PhysicsSingularityError,
    'Unclamped CR3BP potential at primary center must throw PhysicsSingularityError'
  );

  // Cubic Hermite Poincaré crossing accuracy on cosine/sine circular motion (r=1, omega=1 => y(t)=sin(t), x(t)=cos(t))
  // Exact crossing at t=0: x=1, vx=0
  const dt = 0.1;
  const t0 = -0.04, t1 = 0.06;
  const pState = { pos: [[Math.cos(t0), Math.sin(t0), 0]], vel: [[-Math.sin(t0), Math.cos(t0), 0]] };
  const nState = { pos: [[Math.cos(t1), Math.sin(t1), 0]], vel: [[-Math.sin(t1), Math.cos(t1), 0]] };
  const hit = detectPoincareCrossing(pState, nState, 0, dt);
  assert(Math.abs(hit.x - 1.0) < 1e-6 && Math.abs(hit.vx) < 1e-5, `Cubic Hermite Poincare accuracy failed: ${JSON.stringify(hit)}`);
  console.log('  ✅ PASS: Stage 5 — 3D inclined CR3BP invariance, singularity policy & cubic Hermite Poincare');
}

// 5. Stage 6: Reversible Jacobi Coordinates, Central Configuration & Monodromy Matrix
{
  const hier = PRESETS.hierarchical();
  const jac = toJacobiCoordinates(hier.state, hier.masses);
  const rec = fromJacobiCoordinates(jac, hier.masses);
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 3; k++) {
      assert(Math.abs(rec.pos[i][k] - hier.state.pos[i][k]) < 1e-14);
      assert(Math.abs(rec.vel[i][k] - hier.state.vel[i][k]) < 1e-14);
    }
  }

  const tri = PRESETS.lagrangeTriangle();
  const cc = verifyCentralConfiguration(tri.state.pos, tri.masses, 1, 0);
  assert(cc.isCentralConfig, `Lagrange triangle must satisfy central-configuration equation, res=${cc.maxResidual}`);

  const f8 = PRESETS.figureEight();
  const M = computeMonodromyMatrix(f8.state, f8.masses, 1, 6.32591398, 200, 0);
  assert.strictEqual(M.length, 18);
  assert(M[0].every(Number.isFinite), 'Monodromy matrix entries must be finite');
  console.log('  ✅ PASS: Stage 6 — Reversible Jacobi coordinates, central configuration & 18x18 monodromy matrix\n');
}

console.log('🎉 All Master Prompt VI Advanced Mathematics tests passed!');
