import { vScale, SOFTENING_SQ } from './vectorMath.js';
import { G_ASTRONOMICAL } from './units.js';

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
 * Normalized Planetary Analogue (Illustrative Teaching Preset)
 * Handwritten normalized parameters with G = 1 in a heliocentric initial frame.
 */
export function presetSolarSystem() {
  const pSun = [0, 0, 0];
  const vSun = [0, 0, 0];

  const pJupiter = [1.5, 0, 0];
  const vJupiter = [0, 1.82, 0.01];

  const pMars = [2.4, 0, 0.1];
  const vMars = [0, 1.44, -0.015];

  return {
    name: 'NORMALIZED PLANETARY ANALOGUE',
    description: 'Illustrative normalized 3-body planetary analogue (G = 1, handwritten masses and velocities). Not real Solar System ephemeris data.',
    frame: 'Heliocentric initial frame (non-zero net momentum; COM drifts)',
    units: 'Normalized (G = 1)',
    G: 1,
    softeningSq: SOFTENING_SQ,
    bodyLabels: ['Body 1 (Primary)', 'Body 2 (Inner Analogue)', 'Body 3 (Outer Analogue)'],
    masses: [5.0, 0.03, 0.015],
    radii: [0.26, 0.17, 0.11],
    state: {
      pos: [pSun, pJupiter, pMars],
      vel: [vSun, vJupiter, vMars],
    },
  };
}

/**
 * Solar System — JPL Horizons J2000.0 Ephemeris Snapshot (Sun, Jupiter, Mars)
 * Source: NASA/JPL Horizons API (DE441, jup365_merged, mar099)
 * Epoch: JD 2451544.500000000 (2000-Jan-01 00:00:00.0000 TDB)
 * Reference Frame: Ecliptic of J2000.0, Center: Solar System Barycenter (500@0)
 * Units: AU, Solar Masses (M_sun), Julian Years (365.25 d), G = 4*pi^2 AU^3/(M_sun*yr^2)
 */
export function presetSolarSystemJPL() {
  const DAYS_PER_JULIAN_YEAR = 365.25;
  const G_AU_YR = 4 * Math.PI * Math.PI; // ~39.47841760435743 AU^3 / (M_sun * yr^2)

  // IAU 2015 / DE441 solar-to-planet mass ratios
  const mSun = 1.0;
  const mJupiter = 1.0 / 1047.348644; // ~9.547919e-4 M_sun
  const mMars = 1.0 / 3098703.59; // ~3.227151e-7 M_sun
  const masses = [mSun, mJupiter, mMars];

  // Raw JPL Horizons state vectors (AU and AU/day) at 2000-01-01 00:00:00 TDB
  const posAU = [
    [-7.139867342351965e-3, -2.792293024590130e-3, 2.063456515496323e-4], // Sun (10)
    [3.996320621351185e0, 2.932560894863292e0, -1.016166987472685e-1],   // Jupiter (599)
    [1.383221198696652e0, -2.380201528357476e-2, -3.441166875772084e-2], // Mars (499)
  ];
  const velAUYear = [
    [5.374261984736907e-6 * DAYS_PER_JULIAN_YEAR, -7.410968933449047e-6 * DAYS_PER_JULIAN_YEAR, -9.423856739196385e-8 * DAYS_PER_JULIAN_YEAR],
    [-4.558376533394469e-3 * DAYS_PER_JULIAN_YEAR, 6.439863253809189e-3 * DAYS_PER_JULIAN_YEAR, 7.537585811287700e-5 * DAYS_PER_JULIAN_YEAR],
    [7.533013979365041e-4 * DAYS_PER_JULIAN_YEAR, 1.517888770772437e-2 * DAYS_PER_JULIAN_YEAR, 2.996589720758015e-4 * DAYS_PER_JULIAN_YEAR],
  ];

  // Shift 3-body subset to its own barycentric frame (Galilean translation/boost)
  const state = toBarycentricFrame(posAU, velAUYear, masses);

  return {
    name: 'SOLAR SYSTEM (JPL J2000.0)',
    description:
      'Three-body Sun–Jupiter–Mars model initialized from a JPL Horizons DE441 ephemeris snapshot at J2000.0 (2000-01-01 00:00 TDB). Other Solar System bodies are omitted, so this is not a full planetary ephemeris propagation.',
    frame: '3-body subset barycentric (Ecliptic of J2000.0)',
    units: 'AU, M_sun, Julian yr (G = 4π²)',
    G: G_AU_YR,
    softeningSq: 0,
    dtDefault: 0.002,
    bodyLabels: ['Sun (10)', 'Jupiter (599)', 'Mars (499)'],
    physicalRadiiAU: [0.00465047, 0.00047789, 0.00002266], // Illustrative physical radii in AU
    masses,
    radii: [0.32, 0.20, 0.12], // Visual render radii (not to astronomical scale)
    provenance: {
      source: 'NASA/JPL Horizons System (ssd.jpl.nasa.gov/api/horizons.api)',
      epoch: 'JD 2451544.500000000 (2000-Jan-01 00:00:00.0000 TDB)',
      ephemeris: 'DE441 / jup365_merged / mar099',
      center: 'Solar System Barycenter (500@0)',
      retrievalDate: '2026-12-19',
    },
    state,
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

export function presetSunEarthJupiter() {
  const mSun = 1.0;
  const mEarth = 3.003489e-6;
  const mJupiter = 1.0 / 1047.348644;
  const masses = [mSun, mEarth, mJupiter];
  const rEarth = 1.0;
  const rJup = 5.203;
  const vEarth = Math.sqrt(G_ASTRONOMICAL * (mSun + mEarth) / rEarth);
  const vJup = Math.sqrt(G_ASTRONOMICAL * (mSun + mJupiter) / rJup);
  const state = toBarycentricFrame(
    [[0, 0, 0], [rEarth, 0, 0], [0, rJup, 0]],
    [[0, 0, 0], [0, vEarth, 0], [-vJup, 0, 0]],
    masses
  );
  return {
    name: 'SUN–EARTH–JUPITER (AU/yr)',
    description: 'Real-units (M☉, AU, Julian yr, G = 4π²) idealized circular Sun–Earth–Jupiter system.',
    frame: 'Barycentric (COM = 0, P = 0)',
    units: 'AU, M_sun, Julian yr (G = 4π²)',
    unitSystem: 'astronomical',
    G: G_ASTRONOMICAL,
    softeningSq: 0,
    dtDefault: 0.002,
    bodyLabels: ['Sun', 'Earth', 'Jupiter'],
    masses,
    radii: [0.28, 0.13, 0.20],
    state,
  };
}

export const PRESETS = {
  solarSystem: presetSolarSystem,
  solarSystemJPL: presetSolarSystemJPL,
  sunEarthJupiter: presetSunEarthJupiter,
  figureEight: presetFigureEight,
  lagrangeTriangle: presetLagrangeTriangle,
  hierarchical: presetHierarchicalTriple,
  chaos: presetUnstableChaos,
  restricted: presetRestrictedThreeBody,
};
