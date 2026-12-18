import { SOFTENING_SQ, vDot, vSub, vLen } from './vectorMath.js';
import { computeAccelerations } from './gravity.js';
import { stepVariationalRK4 } from './variational.js';

/**
 * Verify central-configuration equation: a_i = -lambda * (r_i - R_cm)
 * (equivalently grad U = -lambda M q). Returns { isCentralConfig, lambda, maxResidual }.
 */
export function verifyCentralConfiguration(positions, masses, G = 1, softeningSq = SOFTENING_SQ) {
  const n = positions.length;
  let M = 0;
  const com = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    M += masses[i];
    com[0] += masses[i] * positions[i][0];
    com[1] += masses[i] * positions[i][1];
    com[2] += masses[i] * positions[i][2];
  }
  com[0] /= M; com[1] /= M; com[2] /= M;

  const acc = computeAccelerations(positions, masses, G, softeningSq);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const q = vSub(positions[i], com);
    num -= masses[i] * vDot(acc[i], q);
    den += masses[i] * vDot(q, q);
  }
  const lambda = den > 0 ? num / den : 0;

  let maxResidual = 0;
  for (let i = 0; i < n; i++) {
    const q = vSub(positions[i], com);
    const res = vLen([
      acc[i][0] + lambda * q[0],
      acc[i][1] + lambda * q[1],
      acc[i][2] + lambda * q[2],
    ]);
    if (res > maxResidual) maxResidual = res;
  }

  return {
    isCentralConfig: maxResidual < 1e-10,
    lambda,
    maxResidual,
  };
}

/**
 * Compute the 18x18 monodromy matrix M = D Phi_T(z0) over period T
 * by integrating all 18 canonical basis tangent vectors via variational RK4.
 */
export function computeMonodromyMatrix(
  initialState,
  masses,
  G = 1,
  T = 6.32591398,
  steps = 400,
  softeningSq = SOFTENING_SQ
) {
  const n = initialState.pos.length;
  const dim = 6 * n;
  const dt = T / steps;
  const M = Array.from({ length: dim }, () => new Float64Array(dim));

  for (let col = 0; col < dim; col++) {
    let s = JSON.parse(JSON.stringify(initialState));
    let ds = {
      pos: Array.from({ length: n }, () => [0, 0, 0]),
      vel: Array.from({ length: n }, () => [0, 0, 0]),
    };
    const body = Math.floor((col % (3 * n)) / 3);
    const comp = col % 3;
    if (col < 3 * n) {
      ds.pos[body][comp] = 1;
    } else {
      ds.vel[body][comp] = 1;
    }

    for (let step = 0; step < steps; step++) {
      const next = stepVariationalRK4(s, ds, masses, G, dt, softeningSq);
      s = next.state;
      ds = next.deltaState;
    }

    for (let b = 0; b < n; b++) {
      for (let k = 0; k < 3; k++) {
        M[b * 3 + k][col] = ds.pos[b][k];
        M[3 * n + b * 3 + k][col] = ds.vel[b][k];
      }
    }
  }
  return M;
}
