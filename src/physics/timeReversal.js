import { vDot } from './vectorMath.js';

/**
 * Pure velocity-inversion operator: v -> -v without mutating input state.
 */
export function flipVelocities(state) {
  return {
    pos: state.pos.map((p) => [p[0], p[1], p[2]]),
    vel: state.vel.map((v) => [-v[0], -v[1], -v[2]]),
  };
}

/**
 * Measure time-reversal return error against a recorded forward start state:
 * position RMS distance + velocity mirror residual |v_rev + v_start|.
 */
export function measureReversalError(stateReversed, stateStart) {
  if (!stateReversed?.pos || !stateStart?.pos) return { posErr: 0, velErr: 0 };
  const n = Math.min(stateReversed.pos.length, stateStart.pos.length);
  let posSq = 0;
  let velSq = 0;
  for (let i = 0; i < n; i++) {
    const dp = [
      stateReversed.pos[i][0] - stateStart.pos[i][0],
      stateReversed.pos[i][1] - stateStart.pos[i][1],
      stateReversed.pos[i][2] - stateStart.pos[i][2],
    ];
    const dv = [
      stateReversed.vel[i][0] + stateStart.vel[i][0],
      stateReversed.vel[i][1] + stateStart.vel[i][1],
      stateReversed.vel[i][2] + stateStart.vel[i][2],
    ];
    posSq += vDot(dp, dp);
    velSq += vDot(dv, dv);
  }
  return {
    posErr: Math.sqrt(posSq / Math.max(1, n)),
    velErr: Math.sqrt(velSq / Math.max(1, n)),
  };
}
