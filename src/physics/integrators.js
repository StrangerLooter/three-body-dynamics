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
 * Dynamic integrator dispatcher
 */
export function integrateStep(state, masses, G, dt, method = 'rk4', softeningSq = SOFTENING_SQ) {
  if (method === 'euler') return stepEuler(state, masses, G, dt, softeningSq);
  if (method === 'verlet') return stepVelocityVerlet(state, masses, G, dt, softeningSq);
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

      const dp = (hp - fp) * inv15;
      const dv = (hv - fv) * inv15;
      rawSumSq += dp * dp + dv * dv;

      const scaleP = aPos + rtol * Math.max(Math.abs(fp), Math.abs(hp));
      const scaleV = aVel + rtol * Math.max(Math.abs(fv), Math.abs(hv));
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
