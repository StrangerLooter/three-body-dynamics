/**
 * Isolated unit conversion layer for Normalized (G=1) and Astronomical (M_sun, AU, yr) unit systems.
 */
export const AU_METERS = 1.495978707e11;
export const JULIAN_YEAR_DAYS = 365.25;
export const JULIAN_YEAR_SECONDS = JULIAN_YEAR_DAYS * 86400;
export const SOLAR_MASS_KG = 1.98847e30;
export const G_ASTRONOMICAL = 4 * Math.PI * Math.PI; // AU^3 / (M_sun * yr^2)
export const G_SI = 6.67430e-11; // m^3 / (kg * s^2)

export const UNIT_SYSTEMS = {
  normalized: {
    key: 'normalized',
    label: 'Normalized (G = 1)',
    lengthUnit: 'L₀',
    massUnit: 'M₀',
    timeUnit: 'T₀',
    velocityUnit: 'L₀/T₀',
    energyUnit: 'M₀·L₀²/T₀²',
    G: 1,
  },
  astronomical: {
    key: 'astronomical',
    label: 'Astronomical (M☉, AU, yr)',
    lengthUnit: 'AU',
    massUnit: 'M☉',
    timeUnit: 'yr',
    velocityUnit: 'AU/yr',
    energyUnit: 'M☉·AU²/yr²',
    G: G_ASTRONOMICAL,
  },
};

export function auPerDayToAuPerYear(vAuDay) {
  return vAuDay * JULIAN_YEAR_DAYS;
}

export function auToMeters(au) {
  return au * AU_METERS;
}

export function metersToAu(meters) {
  return meters / AU_METERS;
}

export function getUnitLabels(unitKey = 'normalized') {
  return UNIT_SYSTEMS[unitKey] || UNIT_SYSTEMS.normalized;
}
