import { vDot, vLen, vCross, vScale, vSub, SOFTENING_SQ } from './vectorMath.js';
import { computePotentialAtCoords, PhysicsSingularityError } from './gravity.js';
import { computeCOM, computeAngularMomentum } from './conservation.js';

export const DEFAULT_DISPLAY_MAX_DEPTH = 1.6;
export const DEFAULT_PHI_REFERENCE = 3.0;
export const VISUAL_MIN_DIST_SQ = 1e-4; // Visual-only saturation floor for unsoftened point sources

/**
 * Smooth bounded visualization mapping from Newtonian scalar potential Phi to display height h:
 * h = -H_max * tanh(|Phi| / Phi_ref)
 * This is a display relief mapping, not a geometric spacetime embedding.
 */
export function mapPotentialToDisplayHeight(
  phi,
  { maxDepth = DEFAULT_DISPLAY_MAX_DEPTH, phiRef = DEFAULT_PHI_REFERENCE } = {}
) {
  if (!Number.isFinite(phi) || !Number.isFinite(maxDepth) || !Number.isFinite(phiRef) || phiRef <= 0) {
    return 0;
  }
  const mag = Math.abs(phi);
  return -maxDepth * Math.tanh(mag / phiRef);
}

/**
 * Evaluate Newtonian potential at scalar coordinates with explicit validation.
 * For display sampling (`saturateOnSingularity: true`), clamps visual denominator floor
 * without altering the underlying physics simulation.
 */
export function evaluatePotentialSample(
  px,
  py,
  pz,
  positions,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  { saturateOnSingularity = false } = {}
) {
  if (!Number.isFinite(G) || G < 0 || !Number.isFinite(softeningSq) || softeningSq < 0) {
    throw new Error(`Invalid potential parameters G=${G}, softeningSq=${softeningSq}`);
  }
  if (!saturateOnSingularity) {
    return computePotentialAtCoords(px, py, pz, positions, masses, G, softeningSq);
  }
  let u = 0;
  let saturated = false;
  for (let j = 0; j < positions.length; j++) {
    const pj = positions[j];
    const m = masses[j];
    const dx = pj[0] - px;
    const dy = pj[1] - py;
    const dz = pj[2] - pz;
    let distSq = dx * dx + dy * dy + dz * dz + softeningSq;
    if (distSq < VISUAL_MIN_DIST_SQ) {
      distSq = VISUAL_MIN_DIST_SQ;
      saturated = true;
    }
    u -= (G * m) / Math.sqrt(distSq);
  }
  return { phi: u, saturated };
}

function normalizeVec(v) {
  const l = vLen(v);
  return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null;
}

/**
 * Compute an orthonormal sampling plane basis { origin, u, v, normal, mode }
 * centered on the system's center of mass (offset along normal for visual separation).
 */
export function computeSamplingPlaneBasis(
  state,
  masses,
  { mode = 'orbitalPlane', prevBasis = null, offset = -1.6 } = {}
) {
  const com = state && masses ? computeCOM(state, masses) : [0, 0, 0];

  if (mode === 'worldXZ') {
    const normal = [0, 1, 0];
    return {
      mode: 'worldXZ',
      origin: [com[0], com[1] + offset, com[2]],
      u: [1, 0, 0],
      v: [0, 0, 1],
      normal,
    };
  }

  // orbitalPlane: derive normal from total angular momentum L when well-defined
  let normal = null;
  if (state && masses) {
    const L = computeAngularMomentum(state, masses);
    normal = normalizeVec(L);
  }
  // If L ~ 0 (e.g. planar Figure-8 choreography), derive plane normal from 3-body triangle or position-velocity cross
  if (!normal && state?.pos && state.pos.length >= 3) {
    const p1 = state.pos[0];
    const p2 = state.pos[1];
    const p3 = state.pos[2];
    const e1 = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
    const e2 = [p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]];
    normal = normalizeVec(vCross(e1, e2));
    if (!normal && state?.vel && state.vel.length >= 2) {
      const v1 = state.vel[0];
      const v2 = state.vel[1];
      const dv = [v2[0] - v1[0], v2[1] - v1[1], v2[2] - v1[2]];
      normal = normalizeVec(vCross(e1, dv));
    }
  }
  if (!normal) {
    normal = [0, 1, 0];
  } else if (prevBasis?.normal && vDot(normal, prevBasis.normal) < -0.95) {
    // Avoid abrupt 180-degree flips across zero-momentum crossings
    normal = vScale(normal, -1);
  }

  // Choose stable in-plane basis vector u
  let seed = prevBasis?.u || [1, 0, 0];
  let proj = vSub(seed, vScale(normal, vDot(seed, normal)));
  let u = normalizeVec(proj);
  if (!u) {
    seed = Math.abs(normal[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
    proj = vSub(seed, vScale(normal, vDot(seed, normal)));
    u = normalizeVec(proj) || [1, 0, 0];
  }

  const v = normalizeVec(vCross(normal, u)) || [0, 0, 1];
  const origin = [
    com[0] + normal[0] * offset,
    com[1] + normal[1] * offset,
    com[2] + normal[2] * offset,
  ];

  return { mode: 'orbitalPlane', origin, u, v, normal };
}

/**
 * Sample potential relief over a gridN x gridN domain into preallocated typed arrays.
 * Zero per-vertex heap allocations.
 */
export function samplePotentialGrid({
  positions,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  basis,
  gridN,
  extent,
  maxDepth = DEFAULT_DISPLAY_MAX_DEPTH,
  phiRef = DEFAULT_PHI_REFERENCE,
  outPos,
  outPhi = null,
  outCol = null,
}) {
  if (!Number.isFinite(G) || G < 0 || !Number.isFinite(softeningSq) || softeningSq < 0) {
    throw new Error(`Invalid potential grid parameters G=${G}, softeningSq=${softeningSq}`);
  }
  for (let b = 0; b < positions.length; b++) {
    if (!Number.isFinite(masses[b]) || masses[b] < 0 || !positions[b].every(Number.isFinite)) {
      throw new Error(`Non-finite body state at index ${b}`);
    }
  }

  const { origin, u, v, normal } = basis;
  const ox = origin[0], oy = origin[1], oz = origin[2];
  const ux = u[0], uy = u[1], uz = u[2];
  const vx = v[0], vy = v[1], vz = v[2];
  const nx = normal[0], ny = normal[1], nz = normal[2];
  const invNMinus1 = gridN > 1 ? 1 / (gridN - 1) : 1;
  const bodyCount = positions.length;

  let minPhi = 0;
  let maxPhi = -Infinity;
  let anySaturated = false;

  for (let ix = 0; ix < gridN; ix++) {
    const su = (ix * invNMinus1 - 0.5) * 2 * extent;
    const baseX = ox + su * ux;
    const baseY = oy + su * uy;
    const baseZ = oz + su * uz;

    for (let iz = 0; iz < gridN; iz++) {
      const sv = (iz * invNMinus1 - 0.5) * 2 * extent;
      const px = baseX + sv * vx;
      const py = baseY + sv * vy;
      const pz = baseZ + sv * vz;

      let phi = 0;
      for (let j = 0; j < bodyCount; j++) {
        const pj = positions[j];
        const dx = pj[0] - px;
        const dy = pj[1] - py;
        const dz = pj[2] - pz;
        let distSq = dx * dx + dy * dy + dz * dz + softeningSq;
        if (distSq < VISUAL_MIN_DIST_SQ) {
          distSq = VISUAL_MIN_DIST_SQ;
          anySaturated = true;
        }
        phi -= (G * masses[j]) / Math.sqrt(distSq);
      }

      if (phi < minPhi) minPhi = phi;
      if (phi > maxPhi) maxPhi = phi;

      const t = Math.tanh(Math.abs(phi) / phiRef);
      const h = -maxDepth * t;

      const idx = (ix * gridN + iz) * 3;
      outPos[idx] = px + h * nx;
      outPos[idx + 1] = py + h * ny;
      outPos[idx + 2] = pz + h * nz;

      if (outPhi) outPhi[ix * gridN + iz] = phi;

      if (outCol) {
        // Monotonic depth color map: slate-blue rim -> cyan mid -> amber-violet well
        outCol[idx] = 0.14 + t * 0.78;
        outCol[idx + 1] = 0.42 + (1 - Math.abs(t - 0.5) * 2) * 0.40 - t * 0.15;
        outCol[idx + 2] = 0.72 + (1 - t) * 0.25 - t * 0.35;
      }
    }
  }

  return { minPhi, maxPhi, saturated: anySaturated };
}
