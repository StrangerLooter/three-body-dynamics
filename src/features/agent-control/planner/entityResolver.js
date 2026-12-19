/**
 * Entity, Preset, Integrator, Panel, Body, and Spoken Number / Scientific Notation Resolver.
 * Handles phrasing like "one times ten to the minus six", "half", "body two", "Velocity Verlet",
 * "Poincaré section", and contextual references ("it", "selected body").
 */

export const PRESET_ALIASES = Object.freeze([
  { id: 'figureEight', label: 'Figure-8 Orbit', keys: ['figure-8', 'figure 8', 'figure8', 'figure eight', 'eight orbit'] },
  { id: 'lagrangeTriangle', label: 'Lagrange Equilateral Triangle', keys: ['lagrange triangle', 'equilateral triangle', 'equilateral', 'triangle', 'lagrange orbit'] },
  { id: 'sunEarthJupiter', label: 'Sun–Earth–Jupiter (AU/yr)', keys: ['sun earth jupiter', 'sun-earth-jupiter', 'real units', 'au/yr'] },
  { id: 'solarSystemJPL', label: 'Solar System (JPL J2000.0)', keys: ['jpl', 'j2000', 'horizons'] },
  { id: 'solarSystem', label: 'Normalized Planetary Analogue', keys: ['solar system', 'planetary analogue', 'solar'] },
  { id: 'hierarchical', label: 'Hierarchical Triple', keys: ['hierarchical triple', 'hierarchical', 'triple'] },
  { id: 'chaos', label: 'Equal-Mass Chaos', keys: ['equal-mass chaos', 'equal mass chaos', 'equal mass', 'chaos preset', 'chaos orbit', 'chaos'] },
  { id: 'restricted', label: 'Restricted Three-Body (CR3BP)', keys: ['restricted three-body', 'restricted three body', 'restricted', 'cr3bp'] },
]);

export const INTEGRATOR_ALIASES = Object.freeze([
  { id: 'yoshida4', label: 'Yoshida 4', keys: ['yoshida4', 'yoshida 4', 'yoshida 4th', 'yoshida'] },
  { id: 'verlet', label: 'Velocity Verlet', keys: ['velocity verlet', 'verlet', 'leapfrog'] },
  { id: 'euler', label: 'Forward Euler', keys: ['forward euler', 'euler'] },
  { id: 'rk4', label: 'Runge-Kutta 4', keys: ['runge-kutta', 'runge kutta', 'rk4', 'rk 4'] },
]);

export const ANALYSIS_TAB_ALIASES = Object.freeze([
  { id: 'poincare', keys: ['poincaré', 'poincare'] },
  { id: 'phasespace', keys: ['phase space', 'phasespace', 'x vs vx'] },
  { id: 'angular', keys: ['angular momentum'] },
  { id: 'momentum', keys: ['momentum'] },
  { id: 'distances', keys: ['distances', 'pairwise', 'separation', 'separations'] },
  { id: 'error', keys: ['numerical error', 'drift'] },
  { id: 'validation', keys: ['validation lab', 'validation'] },
  { id: 'research', keys: ['research', 'batch', 'monte carlo'] },
  { id: 'chaos', keys: ['chaos lab', 'divergence', 'chaos tab'] },
  { id: 'energy', keys: ['energy diagnostics', 'energy analysis', 'energy chart', 'energy graph', 'energy'] },
]);

export const WORKSPACE_PANEL_ALIASES = Object.freeze([
  { id: 'energy-monitor', keys: ['energy monitor', 'energy graph', 'energy chart', 'total energy', 'energy window'] },
  { id: 'distances-monitor', keys: ['distances monitor', 'distance graph', 'pairwise distances'] },
  { id: 'momentum-monitor', keys: ['momentum monitor', 'angular momentum monitor', 'momentum graph'] },
  { id: 'numerical-diagnostics', keys: ['numerical diagnostics', 'diagnostics window'] },
  { id: 'body-inspector', keys: ['body inspector', 'telemetry inspector'] },
  { id: 'chaos-monitor', keys: ['chaos monitor', 'lyapunov monitor', 'divergence graph'] },
  { id: 'cr3bp-jacobi', keys: ['jacobi window', 'cr3bp monitor', 'jacobi monitor'] },
  { id: 'event-log', keys: ['event log', 'logs window'] },
  { id: 'validation-lab', keys: ['validation lab window', 'validation lab'] },
  { id: 'system-controls', keys: ['system controls', 'kernel controls'] },
  { id: 'batch-studio', keys: ['batch studio', 'monte carlo studio'] },
]);

export const WORKSPACE_PRESET_ALIASES = Object.freeze([
  { id: 'missionOverview', keys: ['mission overview'] },
  { id: 'scientificAnalysis', keys: ['scientific analysis'] },
  { id: 'chaosStability', keys: ['chaos stability', 'chaos and stability'] },
  { id: 'minimalFocus', keys: ['minimal focus', 'minimal workspace'] },
]);

const WORD_NUMBERS = Object.freeze({
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
  half: 0.5,
  quarter: 0.25,
  twice: 2,
  double: 2,
  // Hindi / Hinglish spoken numbers (safe unambiguous forms)
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  paanch: 5,
  aadha: 0.5,
  dugna: 2,
});

function parseMantissaOrWords(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (/^[+-]?\d+(?:\.\d+)?$/.test(s)) {
    const val = Number(s);
    return Number.isFinite(val) ? val : null;
  }
  const negMatch = s.match(/^(?:minus|negative|-)\s+(.+)$/);
  if (negMatch) {
    const mag = parseMantissaOrWords(negMatch[1]);
    return mag != null ? -mag : null;
  }
  const pointMatch = s.match(
    /^(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten)?\s*point\s+((?:zero|one|two|three|four|five|six|seven|eight|nine|\d)(?:\s+(?:zero|one|two|three|four|five|six|seven|eight|nine|\d))*)$/
  );
  if (pointMatch) {
    const intPart = pointMatch[1] ? (WORD_NUMBERS[pointMatch[1]] ?? pointMatch[1]) : '0';
    const fracTokens = pointMatch[2].split(/\s+/).map((t) => WORD_NUMBERS[t] ?? t);
    const val = Number(`${intPart}.${fracTokens.join('')}`);
    return Number.isFinite(val) ? val : null;
  }
  if (s === 'one hundred' || s === 'a hundred') return 100;
  if (s === 'half' || s === 'one half') return 0.5;
  if (s === 'quarter' || s === 'one quarter') return 0.25;
  if (s === 'one tenth' || s === 'a tenth') return 0.1;
  const compoundTen = s.match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-]+(one|two|three|four|five|six|seven|eight|nine)$/);
  if (compoundTen) {
    return WORD_NUMBERS[compoundTen[1]] + WORD_NUMBERS[compoundTen[2]];
  }
  if (Object.prototype.hasOwnProperty.call(WORD_NUMBERS, s)) {
    return WORD_NUMBERS[s];
  }
  return null;
}

export function parseSpokenNumber(raw) {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const text = String(raw).trim().toLowerCase().replace(/[.?!]+$/, '').trim();
  if (!text) return null;

  // Direct numeric / scientific literal (e.g. 0.002, 1e-6, 2.5e-4, 2x)
  const direct = text.replace(/×|x$/g, '').trim();
  if (/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(direct)) {
    const val = Number(direct);
    return Number.isFinite(val) ? val : null;
  }

  // Spoken scientific notation: "one point five times ten to the minus four" / "2.5 x 10^-5"
  const sciWords = text.match(
    /^((?:minus|negative|-)?\s*(?:\d+(?:\.\d+)?|(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)\s+point\s+(?:zero|one|two|three|four|five|six|seven|eight|nine|\d)(?:\s+(?:zero|one|two|three|four|five|six|seven|eight|nine|\d))*|zero|one|two|three|four|five|six|seven|eight|nine|ten))\s*(?:times|x|\*)\s*(?:10|ten)\s*(?:to the(?: power(?: of)?)?|\^)\s*(minus|negative|plus|\+|-)?\s*(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/
  );
  if (sciWords) {
    const mantissa = parseMantissaOrWords(sciWords[1]);
    const expMag = parseMantissaOrWords(sciWords[3]);
    const sign = sciWords[2] === 'minus' || sciWords[2] === 'negative' || sciWords[2] === '-' ? -1 : 1;
    if (mantissa != null && expMag != null) {
      const val = Number(`${mantissa}e${sign * expMag}`);
      return Number.isFinite(val) ? val : null;
    }
  }

  // "ten to the minus six"
  const powTen = text.match(
    /^(?:10|ten)\s*(?:to the(?: power(?: of)?)?|\^)\s*(minus|negative|plus|\+|-)?\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/
  );
  if (powTen) {
    const expMag = parseMantissaOrWords(powTen[2]);
    const sign = powTen[1] === 'minus' || powTen[1] === 'negative' || powTen[1] === '-' ? -1 : 1;
    if (expMag != null) {
      const val = Number(`1e${sign * expMag}`);
      return Number.isFinite(val) ? val : null;
    }
  }

  return parseMantissaOrWords(text);
}

export function resolvePreset(text) {
  const lower = String(text || '').toLowerCase();
  for (const p of PRESET_ALIASES) {
    if (p.keys.some((k) => lower.includes(k))) return p;
  }
  return null;
}

export function resolveIntegrator(text) {
  const lower = String(text || '').toLowerCase();
  for (const i of INTEGRATOR_ALIASES) {
    if (i.keys.some((k) => lower.includes(k))) return i;
  }
  return null;
}

export function resolveAnalysisTab(text) {
  const lower = String(text || '').toLowerCase();
  for (const t of ANALYSIS_TAB_ALIASES) {
    if (t.keys.some((k) => lower.includes(k))) return t.id;
  }
  return null;
}

export function resolveWorkspacePanel(text) {
  const lower = String(text || '').toLowerCase();
  for (const p of WORKSPACE_PANEL_ALIASES) {
    if (p.keys.some((k) => lower.includes(k))) return p.id;
  }
  return null;
}

export function resolveWorkspacePreset(text) {
  const lower = String(text || '').toLowerCase();
  for (const p of WORKSPACE_PRESET_ALIASES) {
    if (p.keys.some((k) => lower.includes(k))) return p.id;
  }
  return null;
}

export function resolveBodyIndex(text, fallbackSelected = null) {
  const lower = String(text || '').toLowerCase();
  if (/\b(?:body\s*(?:1|one|01)|first\s+(?:body|planet|star))\b/.test(lower)) return 0;
  if (/\b(?:body\s*(?:2|two|02)|second\s+(?:body|planet|star))\b/.test(lower)) return 1;
  if (/\b(?:body\s*(?:3|three|03)|third\s+(?:body|planet|star))\b/.test(lower)) return 2;
  if (/\b(?:selected\s+(?:body|planet|star)|current\s+(?:body|planet|star)|this\s+(?:body|planet|star))\b/.test(lower)) {
    return fallbackSelected;
  }
  return null;
}

export function resolveCameraMode(text) {
  const lower = String(text || '').toLowerCase();
  if (/\bauto\s*orbit\b|\bdefault\s*camera\b/.test(lower)) return 'auto';
  if (/\bfree\s*orbit\b|\bfree\s*camera\b/.test(lower)) return 'free';
  if (/\b(?:follow\s+)?com\b|\bcenter\s+of\s+mass\s+camera\b/.test(lower)) return 'com';
  if (/\btop\s*view\b/.test(lower)) return 'top';
  if (/\bfront\s*view\b/.test(lower)) return 'front';
  if (/\bside\s*view\b/.test(lower)) return 'side';
  const bodyIdx = resolveBodyIndex(lower);
  if (bodyIdx != null && (lower.includes('follow') || lower.includes('track') || lower.includes('focus') || lower.includes('camera'))) {
    return `body${bodyIdx}`;
  }
  return null;
}
