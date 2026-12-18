import { vAdd, vSub, vScale } from './vectorMath.js';

/**
 * Transform 3-body inertial coordinates { pos, vel } into reversible Jacobi coordinates:
 * - R_cm, V_cm: Center of mass position & velocity
 * - rho1 = r2 - r1 (inner binary relative vector)
 * - rho2 = r3 - com(1,2) (outer body relative to inner binary COM)
 */
export function toJacobiCoordinates(state, masses) {
  const [m1, m2, m3] = masses;
  const m12 = m1 + m2;
  const M = m12 + m3;

  const com12Pos = vScale(vAdd(vScale(state.pos[0], m1), vScale(state.pos[1], m2)), 1 / m12);
  const com12Vel = vScale(vAdd(vScale(state.vel[0], m1), vScale(state.vel[1], m2)), 1 / m12);

  const Rcm = vScale(
    vAdd(vAdd(vScale(state.pos[0], m1), vScale(state.pos[1], m2)), vScale(state.pos[2], m3)),
    1 / M
  );
  const Vcm = vScale(
    vAdd(vAdd(vScale(state.vel[0], m1), vScale(state.vel[1], m2)), vScale(state.vel[2], m3)),
    1 / M
  );

  return {
    Rcm,
    Vcm,
    rho1: vSub(state.pos[1], state.pos[0]),
    vRho1: vSub(state.vel[1], state.vel[0]),
    rho2: vSub(state.pos[2], com12Pos),
    vRho2: vSub(state.vel[2], com12Vel),
  };
}

/**
 * Exact inverse transformation from Jacobi coordinates back to 3-body inertial state.
 */
export function fromJacobiCoordinates(jacobi, masses) {
  const [m1, m2, m3] = masses;
  const m12 = m1 + m2;
  const M = m12 + m3;

  const com12Pos = vSub(jacobi.Rcm, vScale(jacobi.rho2, m3 / M));
  const com12Vel = vSub(jacobi.Vcm, vScale(jacobi.vRho2, m3 / M));

  const r1 = vSub(com12Pos, vScale(jacobi.rho1, m2 / m12));
  const r2 = vAdd(com12Pos, vScale(jacobi.rho1, m1 / m12));
  const r3 = vAdd(com12Pos, jacobi.rho2);

  const v1 = vSub(com12Vel, vScale(jacobi.vRho1, m2 / m12));
  const v2 = vAdd(com12Vel, vScale(jacobi.vRho1, m1 / m12));
  const v3 = vAdd(com12Vel, jacobi.vRho2);

  return {
    pos: [r1, r2, r3],
    vel: [v1, v2, v3],
  };
}
