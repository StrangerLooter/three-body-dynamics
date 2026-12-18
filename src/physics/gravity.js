import { vAdd, vSub, vScale, vDot, SOFTENING_SQ } from './vectorMath.js';

/**
 * Typed error raised when two point masses or a sample point exactly overlap
 * under unsoftened (softeningSq === 0) Newtonian gravity.
 */
export class PhysicsSingularityError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'PhysicsSingularityError';
    this.code = 'PHYSICS_SINGULARITY';
    Object.assign(this, details);
  }
}

/**
 * Newtonian mutual gravitation:
 * a_i = G * sum_{j!=i} m_j * (r_j - r_i) / (|r_j - r_i|^2 + eps^2)^(3/2)
 */
export function computeAccelerations(positions, masses, G = 1, softeningSq = SOFTENING_SQ) {
  const n = positions.length;
  const acc = new Array(n);
  for (let i = 0; i < n; i++) {
    acc[i] = [0, 0, 0];
  }
  for (let i = 0; i < n; i++) {
    const pi = positions[i];
    const mi = masses[i];
    for (let j = i + 1; j < n; j++) {
      const pj = positions[j];
      const dx = pj[0] - pi[0];
      const dy = pj[1] - pi[1];
      const dz = pj[2] - pi[2];
      const distSq = dx * dx + dy * dy + dz * dz + softeningSq;
      if (distSq <= 0) {
        throw new PhysicsSingularityError(
          `Gravitational singularity: Body ${i + 1} and Body ${j + 1} overlap with softeningSq=0.`,
          { bodyA: i, bodyB: j }
        );
      }
      const dist = Math.sqrt(distSq);
      const invDist3 = 1 / (distSq * dist);

      const fi = G * masses[j] * invDist3;
      acc[i][0] += dx * fi;
      acc[i][1] += dy * fi;
      acc[i][2] += dz * fi;

      const fj = G * mi * invDist3;
      acc[j][0] -= dx * fj;
      acc[j][1] -= dy * fj;
      acc[j][2] -= dz * fj;
    }
  }
  return acc;
}

/**
 * State derivative for numerical integrators: { pos: vel, vel: acc }
 */
export function derivative(state, masses, G = 1, softeningSq = SOFTENING_SQ) {
  const acc = computeAccelerations(state.pos, masses, G, softeningSq);
  return { pos: state.vel.map((v) => [...v]), vel: acc };
}

/**
 * Gravitational field vector sampled at an arbitrary point in space.
 */
export function computeFieldAt(point, positions, masses, G = 1, softeningSq = SOFTENING_SQ) {
  let acc = [0, 0, 0];
  for (let j = 0; j < positions.length; j++) {
    const d = vSub(positions[j], point);
    const distSq = vDot(d, d) + softeningSq;
    if (distSq <= 0) {
      throw new PhysicsSingularityError(
        `Gravitational field singularity at sample point overlapping Body ${j + 1} with softeningSq=0.`,
        { bodyIndex: j }
      );
    }
    const dist = Math.sqrt(distSq);
    const factor = (G * masses[j]) / (distSq * dist);
    acc = vAdd(acc, vScale(d, factor));
  }
  return acc;
}

/**
 * Gravitational potential U sampled at an arbitrary point in space.
 * U = -G * sum_j (m_j / sqrt(|r_j - r|^2 + eps^2))
 */
export function computePotentialAt(point, positions, masses, G = 1, softeningSq = SOFTENING_SQ) {
  let u = 0;
  for (let j = 0; j < positions.length; j++) {
    const d = vSub(positions[j], point);
    const distSq = vDot(d, d) + softeningSq;
    if (distSq <= 0) {
      throw new PhysicsSingularityError(
        `Gravitational potential singularity at sample point overlapping Body ${j + 1} with softeningSq=0.`,
        { bodyIndex: j }
      );
    }
    const dist = Math.sqrt(distSq);
    u -= (G * masses[j]) / dist;
  }
  return u;
}

/**
 * Fast zero-allocation gravitational potential computation for scalar coordinates (px, py, pz).
 * Eliminates garbage collection pressure on high-vertex meshes (e.g. spacetime fabric).
 */
export function computePotentialAtCoords(px, py, pz, positions, masses, G = 1, softeningSq = SOFTENING_SQ) {
  let u = 0;
  for (let j = 0; j < positions.length; j++) {
    const pj = positions[j];
    const dx = pj[0] - px;
    const dy = pj[1] - py;
    const dz = pj[2] - pz;
    const distSq = dx * dx + dy * dy + dz * dz + softeningSq;
    if (distSq <= 0) {
      throw new PhysicsSingularityError(
        `Gravitational potential singularity at coords overlapping Body ${j + 1} with softeningSq=0.`,
        { bodyIndex: j }
      );
    }
    const dist = Math.sqrt(distSq);
    u -= (G * masses[j]) / dist;
  }
  return u;
}
