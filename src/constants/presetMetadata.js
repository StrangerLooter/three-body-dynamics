/**
 * Verified Preset Historical & Scientific Provenance Registry.
 * Keys correspond directly to PRESETS in src/physics/presets.js.
 */

export const PRESET_PROVENANCE = {
  solarSystem: {
    key: 'solarSystem',
    family: 'teaching-analogue',
    discoverer: 'Three-Body Dynamics (Normalized Teaching Preset)',
    year: 2026,
    source: 'Internal normalized 3-body planetary analogue (G = 1)',
    units: 'Normalized (G = 1)',
    frame: 'Heliocentric initial frame',
    expectedPeriod: null,
    verificationStatus: 'illustrative-only',
  },
  solarSystemJPL: {
    key: 'solarSystemJPL',
    family: 'astronomical-subset',
    discoverer: 'NASA/JPL Horizons (DE441, jup365_merged, mar099)',
    year: 2021,
    source: 'JPL Horizons J2000.0 Ephemeris Snapshot (JD 2451544.5 TDB), shifted to 3-body barycenter',
    units: 'AU, M_sun, Julian Years',
    frame: 'Ecliptic J2000.0 (3-body barycentric)',
    expectedPeriod: null,
    verificationStatus: 'provenance-verified-subset',
  },
  sunEarthJupiter: {
    key: 'sunEarthJupiter',
    family: 'astronomical-subset',
    discoverer: 'IAU / Classical Keplerian Circular Approximation',
    year: 2015,
    source: 'Circular coplanar 1 AU / 5.204 AU reference configuration in AU/yr units',
    units: 'AU, M_sun, yr',
    frame: 'Barycentric orbital plane',
    expectedPeriod: 1.0,
    verificationStatus: 'unit-benchmark-verified',
  },
  figureEight: {
    key: 'figureEight',
    family: 'periodic-choreography',
    discoverer: 'Cris Moore (1993); Alain Chenciner & Richard Montgomery (2000)',
    year: 2000,
    source: 'Annals of Mathematics 152(3), pp. 881–901 (zero angular momentum planar choreography)',
    units: 'Dimensionless (G = 1, m = 1)',
    frame: 'Planar barycentric center-of-mass frame',
    expectedPeriod: 6.3259,
    verificationStatus: 'recurrence-verified',
  },
  lagrangeTriangle: {
    key: 'lagrangeTriangle',
    family: 'central-configuration',
    discoverer: 'Joseph-Louis Lagrange',
    year: 1772,
    source: 'Essai sur le Problème des Trois Corps (equilateral relative equilibrium)',
    units: 'Dimensionless (G = 1)',
    frame: 'Planar rotating equilibrium',
    expectedPeriod: null,
    verificationStatus: 'equilibrium-verified',
  },
  hierarchical: {
    key: 'hierarchical',
    family: 'hierarchical-triple',
    discoverer: 'Classical Tight-Binary + Distant Perturber Configuration',
    year: 2026,
    source: 'Internal hierarchical stability demonstration (softened)',
    units: 'Normalized (G = 1)',
    frame: 'Barycentric 3D',
    expectedPeriod: null,
    verificationStatus: 'illustrative-only',
  },
  chaos: {
    key: 'chaos',
    family: 'chaotic-scattering',
    discoverer: 'Deterministic Three-Body Scattering Demonstration',
    year: 2026,
    source: 'Internal equal-mass chaotic encounter preset',
    units: 'Normalized (G = 1)',
    frame: 'Barycentric 3D',
    expectedPeriod: null,
    verificationStatus: 'illustrative-only',
  },
  restricted: {
    key: 'restricted',
    family: 'cr3bp',
    discoverer: 'Leonhard Euler & Carl Gustav Jacob Jacobi',
    year: 1836,
    source: 'Circular Restricted Three-Body Problem (dominant binary + negligible test mass)',
    units: 'Normalized (G = 1)',
    frame: 'Inertial barycentric (CR3BP Jacobi monitored)',
    expectedPeriod: null,
    verificationStatus: 'cr3bp-verified',
  },
};

export function getPresetProvenance(key) {
  return PRESET_PROVENANCE[key] || null;
}
