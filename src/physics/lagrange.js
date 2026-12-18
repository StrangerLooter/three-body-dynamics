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
 * Validates finite sign-changing brackets before iterating and returns convergence metadata.
 */
function solveBisection(fn, low, high, maxIter = 80, tol = 1e-12) {
  let a = low;
  let b = high;
  let fa = fn(a);
  let fb = fn(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb) || fa * fb > 0) {
    return {
      root: null,
      bracket: [low, high],
      iterations: 0,
      residual: NaN,
      converged: false,
    };
  }
  if (Math.abs(fa) <= tol) {
    return { root: a, bracket: [a, b], iterations: 0, residual: fa, converged: true };
  }
  if (Math.abs(fb) <= tol) {
    return { root: b, bracket: [a, b], iterations: 0, residual: fb, converged: true };
  }

  let iter = 0;
  for (; iter < maxIter; iter++) {
    const mid = 0.5 * (a + b);
    const fm = fn(mid);
    if (!Number.isFinite(fm)) {
      return { root: null, bracket: [a, b], iterations: iter + 1, residual: NaN, converged: false };
    }
    if (Math.abs(fm) < tol || 0.5 * (b - a) < tol) {
      return {
        root: mid,
        bracket: [a, b],
        iterations: iter + 1,
        residual: fm,
        converged: true,
      };
    }
    if ((fa < 0 && fm < 0) || (fa > 0 && fm > 0)) {
      a = mid;
      fa = fm;
    } else {
      b = mid;
      fb = fm;
    }
  }
  const mid = 0.5 * (a + b);
  const fm = fn(mid);
  return {
    root: Math.abs(fm) < 1e-6 ? mid : null,
    bracket: [a, b],
    iterations: iter,
    residual: fm,
    converged: Math.abs(fm) < 1e-6,
  };
}

/**
 * Verify whether the two dominant primaries in `state` satisfy the classical
 * Circular Restricted Three-Body Problem (CR3BP) assumptions within tolerances:
 * 1) Negligible third body: m3 / (m1 + m2) <= thirdMassTol
 * 2) Near-zero radial velocity: |r_rel . v_rel| / (R * |v_rel|) <= radialTol
 * 3) Relative speed matches circular Keplerian speed sqrt(G*(m1+m2)/R) within speedTol
 */
export function verifyCircularPrimaryAssumptions(
  state,
  masses,
  G = 1,
  { radialTol = 0.08, speedTol = 0.08, thirdMassTol = 0.02 } = {}
) {
  if (!state?.pos || !state?.vel || !masses || masses.length < 2) {
    return { verified: false, reason: 'Missing state or masses', angularFrequency: null };
  }
  const indexed = masses.map((m, i) => ({ m, i })).sort((a, b) => b.m - a.m);
  const i1 = indexed[0].i;
  const i2 = indexed[1].i;
  const m1 = masses[i1];
  const m2 = masses[i2];
  const m3 = indexed[2] ? masses[indexed[2].i] : 0;
  const M = m1 + m2;
  if (M <= 0 || m3 / M > thirdMassTol) {
    return { verified: false, reason: 'Third body mass is non-negligible', angularFrequency: null };
  }

  const rRel = vSub(state.pos[i2], state.pos[i1]);
  const vRel = vSub(state.vel[i2], state.vel[i1]);
  const R = vLen(rRel);
  const vMag = vLen(vRel);
  if (R < 1e-4 || vMag < 1e-6) {
    return { verified: false, reason: 'Degenerate primary separation or velocity', angularFrequency: null };
  }

  const vCirc = Math.sqrt((G * M) / R);
  const dot = rRel[0] * vRel[0] + rRel[1] * vRel[1] + rRel[2] * vRel[2];
  const radialFrac = Math.abs(dot) / (R * vMag);
  const speedFrac = Math.abs(vMag - vCirc) / vCirc;

  if (radialFrac > radialTol || speedFrac > speedTol) {
    return {
      verified: false,
      reason: `Non-circular primary motion (radialFrac=${radialFrac.toFixed(3)}, speedFrac=${speedFrac.toFixed(3)})`,
      angularFrequency: vMag / R,
    };
  }

  return {
    verified: true,
    reason: 'CR3BP circular primary conditions satisfied',
    angularFrequency: vMag / R,
    primaryIndices: [i1, i2],
  };
}

/**
 * Dedicated CR3BP Lagrange solver when primary orbital angular frequency / circularity
 * is explicitly specified, or instantaneous estimate when called from general 3-body positions.
 */
export function solveCR3BPLagrange({
  m1,
  m2,
  p1,
  p2,
  state = null,
  masses = null,
  G = 1,
  primaryIndices = [0, 1],
  isCircularVerified = false,
  angularFrequency = null,
}) {
  // If full state & masses are supplied, enforce real verification rather than trusting caller flag
  let verified = isCircularVerified;
  let omega = angularFrequency;
  if (state && masses) {
    const check = verifyCircularPrimaryAssumptions(state, masses, G);
    verified = check.verified;
    omega = check.angularFrequency;
  }
  const M = m1 + m2;
  if (M <= 0 || !p1 || !p2) return [];
  const mu = m2 / M;
  const rVec = vSub(p2, p1);
  const R = vLen(rVec);
  if (!Number.isFinite(R) || R < 1e-4 || mu <= 0 || mu > 0.5) return [];

  const uR = vScale(rVec, 1 / R);
  const com = vAdd(vScale(p1, m1 / M), vScale(p2, m2 / M));

  let normal = [0, 0, 1];
  let up = vCross(uR, normal);
  if (vLen(up) < 1e-3) {
    normal = [0, 1, 0];
    up = vCross(uR, normal);
  }
  const uUp = vScale(up, 1 / vLen(up));

  const eps = 1e-6;
  const fn = (x) => computeCR3BPResidual(x, mu);

  const sL1 = solveBisection(fn, -mu + eps, 1 - mu - eps);
  const sL2 = solveBisection(fn, 1 - mu + eps, 2.5);
  const sL3 = solveBisection(fn, -2.5, -mu - eps);

  const modelLabel = verified ? 'Verified CR3BP' : 'Instantaneous CR3BP Estimate';
  const baseMeta = {
    model: modelLabel,
    isCircularVerified: verified,
    angularFrequency: omega,
    primaryIndices,
    mu,
    separation: R,
  };

  const halfR = vScale(uR, R * 0.5);
  const height = vScale(uUp, R * (Math.sqrt(3) / 2));
  const pL4 = vAdd(vAdd(p1, halfR), height);
  const pL5 = vSub(vAdd(p1, halfR), height);

  const triangularStable = verified && isTriangularStable(m1, m2, 0);
  const triangularLabel = !verified
    ? 'Unverified (Instantaneous Estimate)'
    : triangularStable
    ? 'Linearly Stable (CR3BP)'
    : 'Unstable (μ ≥ μ_crit)';

  const points = [];
  if (sL1.converged) {
    points.push({
      label: 'L₁',
      name: `Lagrange 1 (${modelLabel})`,
      pos: vAdd(com, vScale(uR, sL1.root * R)),
      xNorm: sL1.root,
      stability: 'Unstable (Saddle)',
      meta: { ...baseMeta, ...sL1 },
    });
  }
  if (sL2.converged) {
    points.push({
      label: 'L₂',
      name: `Lagrange 2 (${modelLabel})`,
      pos: vAdd(com, vScale(uR, sL2.root * R)),
      xNorm: sL2.root,
      stability: 'Unstable (Saddle)',
      meta: { ...baseMeta, ...sL2 },
    });
  }
  if (sL3.converged) {
    points.push({
      label: 'L₃',
      name: `Lagrange 3 (${modelLabel})`,
      pos: vAdd(com, vScale(uR, sL3.root * R)),
      xNorm: sL3.root,
      stability: 'Unstable (Saddle)',
      meta: { ...baseMeta, ...sL3 },
    });
  }
  points.push(
    {
      label: 'L₄',
      name: `Lagrange 4 (${modelLabel})`,
      pos: pL4,
      xNorm: 0.5 - mu,
      stability: triangularLabel,
      meta: { ...baseMeta, converged: true, residual: 0, iterations: 0 },
    },
    {
      label: 'L₅',
      name: `Lagrange 5 (${modelLabel})`,
      pos: pL5,
      xNorm: 0.5 - mu,
      stability: triangularLabel,
      meta: { ...baseMeta, converged: true, residual: 0, iterations: 0 },
    }
  );
  return points;
}

/**
 * Instantaneous CR3BP-style Lagrange estimate from general three-body positions and masses.
 */
export function computeLagrangePoints(positions, masses) {
  if (!positions || positions.length < 2 || !masses || masses.length < 2) {
    return [];
  }
  const indexed = masses.map((m, i) => ({ m, i })).sort((a, b) => b.m - a.m);
  const i1 = indexed[0].i;
  const i2 = indexed[1].i;

  return solveCR3BPLagrange({
    m1: masses[i1],
    m2: masses[i2],
    p1: positions[i1],
    p2: positions[i2],
    primaryIndices: [i1, i2],
    isCircularVerified: false,
  });
}
