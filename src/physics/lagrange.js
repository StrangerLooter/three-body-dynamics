import { vSub, vAdd, vScale, vLen, vCross } from './vectorMath.js';

export const GASCHEAU_CRITICAL_RATIO = 1 / 27;

/**
 * Gascheau triangular stability ratio for three masses:
 * (m1*m2 + m2*m3 + m3*m1) / (m1 + m2 + m3)^2 < 1/27
 * In the restricted limit (m3 -> 0), reduces to mu * (1 - mu) < 1/27.
 */
export function computeGascheauRatio(m1, m2, m3 = 0) {
  const sum = m1 + m2 + m3;
  if (sum <= 0) return Infinity;
  return (m1 * m2 + m2 * m3 + m3 * m1) / (sum * sum);
}

export function isTriangularStable(m1, m2, m3 = 0) {
  return computeGascheauRatio(m1, m2, m3) < GASCHEAU_CRITICAL_RATIO;
}

/**
 * Normalized CR3BP collinear equilibrium residual along the rotating barycentric x-axis:
 * Primary 1 at x1 = -mu (mass 1 - mu), Primary 2 at x2 = 1 - mu (mass mu).
 * f(x) = x - (1 - mu)*(x + mu)/|x + mu|^3 - mu*(x - (1 - mu))/|x - (1 - mu)|^3
 */
export function computeCR3BPResidual(x, mu) {
  const dx1 = x + mu;
  const dx2 = x - (1 - mu);
  const term1 = ((1 - mu) * dx1) / Math.pow(Math.abs(dx1), 3);
  const term2 = (mu * dx2) / Math.pow(Math.abs(dx2), 3);
  return x - term1 - term2;
}

/**
 * Bracketed bisection root solver for strictly monotonic CR3BP collinear intervals.
 */
function solveBisection(fn, low, high, maxIter = 80, tol = 1e-12) {
  let a = low;
  let b = high;
  let fa = fn(a);
  for (let iter = 0; iter < maxIter; iter++) {
    const mid = 0.5 * (a + b);
    const fm = fn(mid);
    if (Math.abs(fm) < tol || 0.5 * (b - a) < tol) {
      return mid;
    }
    if ((fa < 0 && fm < 0) || (fa > 0 && fm > 0)) {
      a = mid;
      fa = fm;
    } else {
      b = mid;
    }
  }
  return 0.5 * (a + b);
}

/**
 * Calculates the 5 classical CR3BP Lagrange equilibrium points (L1, L2, L3, L4, L5)
 * in the instantaneous rotating barycentric frame of the two dominant bodies (m1 >= m2).
 *
 * Collinear points L1, L2, L3 are solved numerically via bracketed bisection.
 * Triangular points L4, L5 are classified using the classical Gascheau criterion (mu*(1-mu) < 1/27).
 */
export function computeLagrangePoints(positions, masses) {
  if (!positions || positions.length < 2 || !masses || masses.length < 2) {
    return [];
  }

  // Find the two most massive bodies (i1 has larger mass m1 >= m2)
  const indexed = masses.map((m, i) => ({ m, i })).sort((a, b) => b.m - a.m);
  const i1 = indexed[0].i;
  const i2 = indexed[1].i;

  const m1 = masses[i1];
  const m2 = masses[i2];
  const p1 = positions[i1];
  const p2 = positions[i2];

  const M = m1 + m2;
  if (M <= 0) return [];

  const mu = m2 / M; // mass ratio in (0, 0.5]
  const rVec = vSub(p2, p1);
  const R = vLen(rVec);

  if (R < 1e-4) return [];

  const uR = vScale(rVec, 1 / R); // Unit vector from primary 1 to primary 2

  // Barycenter of the two primaries (origin of normalized CR3BP rotating frame)
  const com = vAdd(vScale(p1, m1 / M), vScale(p2, m2 / M));

  // Determine orbital plane normal vector
  let normal = [0, 0, 1];
  let up = vCross(uR, normal);
  if (vLen(up) < 1e-3) {
    normal = [0, 1, 0];
    up = vCross(uR, normal);
  }
  const uUp = vScale(up, 1 / vLen(up));

  // Solve normalized collinear coordinates x in rotating barycentric frame
  const eps = 1e-6;
  const fn = (x) => computeCR3BPResidual(x, mu);

  const xL1 = mu > 0 ? solveBisection(fn, -mu + eps, 1 - mu - eps) : 1;
  const xL2 = mu > 0 ? solveBisection(fn, 1 - mu + eps, 2.5) : 1;
  const xL3 = mu > 0 ? solveBisection(fn, -2.5, -mu - eps) : -1;

  const pL1 = vAdd(com, vScale(uR, xL1 * R));
  const pL2 = vAdd(com, vScale(uR, xL2 * R));
  const pL3 = vAdd(com, vScale(uR, xL3 * R));

  // L4 & L5: Equilateral triangle points (+/- 60 deg from primary axis)
  const halfR = vScale(uR, R * 0.5);
  const height = vScale(uUp, R * (Math.sqrt(3) / 2));
  const pL4 = vAdd(vAdd(p1, halfR), height);
  const pL5 = vSub(vAdd(p1, halfR), height);

  const triangularStable = isTriangularStable(m1, m2, 0);
  const triangularLabel = triangularStable
    ? 'Linearly Stable (CR3BP)'
    : 'Unstable (μ ≥ μ_crit)';

  return [
    { label: 'L₁', name: 'Lagrange 1 (CR3BP Estimate)', pos: pL1, xNorm: xL1, stability: 'Unstable (Saddle)' },
    { label: 'L₂', name: 'Lagrange 2 (CR3BP Estimate)', pos: pL2, xNorm: xL2, stability: 'Unstable (Saddle)' },
    { label: 'L₃', name: 'Lagrange 3 (CR3BP Estimate)', pos: pL3, xNorm: xL3, stability: 'Unstable (Saddle)' },
    { label: 'L₄', name: 'Lagrange 4 (CR3BP Estimate)', pos: pL4, xNorm: 0.5 - mu, stability: triangularLabel },
    { label: 'L₅', name: 'Lagrange 5 (CR3BP Estimate)', pos: pL5, xNorm: 0.5 - mu, stability: triangularLabel },
  ];
}
