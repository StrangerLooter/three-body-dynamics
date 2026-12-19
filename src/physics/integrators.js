import { vAdd, vScale, SOFTENING_SQ } from './vectorMath.js';
import { computeAccelerations, derivative } from './gravity.js';

export function stateAdd(s1, s2, scale) {
  return {
    pos: s1.pos.map((p, i) => vAdd(p, vScale(s2.pos[i], scale))),
    vel: s1.vel.map((v, i) => vAdd(v, vScale(s2.vel[i], scale))),
  };
}

/**
 * Standard Forward Euler Integrator (First order)
 */
export function stepEuler(state, masses, G, dt, softeningSq = SOFTENING_SQ) {
  const d = derivative(state, masses, G, softeningSq);
  return stateAdd(state, d, dt);
}

/**
 * Velocity Verlet Symplectic Integrator (Second order)
 */
export function stepVelocityVerlet(state, masses, G, dt, softeningSq = SOFTENING_SQ) {
  const acc0 = computeAccelerations(state.pos, masses, G, softeningSq);
  const pos = state.pos.map((p, i) =>
    vAdd(vAdd(p, vScale(state.vel[i], dt)), vScale(acc0[i], 0.5 * dt * dt))
  );
  const acc1 = computeAccelerations(pos, masses, G, softeningSq);
  const vel = state.vel.map((v, i) =>
    vAdd(v, vScale(vAdd(acc0[i], acc1[i]), 0.5 * dt))
  );
  return { pos, vel };
}

/**
 * Classical Runge-Kutta 4th Order Integrator (RK4)
 */
export function stepRK4(state, masses, G, dt, softeningSq = SOFTENING_SQ) {
  const k1 = derivative(state, masses, G, softeningSq);
  const k2 = derivative(stateAdd(state, k1, dt / 2), masses, G, softeningSq);
  const k3 = derivative(stateAdd(state, k2, dt / 2), masses, G, softeningSq);
  const k4 = derivative(stateAdd(state, k3, dt), masses, G, softeningSq);

  const combine = (arr) =>
    state.pos.map((_, i) =>
      vScale(
        vAdd(
          vAdd(arr.k1[i], vScale(arr.k2[i], 2)),
          vAdd(vScale(arr.k3[i], 2), arr.k4[i])
        ),
        dt / 6
      )
    );

  const dPos = combine({ k1: k1.pos, k2: k2.pos, k3: k3.pos, k4: k4.pos });
  const dVel = combine({ k1: k1.vel, k2: k2.vel, k3: k3.vel, k4: k4.vel });

  return {
    pos: state.pos.map((p, i) => vAdd(p, dPos[i])),
    vel: state.vel.map((v, i) => vAdd(v, dVel[i])),
  };
}

/**
 * Fourth-Order Symplectic Yoshida Composition Integrator (fixed timestep).
 * Composes three 2nd-order symplectic Velocity Verlet steps with weights (w1, w0, w1),
 * where w1 = 1 / (2 - 2^(1/3)) and w0 = -2^(1/3) / (2 - 2^(1/3)) (w0 < 0 backward substep).
 */
export function stepYoshida4(state, masses, G, dt, softeningSq = SOFTENING_SQ) {
  const cbrt2 = Math.cbrt(2);
  const w1 = 1 / (2 - cbrt2);
  const w0 = -cbrt2 / (2 - cbrt2);
  const s1 = stepVelocityVerlet(state, masses, G, w1 * dt, softeningSq);
  const s2 = stepVelocityVerlet(s1, masses, G, w0 * dt, softeningSq);
  return stepVelocityVerlet(s2, masses, G, w1 * dt, softeningSq);
}

/**
 * Dynamic integrator dispatcher
 */
export function integrateStep(state, masses, G, dt, method = 'rk4', softeningSq = SOFTENING_SQ) {
  if (method === 'euler') return stepEuler(state, masses, G, dt, softeningSq);
  if (method === 'verlet' || method === 'leapfrog') return stepVelocityVerlet(state, masses, G, dt, softeningSq);
  if (method === 'yoshida4') return stepYoshida4(state, masses, G, dt, softeningSq);
  return stepRK4(state, masses, G, dt, softeningSq);
}

/**
 * Adaptive step via Step-Doubling on RK4 (order p = 4, supports RK4 only).
 * Compares full step vs two half steps over BOTH positions and velocities,
 * using separate dimensional tolerances `atolPosition` and `atolVelocity` plus `rtol`.
 * Error norm: RMS over all 6N components of (diff / (15 * (atol + rtol * stateScale))).
 * Returns { result, err, rawErr }.
 */
export function stepDoubling(
  state,
  masses,
  G,
  dt,
  {
    softeningSq = SOFTENING_SQ,
    atol = 1e-6,
    atolPosition = null,
    atolVelocity = null,
    rtol = 1e-6,
    LStar = 1.0,
    TStar = 1.0,
  } = {}
) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) {
    throw new Error('Invalid state provided to stepDoubling');
  }
  const n = state.pos.length;
  if (n === 0) {
    return { result: { pos: [], vel: [] }, err: 0, rawErr: 0 };
  }
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new Error(`Invalid timestep dt=${dt} in stepDoubling`);
  }
  if (!Number.isFinite(LStar) || LStar <= 0 || !Number.isFinite(TStar) || TStar <= 0) {
    throw new Error(`Invalid characteristic scales LStar=${LStar}, TStar=${TStar}`);
  }
  const VStar = LStar / TStar;

  const aPos = atolPosition ?? atol;
  const aVel = atolVelocity ?? atol;
  if (!Number.isFinite(aPos) || aPos <= 0 || !Number.isFinite(aVel) || aVel <= 0) {
    throw new Error(`Invalid absolute tolerances (pos=${aPos}, vel=${aVel})`);
  }
  if (!Number.isFinite(rtol) || rtol < 0) {
    throw new Error(`Invalid relative tolerance rtol=${rtol}`);
  }

  const full = stepRK4(state, masses, G, dt, softeningSq);
  const halfA = stepRK4(state, masses, G, dt / 2, softeningSq);
  const halfB = stepRK4(halfA, masses, G, dt / 2, softeningSq);

  // Compute COM position & velocity for coordinate-independent (translation & Galilean-boost invariant) error scaling
  let totalM = 0;
  const comPF = [0, 0, 0], comPH = [0, 0, 0], comVF = [0, 0, 0], comVH = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const m = masses[i];
    totalM += m;
    for (let k = 0; k < 3; k++) {
      comPF[k] += m * full.pos[i][k];
      comPH[k] += m * halfB.pos[i][k];
      comVF[k] += m * full.vel[i][k];
      comVH[k] += m * halfB.vel[i][k];
    }
  }
  if (totalM > 0) {
    for (let k = 0; k < 3; k++) {
      comPF[k] /= totalM;
      comPH[k] /= totalM;
      comVF[k] /= totalM;
      comVH[k] /= totalM;
    }
  }

  let normSumSq = 0;
  let rawSumSq = 0;
  const inv15 = 1 / 15; // 1 / (2^p - 1) for RK4 (p = 4)

  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const fp = full.pos[i][k];
      const hp = halfB.pos[i][k];
      const fv = full.vel[i][k];
      const hv = halfB.vel[i][k];
      if (!Number.isFinite(fp) || !Number.isFinite(hp) || !Number.isFinite(fv) || !Number.isFinite(hv)) {
        return { result: halfB, err: Infinity, rawErr: Infinity };
      }

      const dp = ((hp - fp) * inv15) / LStar;
      const dv = ((hv - fv) * inv15) / VStar;
      rawSumSq += dp * dp + dv * dv;

      const scaleP = aPos + rtol * Math.max(Math.abs(fp - comPF[k]), Math.abs(hp - comPH[k])) / LStar;
      const scaleV = aVel + rtol * Math.max(Math.abs(fv - comVF[k]), Math.abs(hv - comVH[k])) / VStar;
      normSumSq += (dp / scaleP) ** 2 + (dv / scaleV) ** 2;
    }
  }

  // Normalized RMS error across 6N phase-space components (accepted when err <= 1.0)
  const err = Math.sqrt(normSumSq / (6 * n));
  const rawErr = Math.sqrt(rawSumSq);
  return { result: halfB, err, rawErr };
}

/**
 * Proportional safety-factor timestep controller for RK4 step-doubling (order p = 4, exponent -1/(p+1) = -0.2).
 */
export function computeNextAdaptiveDt(dt, normErr, dtMin, dtMax) {
  if (!Number.isFinite(dtMin) || !Number.isFinite(dtMax) || dtMin <= 0 || dtMin > dtMax) {
    throw new Error(`Invalid timestep bounds [dtMin=${dtMin}, dtMax=${dtMax}]`);
  }
  if (!Number.isFinite(normErr)) {
    return dtMin;
  }
  const safety = 0.9;
  const minFactor = 0.2;
  const maxFactor = 2.0;
  const safeErr = Math.max(normErr, 1e-12);
  const factor = Math.max(minFactor, Math.min(maxFactor, safety * Math.pow(safeErr, -0.2)));
  return Math.max(dtMin, Math.min(dtMax, dt * factor));
}

/**
 * Embedded Dormand–Prince 5(4) (DOPRI45) 7-stage adaptive integrator with
 * coordinate-independent (COM-relative nondimensional) error norm and O(h^4)
 * C^1 cubic Hermite dense output.
 * Reference: Dormand & Prince (1980), J. Comp. Appl. Math. 6, 19–26.
 */
export function stepDOPRI45(
  state,
  masses,
  G,
  dt,
  {
    softeningSq = SOFTENING_SQ,
    atol = 1e-6,
    atolPosition = null,
    atolVelocity = null,
    rtol = 1e-6,
    LStar = 1.0,
    TStar = 1.0,
  } = {}
) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) {
    throw new Error('Invalid state provided to stepDOPRI45');
  }
  const n = state.pos.length;
  if (n === 0) {
    return { result: { pos: [], vel: [] }, err: 0, rawErr: 0, dense: null };
  }
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new Error(`Invalid timestep dt=${dt} in stepDOPRI45`);
  }
  const VStar = LStar / TStar;
  const aPos = atolPosition ?? atol;
  const aVel = atolVelocity ?? atol;

  const combine = (coeffs, ks) => {
    const pos = state.pos.map((p) => [p[0], p[1], p[2]]);
    const vel = state.vel.map((v) => [v[0], v[1], v[2]]);
    for (let s = 0; s < coeffs.length; s++) {
      const c = coeffs[s];
      if (!c) continue;
      const ksPos = ks[s].pos;
      const ksVel = ks[s].vel;
      for (let i = 0; i < n; i++) {
        pos[i][0] += dt * c * ksPos[i][0];
        pos[i][1] += dt * c * ksPos[i][1];
        pos[i][2] += dt * c * ksPos[i][2];
        vel[i][0] += dt * c * ksVel[i][0];
        vel[i][1] += dt * c * ksVel[i][1];
        vel[i][2] += dt * c * ksVel[i][2];
      }
    }
    return { pos, vel };
  };

  const k1 = derivative(state, masses, G, softeningSq);
  const k2 = derivative(combine([1 / 5], [k1]), masses, G, softeningSq);
  const k3 = derivative(combine([3 / 40, 9 / 40], [k1, k2]), masses, G, softeningSq);
  const k4 = derivative(combine([44 / 45, -56 / 15, 32 / 9], [k1, k2, k3]), masses, G, softeningSq);
  const k5 = derivative(
    combine([19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], [k1, k2, k3, k4]),
    masses,
    G,
    softeningSq
  );
  const k6 = derivative(
    combine([9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [k1, k2, k3, k4, k5]),
    masses,
    G,
    softeningSq
  );

  // 5th-order solution
  const result = combine([35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84], [k1, k2, k3, k4, k5, k6]);
  const k7 = derivative(result, masses, G, softeningSq);

  // Error estimate weights e = b_5 - b_4
  const ew = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
  const ks = [k1, k2, k3, k4, k5, k6, k7];

  // COM for coordinate-independent error scaling
  let totalM = 0;
  const comP0 = [0, 0, 0], comP1 = [0, 0, 0], comV0 = [0, 0, 0], comV1 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const m = masses[i];
    totalM += m;
    for (let c = 0; c < 3; c++) {
      comP0[c] += m * state.pos[i][c];
      comP1[c] += m * result.pos[i][c];
      comV0[c] += m * state.vel[i][c];
      comV1[c] += m * result.vel[i][c];
    }
  }
  if (totalM > 0) {
    for (let c = 0; c < 3; c++) {
      comP0[c] /= totalM;
      comP1[c] /= totalM;
      comV0[c] /= totalM;
      comV1[c] /= totalM;
    }
  }

  let normSumSq = 0;
  let rawSumSq = 0;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) {
      const y0p = state.pos[i][c];
      const y1p = result.pos[i][c];
      const y0v = state.vel[i][c];
      const y1v = result.vel[i][c];
      if (!Number.isFinite(y1p) || !Number.isFinite(y1v)) {
        return { result, err: Infinity, rawErr: Infinity, dense: null };
      }
      let ep = 0;
      let ev = 0;
      for (let s = 0; s < 7; s++) {
        if (ew[s]) {
          ep += dt * ew[s] * ks[s].pos[i][c];
          ev += dt * ew[s] * ks[s].vel[i][c];
        }
      }
      const dp = ep / LStar;
      const dv = ev / VStar;
      rawSumSq += dp * dp + dv * dv;

      const scaleP = aPos + rtol * Math.max(Math.abs(y0p - comP0[c]), Math.abs(y1p - comP1[c])) / LStar;
      const scaleV = aVel + rtol * Math.max(Math.abs(y0v - comV0[c]), Math.abs(y1v - comV1[c])) / VStar;
      normSumSq += (dp / scaleP) ** 2 + (dv / scaleV) ** 2;
    }
  }

  const err = Math.sqrt(normSumSq / (6 * n));
  const rawErr = Math.sqrt(rawSumSq);
  return {
    result,
    err,
    rawErr,
    dense: { y0: state, y1: result, k1, k7, dt },
  };
}

/**
 * Evaluate C^1 cubic Hermite dense output at normalized fraction theta in [0, 1].
 */
export function evaluateDenseHermite(dense, theta) {
  const t = Math.max(0, Math.min(1, theta));
  const { y0, y1, k1, k7, dt } = dense;
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
  const h10 = t ** 3 - 2 * t ** 2 + t;
  const h01 = -2 * t ** 3 + 3 * t ** 2;
  const h11 = t ** 3 - t ** 2;
  const n = y0.pos.length;
  const pos = new Array(n);
  const vel = new Array(n);
  for (let i = 0; i < n; i++) {
    pos[i] = [0, 1, 2].map(
      (c) => h00 * y0.pos[i][c] + h10 * dt * k1.pos[i][c] + h01 * y1.pos[i][c] + h11 * dt * k7.pos[i][c]
    );
    vel[i] = [0, 1, 2].map(
      (c) => h00 * y0.vel[i][c] + h10 * dt * k1.vel[i][c] + h01 * y1.vel[i][c] + h11 * dt * k7.vel[i][c]
    );
  }
  return { pos, vel };
}
