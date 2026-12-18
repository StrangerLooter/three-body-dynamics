/**
 * Detect y = 0 Poincaré section crossing with positive crossing velocity (vy > 0)
 * for a given body index, using linear interpolation between prevState and nextState.
 */
export function detectPoincareCrossing(prevState, nextState, bodyIndex = 0) {
  if (!prevState?.pos?.[bodyIndex] || !nextState?.pos?.[bodyIndex]) return null;
  const y0 = prevState.pos[bodyIndex][1];
  const y1 = nextState.pos[bodyIndex][1];
  if (!(y0 <= 0 && y1 > 0)) return null;

  const vy0 = prevState.vel[bodyIndex][1];
  const vy1 = nextState.vel[bodyIndex][1];
  const denom = y1 - y0;
  const alpha = Math.abs(denom) > 1e-15 ? Math.max(0, Math.min(1, -y0 / denom)) : 0.5;
  const vyCross = vy0 + alpha * (vy1 - vy0);
  if (vyCross <= 0) return null;

  const x = prevState.pos[bodyIndex][0] + alpha * (nextState.pos[bodyIndex][0] - prevState.pos[bodyIndex][0]);
  const vx = prevState.vel[bodyIndex][0] + alpha * (nextState.vel[bodyIndex][0] - prevState.vel[bodyIndex][0]);
  return { x, vx, alpha };
}
