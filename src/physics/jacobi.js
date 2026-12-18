import { vSub, vLen, vCross, vDot } from './vectorMath.js';
import { PhysicsSingularityError } from './gravity.js';
import { verifyCircularPrimaryAssumptions } from './lagrange.js';

/**
 * Classical unsoftened CR3BP effective potential Omega(x, y, z) in normalized rotating frame.
 * Primaries at x1 = -mu (mass 1-mu) and x2 = 1-mu (mass mu).
 */
export function computeCR3BPEffectivePotential(x, y, z, mu, { allowDisplayClamp = false } = {}) {
  const r1Sq = (x + mu) ** 2 + y * y + z * z;
  const r2Sq = (x - (1 - mu)) ** 2 + y * y + z * z;
  if (r1Sq <= 0 || r2Sq <= 0) {
    if (!allowDisplayClamp) {
      throw new PhysicsSingularityError('CR3BP effective potential singularity at primary center.');
    }
    const r1 = Math.sqrt(Math.max(r1Sq, 1e-12));
    const r2 = Math.sqrt(Math.max(r2Sq, 1e-12));
    return 0.5 * (x * x + y * y) + (1 - mu) / r1 + mu / r2;
  }
  return 0.5 * (x * x + y * y) + (1 - mu) / Math.sqrt(r1Sq) + mu / Math.sqrt(r2Sq);
}

/**
 * Jacobi Integral C_J = 2*Omega(x, y, z) - (vx^2 + vy^2 + vz^2) in normalized rotating CR3BP frame.
 */
export function computeJacobiConstant(pos, vel, mu) {
  const omega = computeCR3BPEffectivePotential(pos[0], pos[1], pos[2], mu);
  const v2 = vel[0] * vel[0] + vel[1] * vel[1] + vel[2] * vel[2];
  return 2 * omega - v2;
}

/**
 * Compute Jacobi Integral from instantaneous 3-body lab state by projecting
 * into the primary pair's normalized rotating barycentric frame.
 */
export function computeJacobiFromLabState(state, masses, G = 1) {
  if (!state?.pos || !state?.vel || !masses || masses.length < 3) {
    return { cj: null, mu: 0, isValidCR3BP: false, omega: 0 };
  }
  const indexed = masses.map((m, i) => ({ m, i })).sort((a, b) => b.m - a.m);
  const i1 = indexed[0].i;
  const i2 = indexed[1].i;
  const i3 = indexed[2].i;

  const m1 = masses[i1];
  const m2 = masses[i2];
  const M = m1 + m2;
  if (M <= 0) return { cj: null, mu: 0, isValidCR3BP: false, omega: 0 };
  const mu = m2 / M;

  const rRel = vSub(state.pos[i2], state.pos[i1]);
  const R = vLen(rRel);
  if (R < 1e-6) return { cj: null, mu, isValidCR3BP: false, omega: 0 };

  const comPos = [
    (m1 * state.pos[i1][0] + m2 * state.pos[i2][0]) / M,
    (m1 * state.pos[i1][1] + m2 * state.pos[i2][1]) / M,
    (m1 * state.pos[i1][2] + m2 * state.pos[i2][2]) / M,
  ];
  const comVel = [
    (m1 * state.vel[i1][0] + m2 * state.vel[i2][0]) / M,
    (m1 * state.vel[i1][1] + m2 * state.vel[i2][1]) / M,
    (m1 * state.vel[i1][2] + m2 * state.vel[i2][2]) / M,
  ];

  // General 3D orthonormal rotating basis:
  // e_x = r_12 / |r_12|, e_z = (r_12 x v_12) / |r_12 x v_12|, e_y = e_z x e_x
  const vRel = vSub(state.vel[i2], state.vel[i1]);
  const ex = [rRel[0] / R, rRel[1] / R, rRel[2] / R];
  const hVec = vCross(rRel, vRel);
  const hLen = vLen(hVec);
  if (hLen < 1e-10) {
    return { cj: null, mu, isValidCR3BP: false, omega: 0 };
  }
  const ez = [hVec[0] / hLen, hVec[1] / hLen, hVec[2] / hLen];
  const ey = vCross(ez, ex);

  const omega = Math.sqrt((G * M) / (R * R * R));
  const vScale = omega * R;

  const dr = [
    state.pos[i3][0] - comPos[0],
    state.pos[i3][1] - comPos[1],
    state.pos[i3][2] - comPos[2],
  ];
  const xRot = vDot(dr, ex) / R;
  const yRot = vDot(dr, ey) / R;
  const zRot = vDot(dr, ez) / R;

  const dv = [
    state.vel[i3][0] - comVel[0],
    state.vel[i3][1] - comVel[1],
    state.vel[i3][2] - comVel[2],
  ];
  // Rotating frame velocity: v_rot = v_inertial - omega x r
  const vxRot = vDot(dv, ex) / vScale + yRot;
  const vyRot = vDot(dv, ey) / vScale - xRot;
  const vzRot = vDot(dv, ez) / vScale;

  const cj = computeJacobiConstant([xRot, yRot, zRot], [vxRot, vyRot, vzRot], mu);
  const check = verifyCircularPrimaryAssumptions(state, masses, G);

  return { cj, mu, isValidCR3BP: check.verified, omega };
}

/**
 * Extract Zero-Velocity Curve (2*Omega(x, y, 0) = cj) contour segments
 * via marching squares in normalized rotating coordinates.
 */
export function computeZVCContourSegments({
  mu,
  cj,
  gridN = 48,
  extent = 2.2,
  outPos,
  maxSegments = 2000,
}) {
  if (!Number.isFinite(cj) || !Number.isFinite(mu)) return 0;
  const grid = new Float32Array(gridN * gridN);
  const step = (2 * extent) / (gridN - 1);

  for (let ix = 0; ix < gridN; ix++) {
    const x = -extent + ix * step;
    for (let iy = 0; iy < gridN; iy++) {
      const y = -extent + iy * step;
      grid[ix * gridN + iy] = 2 * computeCR3BPEffectivePotential(x, y, 0, mu, { allowDisplayClamp: true });
    }
  }

  let segCount = 0;
  const lerpEdge = (p1, p2, v1, v2) => {
    const denom = v2 - v1;
    const t = Math.abs(denom) > 1e-12 ? (cj - v1) / denom : 0.5;
    return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
  };

  for (let ix = 0; ix < gridN - 1; ix++) {
    const x0 = -extent + ix * step;
    const x1 = x0 + step;
    for (let iy = 0; iy < gridN - 1; iy++) {
      const y0 = -extent + iy * step;
      const y1 = y0 + step;
      const v00 = grid[ix * gridN + iy];
      const v10 = grid[(ix + 1) * gridN + iy];
      const v11 = grid[(ix + 1) * gridN + (iy + 1)];
      const v01 = grid[ix * gridN + (iy + 1)];

      const mask =
        (v00 >= cj ? 1 : 0) |
        (v10 >= cj ? 2 : 0) |
        (v11 >= cj ? 4 : 0) |
        (v01 >= cj ? 8 : 0);
      if (mask === 0 || mask === 15) continue;

      const pts = [];
      if ((v00 >= cj) !== (v10 >= cj)) pts.push(lerpEdge([x0, y0], [x1, y0], v00, v10)); // bottom
      if ((v10 >= cj) !== (v11 >= cj)) pts.push(lerpEdge([x1, y0], [x1, y1], v10, v11)); // right
      if ((v11 >= cj) !== (v01 >= cj)) pts.push(lerpEdge([x1, y1], [x0, y1], v11, v01)); // top
      if ((v01 >= cj) !== (v00 >= cj)) pts.push(lerpEdge([x0, y1], [x0, y0], v01, v00)); // left

      // Asymptotic decider for ambiguous saddle cells (masks 5 and 10)
      if (pts.length === 4) {
        const vCenter = 0.25 * (v00 + v10 + v11 + v01);
        const centerInside = vCenter >= cj;
        if ((mask === 5 && !centerInside) || (mask === 10 && centerInside)) {
          // Pair (0, 3) and (1, 2)
          const tmp = pts[1];
          pts[1] = pts[3];
          pts[3] = tmp;
        }
      }

      for (let k = 0; k + 1 < pts.length; k += 2) {
        if (segCount >= maxSegments) return segCount;
        const base = segCount * 6;
        outPos[base] = pts[k][0];
        outPos[base + 1] = pts[k][1];
        outPos[base + 2] = 0;
        outPos[base + 3] = pts[k + 1][0];
        outPos[base + 4] = pts[k + 1][1];
        outPos[base + 5] = 0;
        segCount++;
      }
    }
  }
  return segCount;
}
