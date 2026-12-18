/**
 * Poincaré surface-of-section detector on Sigma = { z : y = 0, vy > 0 }.
 * Uses cubic Hermite dense-output interpolation when `dt` is supplied (4th-order accurate),
 * with safeguarded bisection root location and tangency rejection.
 */
export function detectPoincareCrossing(prevState, nextState, bodyIndex = 0, dt = null) {
  if (!prevState?.pos?.[bodyIndex] || !nextState?.pos?.[bodyIndex]) return null;
  const y0 = prevState.pos[bodyIndex][1];
  const y1 = nextState.pos[bodyIndex][1];

  // Require strict upward crossing (ignore states already resting on y=0 without crossing)
  if (!(y0 < 0 && y1 >= 0) && !(y0 <= 0 && y1 > 0)) return null;
  if (y0 === 0 && y1 <= 0) return null;

  const vy0 = prevState.vel[bodyIndex][1];
  const vy1 = nextState.vel[bodyIndex][1];
  const x0 = prevState.pos[bodyIndex][0];
  const x1 = nextState.pos[bodyIndex][0];
  const vx0 = prevState.vel[bodyIndex][0];
  const vx1 = nextState.vel[bodyIndex][0];

  let alpha;
  if (dt && Number.isFinite(dt) && dt > 0) {
    // Cubic Hermite polynomial on alpha in [0, 1]
    const m0 = vy0 * dt;
    const m1 = vy1 * dt;
    const evalY = (a) => {
      const a2 = a * a;
      const a3 = a2 * a;
      const h00 = 2 * a3 - 3 * a2 + 1;
      const h10 = a3 - 2 * a2 + a;
      const h01 = -2 * a3 + 3 * a2;
      const h11 = a3 - a2;
      return h00 * y0 + h10 * m0 + h01 * y1 + h11 * m1;
    };
    let lo = 0, hi = 1;
    let flo = y0;
    for (let k = 0; k < 44; k++) {
      const mid = 0.5 * (lo + hi);
      const fmid = evalY(mid);
      if (Math.abs(fmid) < 1e-14 || hi - lo < 1e-14) {
        lo = hi = mid;
        break;
      }
      if ((flo <= 0 && fmid <= 0) || (flo >= 0 && fmid >= 0)) {
        lo = mid;
        flo = fmid;
      } else {
        hi = mid;
      }
    }
    alpha = 0.5 * (lo + hi);
  } else {
    const denom = y1 - y0;
    alpha = Math.abs(denom) > 1e-15 ? Math.max(0, Math.min(1, -y0 / denom)) : 0.5;
  }

  const vyCross = vy0 + alpha * (vy1 - vy0);
  if (vyCross <= 1e-12) return null; // Reject tangential / downward crossings

  let x, vx;
  if (dt && Number.isFinite(dt) && dt > 0) {
    const a = alpha;
    const a2 = a * a;
    const a3 = a2 * a;
    const h00 = 2 * a3 - 3 * a2 + 1;
    const h10 = a3 - 2 * a2 + a;
    const h01 = -2 * a3 + 3 * a2;
    const h11 = a3 - a2;
    x = h00 * x0 + h10 * (vx0 * dt) + h01 * x1 + h11 * (vx1 * dt);
    // Derivative of cubic Hermite divided by dt gives vx(alpha)
    const dh00 = (6 * a2 - 6 * a) / dt;
    const dh10 = 3 * a2 - 4 * a + 1;
    const dh01 = (-6 * a2 + 6 * a) / dt;
    const dh11 = 3 * a2 - 2 * a;
    vx = dh00 * x0 + dh10 * vx0 + dh01 * x1 + dh11 * vx1;
  } else {
    x = x0 + alpha * (x1 - x0);
    vx = vx0 + alpha * (vx1 - vx0);
  }

  return { x, vx, alpha };
}
