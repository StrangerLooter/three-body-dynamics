import { SOFTENING_SQ, vAdd, vScale } from './vectorMath.js';
import { computeAccelerations, PhysicsSingularityError } from './gravity.js';
import { stateAdd } from './integrators.js';
import { computePhaseSpaceSeparation } from './chaos.js';

/**
 * Exact analytic variational acceleration for tangent perturbations (deltaPos):
 * delta_a_i = G * sum_{j != i} m_j * Df(q_ij) * (delta_r_j - delta_r_i)
 * where q_ij = r_j - r_i, s_ij = |q_ij|^2 + eps^2, Df(q) = s^(-3/2) I - 3 s^(-5/2) q q^T.
 */
export function computeVariationalAcc(positions, deltaPos, masses, G = 1, softeningSq = SOFTENING_SQ) {
  const n = positions.length;
  const dAcc = Array.from({ length: n }, () => [0, 0, 0]);

  for (let i = 0; i < n; i++) {
    const pi = positions[i];
    const dpi = deltaPos[i];
    const mi = masses[i];

    for (let j = i + 1; j < n; j++) {
      const pj = positions[j];
      const dpj = deltaPos[j];
      const qx = pj[0] - pi[0];
      const qy = pj[1] - pi[1];
      const qz = pj[2] - pi[2];
      const s = qx * qx + qy * qy + qz * qz + softeningSq;
      if (s <= 0) {
        throw new PhysicsSingularityError(
          `Variational singularity: Body ${i + 1} and Body ${j + 1} overlap with softeningSq=0.`
        );
      }

      const invS15 = 1 / (s * Math.sqrt(s));
      const invS25 = invS15 / s;

      const dqx = dpj[0] - dpi[0];
      const dqy = dpj[1] - dpi[1];
      const dqz = dpj[2] - dpi[2];
      const qDotDq = qx * dqx + qy * dqy + qz * dqz;

      const dfx = invS15 * dqx - 3 * invS25 * qDotDq * qx;
      const dfy = invS15 * dqy - 3 * invS25 * qDotDq * qy;
      const dfz = invS15 * dqz - 3 * invS25 * qDotDq * qz;

      const gi = G * masses[j];
      dAcc[i][0] += gi * dfx;
      dAcc[i][1] += gi * dfy;
      dAcc[i][2] += gi * dfz;

      const gj = G * mi;
      dAcc[j][0] -= gj * dfx;
      dAcc[j][1] -= gj * dfy;
      dAcc[j][2] -= gj * dfz;
    }
  }
  return dAcc;
}

/**
 * Synchronous 4th-Order Runge-Kutta step for coupled (state, deltaState) variational system.
 */
export function stepVariationalRK4(state, deltaState, masses, G, dt, softeningSq = SOFTENING_SQ) {
  const deriv = (s, ds) => ({
    ds: { pos: s.vel.map((v) => [...v]), vel: computeAccelerations(s.pos, masses, G, softeningSq) },
    dds: { pos: ds.vel.map((v) => [...v]), vel: computeVariationalAcc(s.pos, ds.pos, masses, G, softeningSq) },
  });

  const k1 = deriv(state, deltaState);
  const k2 = deriv(stateAdd(state, k1.ds, dt / 2), stateAdd(deltaState, k1.dds, dt / 2));
  const k3 = deriv(stateAdd(state, k2.ds, dt / 2), stateAdd(deltaState, k2.dds, dt / 2));
  const k4 = deriv(stateAdd(state, k3.ds, dt), stateAdd(deltaState, k3.dds, dt));

  const combine = (a1, a2, a3, a4) =>
    a1.map((_, i) =>
      vScale(vAdd(vAdd(a1[i], vScale(a2[i], 2)), vAdd(vScale(a3[i], 2), a4[i])), dt / 6)
    );

  return {
    state: {
      pos: state.pos.map((p, i) => vAdd(p, combine(k1.ds.pos, k2.ds.pos, k3.ds.pos, k4.ds.pos)[i])),
      vel: state.vel.map((v, i) => vAdd(v, combine(k1.ds.vel, k2.ds.vel, k3.ds.vel, k4.ds.vel)[i])),
    },
    deltaState: {
      pos: deltaState.pos.map((p, i) => vAdd(p, combine(k1.dds.pos, k2.dds.pos, k3.dds.pos, k4.dds.pos)[i])),
      vel: deltaState.vel.map((v, i) => vAdd(v, combine(k1.dds.vel, k2.dds.vel, k3.dds.vel, k4.dds.vel)[i])),
    },
  };
}

/**
 * Compute finite-time Benettin Maximum Lyapunov Exponent via tangent-linear variational equations.
 */
export function computeTangentLyapunov(
  initialState,
  initialDelta,
  masses,
  G = 1,
  dt = 0.005,
  totalSteps = 400,
  { renormEvery = 20, softeningSq = SOFTENING_SQ, LStar = 1, TStar = 1 } = {}
) {
  const zeroState = {
    pos: initialState.pos.map(() => [0, 0, 0]),
    vel: initialState.vel.map(() => [0, 0, 0]),
  };
  let s = JSON.parse(JSON.stringify(initialState));
  let ds = JSON.parse(JSON.stringify(initialDelta));

  const norm0 = computePhaseSpaceSeparation(zeroState, ds, { LStar, TStar });
  if (norm0 <= 0) throw new Error('Initial tangent perturbation must be non-zero');
  // Normalize initial tangent vector to unit dimensionless norm
  ds = stateAdd(zeroState, ds, 1 / norm0);

  let logAccum = 0;
  let renormCount = 0;

  for (let step = 1; step <= totalSteps; step++) {
    const next = stepVariationalRK4(s, ds, masses, G, dt, softeningSq);
    s = next.state;
    ds = next.deltaState;

    if (step % renormEvery === 0) {
      const norm = computePhaseSpaceSeparation(zeroState, ds, { LStar, TStar });
      if (norm > 0 && Number.isFinite(norm)) {
        logAccum += Math.log(norm);
        ds = stateAdd(zeroState, ds, 1 / norm);
        renormCount++;
      }
    }
  }

  const elapsed = totalSteps * dt;
  return {
    lambda: elapsed > 0 ? logAccum / elapsed : 0,
    renormCount,
    logAccum,
    elapsed,
    converged: renormCount >= 10,
    finalState: s,
    finalDelta: ds,
  };
}
