import { SOFTENING_SQ, vLen } from './vectorMath.js';
import { computeFieldAt, computePotentialAtCoords } from './gravity.js';

/**
 * Evaluate Newtonian acceleration at (px, py, pz) into an existing 3-element output array
 * to avoid per-sample heap allocations.
 */
export function evalFieldScalar(px, py, pz, positions, masses, G = 1, softeningSq = SOFTENING_SQ, out = [0, 0, 0]) {
  let ax = 0, ay = 0, az = 0;
  for (let j = 0; j < positions.length; j++) {
    const pj = positions[j];
    const dx = pj[0] - px;
    const dy = pj[1] - py;
    const dz = pj[2] - pz;
    const distSq = dx * dx + dy * dy + dz * dz + softeningSq;
    if (distSq <= 0) continue;
    const dist = Math.sqrt(distSq);
    const f = (G * masses[j]) / (distSq * dist);
    ax += dx * f;
    ay += dy * f;
    az += dz * f;
  }
  out[0] = ax;
  out[1] = ay;
  out[2] = az;
  return out;
}

/**
 * Integrate field-line curves in normalized field direction +/- g_eps / |g_eps| using RK4.
 * Writes line segments into `outPos` (Float32Array) and returns segment count.
 */
export function integrateFieldLines({
  positions,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  outPos,
  maxSegments,
  seedsPerBody = 6,
  seedRadius = 0.32,
  stepSize = 0.16,
  maxStepsPerLine = 26,
  extent = 4.2,
}) {
  let segCount = 0;
  const k1 = [0, 0, 0];
  const k2 = [0, 0, 0];
  const k3 = [0, 0, 0];
  const k4 = [0, 0, 0];

  const evalDir = (px, py, pz, out) => {
    evalFieldScalar(px, py, pz, positions, masses, G, softeningSq, out);
    const mag = Math.sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2]);
    if (mag < 1e-8) return false;
    out[0] /= mag;
    out[1] /= mag;
    out[2] /= mag;
    return true;
  };

  for (let b = 0; b < positions.length; b++) {
    const bp = positions[b];
    for (let s = 0; s < seedsPerBody; s++) {
      const ang = (s / seedsPerBody) * Math.PI * 2;
      let px = bp[0] + Math.cos(ang) * seedRadius;
      let py = bp[1] + Math.sin(ang) * seedRadius;
      let pz = bp[2];

      // Integrate outward (opposite to inward gravitational acceleration: -g_hat)
      for (let step = 0; step < maxStepsPerLine; step++) {
        if (segCount >= maxSegments) return segCount;
        if (Math.abs(px) > extent || Math.abs(py) > extent || Math.abs(pz) > extent) break;

        if (!evalDir(px, py, pz, k1)) break;
        const h = -stepSize;
        if (!evalDir(px + 0.5 * h * k1[0], py + 0.5 * h * k1[1], pz + 0.5 * h * k1[2], k2)) break;
        if (!evalDir(px + 0.5 * h * k2[0], py + 0.5 * h * k2[1], pz + 0.5 * h * k2[2], k3)) break;
        if (!evalDir(px + h * k3[0], py + h * k3[1], pz + h * k3[2], k4)) break;

        const nx = px + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
        const ny = py + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
        const nz = pz + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);

        const base = segCount * 6;
        outPos[base] = px;
        outPos[base + 1] = py;
        outPos[base + 2] = pz;
        outPos[base + 3] = nx;
        outPos[base + 4] = ny;
        outPos[base + 5] = nz;
        segCount++;

        px = nx;
        py = ny;
        pz = nz;
      }
    }
  }
  return segCount;
}

/**
 * Compute continuous marching-squares potential isoline contours on the z = 0 plane.
 * Writes line segments into `outPos` (Float32Array) and returns segment count.
 */
export function computePotentialContours({
  positions,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  outPos,
  maxSegments,
  gridN = 28,
  extent = 3.8,
  levels = [-4.0, -2.5, -1.6, -1.0, -0.6, -0.35],
  phiGrid = null,
}) {
  const grid = phiGrid || new Float32Array(gridN * gridN);
  const invN = 1 / (gridN - 1);
  const step = (2 * extent) * invN;

  for (let ix = 0; ix < gridN; ix++) {
    const x = (ix * invN - 0.5) * 2 * extent;
    for (let iy = 0; iy < gridN; iy++) {
      const y = (iy * invN - 0.5) * 2 * extent;
      try {
        grid[ix * gridN + iy] = computePotentialAtCoords(x, y, 0, positions, masses, G, softeningSq);
      } catch (e) {
        grid[ix * gridN + iy] = -1e6;
      }
    }
  }

  let segCount = 0;
  const lerpEdge = (p1, p2, v1, v2, lvl) => {
    const denom = v2 - v1;
    const t = Math.abs(denom) > 1e-12 ? (lvl - v1) / denom : 0.5;
    return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
  };

  for (let l = 0; l < levels.length; l++) {
    const lvl = levels[l];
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

        const c00 = v00 >= lvl ? 1 : 0;
        const c10 = v10 >= lvl ? 2 : 0;
        const c11 = v11 >= lvl ? 4 : 0;
        const c01 = v01 >= lvl ? 8 : 0;
        const mask = c00 | c10 | c11 | c01;
        if (mask === 0 || mask === 15) continue;

        const pts = [];
        if ((c00 > 0) !== (c10 > 0)) pts.push(lerpEdge([x0, y0], [x1, y0], v00, v10, lvl));
        if ((c10 > 0) !== (c11 > 0)) pts.push(lerpEdge([x1, y0], [x1, y1], v10, v11, lvl));
        if ((c11 > 0) !== (c01 > 0)) pts.push(lerpEdge([x1, y1], [x0, y1], v11, v01, lvl));
        if ((c01 > 0) !== (c00 > 0)) pts.push(lerpEdge([x0, y1], [x0, y0], v01, v00, lvl));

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
  }
  return segCount;
}

/**
 * Integrate massless test particles (dr/dt = v, dv/dt = g_eps(r, t)) using RK4.
 * Test particles exert zero force on the three massive bodies.
 */
export function stepTestParticleRK4(pos, vel, positions, masses, G, softeningSq, dt) {
  const a1 = [0, 0, 0], a2 = [0, 0, 0], a3 = [0, 0, 0], a4 = [0, 0, 0];

  evalFieldScalar(pos[0], pos[1], pos[2], positions, masses, G, softeningSq, a1);
  const k1x = vel[0], k1y = vel[1], k1z = vel[2];

  const p2x = pos[0] + 0.5 * dt * k1x, p2y = pos[1] + 0.5 * dt * k1y, p2z = pos[2] + 0.5 * dt * k1z;
  const k2x = vel[0] + 0.5 * dt * a1[0], k2y = vel[1] + 0.5 * dt * a1[1], k2z = vel[2] + 0.5 * dt * a1[2];
  evalFieldScalar(p2x, p2y, p2z, positions, masses, G, softeningSq, a2);

  const p3x = pos[0] + 0.5 * dt * k2x, p3y = pos[1] + 0.5 * dt * k2y, p3z = pos[2] + 0.5 * dt * k2z;
  const k3x = vel[0] + 0.5 * dt * a2[0], k3y = vel[1] + 0.5 * dt * a2[1], k3z = vel[2] + 0.5 * dt * a2[2];
  evalFieldScalar(p3x, p3y, p3z, positions, masses, G, softeningSq, a3);

  const p4x = pos[0] + dt * k3x, p4y = pos[1] + dt * k3y, p4z = pos[2] + dt * k3z;
  const k4x = vel[0] + dt * a3[0], k4y = vel[1] + dt * a3[1], k4z = vel[2] + dt * a3[2];
  evalFieldScalar(p4x, p4y, p4z, positions, masses, G, softeningSq, a4);

  pos[0] += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
  pos[1] += (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
  pos[2] += (dt / 6) * (k1z + 2 * k2z + 2 * k3z + k4z);

  vel[0] += (dt / 6) * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]);
  vel[1] += (dt / 6) * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]);
  vel[2] += (dt / 6) * (a1[2] + 2 * a2[2] + 2 * a3[2] + a4[2]);
}

export function computeFieldVectorsGrid({
  gridPoints,
  positions,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  outPos,
}) {
  const fld = [0, 0, 0];
  for (let i = 0; i < gridPoints.length; i++) {
    const gp = gridPoints[i];
    evalFieldScalar(gp[0], gp[1], gp[2], positions, masses, G, softeningSq, fld);
    const mag = Math.sqrt(fld[0] * fld[0] + fld[1] * fld[1] + fld[2] * fld[2]);
    const len = Math.min(0.7, 0.06 + Math.log(1 + mag) * 0.22);
    const s = mag > 1e-9 ? len / mag : 0;
    const base = i * 6;
    outPos[base] = gp[0];
    outPos[base + 1] = gp[1];
    outPos[base + 2] = gp[2];
    outPos[base + 3] = gp[0] + fld[0] * s;
    outPos[base + 4] = gp[1] + fld[1] * s;
    outPos[base + 5] = gp[2] + fld[2] * s;
  }
}
