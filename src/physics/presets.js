import { vScale, SOFTENING_SQ } from './vectorMath.js';

/**
 * Shift positions and velocities into the barycentric (center-of-mass) frame
 * so COM = [0, 0, 0] and total linear momentum P = [0, 0, 0].
 */
export function toBarycentricFrame(pos, vel, masses) {
  let totalMass = 0;
  const comPos = [0, 0, 0];
  const comVel = [0, 0, 0];
  for (let i = 0; i < masses.length; i++) {
    const m = masses[i];
    totalMass += m;
    comPos[0] += m * pos[i][0];
    comPos[1] += m * pos[i][1];
    comPos[2] += m * pos[i][2];
    comVel[0] += m * vel[i][0];
    comVel[1] += m * vel[i][1];
    comVel[2] += m * vel[i][2];
  }
  if (totalMass <= 0) return { pos, vel };
  comPos[0] /= totalMass;
  comPos[1] /= totalMass;
  comPos[2] /= totalMass;
  comVel[0] /= totalMass;
  comVel[1] /= totalMass;
  comVel[2] /= totalMass;
  return {
    pos: pos.map((p) => [p[0] - comPos[0], p[1] - comPos[1], p[2] - comPos[2]]),
    vel: vel.map((v) => [v[0] - comVel[0], v[1] - comVel[1], v[2] - comVel[2]]),
  };
}

/**
 * Solar Planetary System
 * Heliocentric initial frame (primary starts at rest at origin; net momentum is non-zero).
 */
export function presetSolarSystem() {
  const pSun = [0, 0, 0];
  const vSun = [0, 0, 0];

  const pJupiter = [1.5, 0, 0];
  const vJupiter = [0, 1.82, 0.01];

  const pMars = [2.4, 0, 0.1];
  const vMars = [0, 1.44, -0.015];

  return {
    name: 'SOLAR PLANETARY SYSTEM',
    frame: 'Heliocentric initial frame (non-zero net momentum; COM drifts)',
    units: 'Normalized (G = 1)',
    softeningSq: SOFTENING_SQ,
    bodyLabels: ['Body 1 (Primary)', 'Body 2 (Inner)', 'Body 3 (Outer)'],
    masses: [5.0, 0.03, 0.015],
    radii: [0.26, 0.17, 0.11],
    state: {
      pos: [pSun, pJupiter, pMars],
      vel: [vSun, vJupiter, vMars],
    },
  };
}

/**
 * Chenciner–Montgomery Figure-Eight choreography (Planar, L = 0, P = 0)
 * Standard planar periodic three-body solution in the z = 0 plane.
 */
export function presetFigureEight() {
  const p1 = [0, 0, 0];
  const v1 = [-0.93240737, -0.86473146, 0];

  const p2 = [0.97000436, -0.24308753, 0];
  const v2 = vScale(v1, -0.5);

  const p3 = [-0.97000436, 0.24308753, 0];
  const v3 = vScale(v1, -0.5);

  return {
    name: 'FIGURE-8 ORBIT',
    frame: 'Barycentric planar (z = 0, COM = 0, P = 0, L = 0)',
    units: 'Normalized (G = 1, m = 1)',
    softeningSq: 0, // Classical unsoftened Newtonian choreography
    bodyLabels: ['Body 1', 'Body 2', 'Body 3'],
    masses: [1, 1, 1],
    radii: [0.22, 0.15, 0.12],
    state: {
      pos: [p1, p2, p3],
      vel: [v1, v2, v3],
    },
  };
}

/**
 * Hierarchical Triple system (Central primary + inner companion + outer tertiary)
 */
export function presetHierarchicalTriple() {
  const masses = [2.5, 0.4, 0.1];
  const state = toBarycentricFrame(
    [
      [0, 0, 0],
      [0.85, 0, 0],
      [2.6, 0.4, 0.3],
    ],
    [
      [0, -0.15, 0],
      [0, 1.72, 0],
      [-0.08, 0.96, 0.02],
    ],
    masses
  );

  return {
    name: 'HIERARCHICAL TRIPLE',
    frame: 'Barycentric (COM = 0, P = 0)',
    units: 'Normalized (G = 1)',
    softeningSq: SOFTENING_SQ,
    bodyLabels: ['Body 1', 'Body 2', 'Body 3'],
    masses,
    radii: [0.24, 0.14, 0.10],
    state,
  };
}

/**
 * Equal-Mass Chaotic orbital configuration
 */
export function presetUnstableChaos() {
  const masses = [1.2, 1.0, 0.8];
  const state = toBarycentricFrame(
    [
      [0, 0, 0],
      [1.2, 0, 0.2],
      [-0.9, 0.8, -0.2],
    ],
    [
      [0.05, 0.05, 0],
      [-0.4, 0.65, 0.05],
      [0.3, -0.75, -0.05],
    ],
    masses
  );

  return {
    name: 'EQUAL-MASS CHAOS',
    frame: 'Barycentric (COM = 0, P = 0)',
    units: 'Normalized (G = 1)',
    softeningSq: SOFTENING_SQ,
    bodyLabels: ['Body 1', 'Body 2', 'Body 3'],
    masses,
    radii: [0.22, 0.14, 0.11],
    state,
  };
}

/**
 * Restricted Three-Body regime
 */
export function presetRestrictedThreeBody() {
  const masses = [2.0, 0.8, 0.001];
  const state = toBarycentricFrame(
    [
      [-0.3, 0, 0],
      [0.6, 0, 0],
      [0, 2.2, 0.3],
    ],
    [
      [0, -0.38, 0],
      [0, 0.72, 0],
      [-0.35, 0, 0.015],
    ],
    masses
  );

  return {
    name: 'RESTRICTED THREE-BODY',
    frame: 'Barycentric (COM = 0, P = 0)',
    units: 'Normalized (G = 1)',
    softeningSq: SOFTENING_SQ,
    bodyLabels: ['Body 1', 'Body 2', 'Body 3 (Test Mass)'],
    masses,
    radii: [0.24, 0.14, 0.09],
    state,
  };
}

export function presetLagrangeTriangle() {
  const v = Math.sqrt(1.0 / Math.sqrt(3.0)); // ~0.7598357
  const vHalf = v / 2;
  const vSqrt3Half = (v * Math.sqrt(3.0)) / 2; // ~0.658037

  return {
    name: 'LAGRANGE EQUILATERAL TRIANGLE',
    frame: 'Barycentric planar (z = 0, COM = 0, P = 0)',
    units: 'Normalized (G = 1, m = 1, R = 1)',
    softeningSq: 0,
    bodyLabels: ['Body 1', 'Body 2', 'Body 3'],
    masses: [1.0, 1.0, 1.0],
    radii: [0.18, 0.16, 0.14],
    state: {
      pos: [
        [1.0, 0.0, 0.0],
        [-0.5, Math.sqrt(3.0) / 2.0, 0.0],
        [-0.5, -Math.sqrt(3.0) / 2.0, 0.0],
      ],
      vel: [
        [0.0, v, 0.0],
        [-vSqrt3Half, -vHalf, 0.0],
        [vSqrt3Half, -vHalf, 0.0],
      ],
    },
  };
}

export const PRESETS = {
  solarSystem: presetSolarSystem,
  figureEight: presetFigureEight,
  lagrangeTriangle: presetLagrangeTriangle,
  hierarchical: presetHierarchicalTriple,
  chaos: presetUnstableChaos,
  restricted: presetRestrictedThreeBody,
};
