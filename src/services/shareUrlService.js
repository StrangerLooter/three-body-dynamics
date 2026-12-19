/**
 * Hardened Shareable Experiment URL Codec (v1).
 * Encodes/decodes 3-body simulation state into a bounded URL hash (#sim=v1:...)
 * with strict input validation, clamping, and zero secret exposure.
 */

export const MAX_SHARE_URL_LENGTH = 2048;
export const ALLOWED_SHARE_INTEGRATORS = new Set(['euler', 'verlet', 'rk4', 'yoshida4']);

function clampFinite(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function fmt(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return Number(num.toPrecision(7)).toString();
}

export function encodeSimulationToHash(sim) {
  if (!sim || !Array.isArray(sim.masses) || sim.masses.length !== 3) {
    throw new Error('Invalid simulation masses for URL encoding');
  }
  const st = sim.initialState || sim.state;
  if (!st || !Array.isArray(st.pos) || st.pos.length !== 3 || !Array.isArray(st.vel) || st.vel.length !== 3) {
    throw new Error('Invalid simulation state for URL encoding');
  }

  const integrator = ALLOWED_SHARE_INTEGRATORS.has(sim.integrator) ? sim.integrator : 'rk4';
  const header = [
    'v1',
    integrator,
    fmt(clampFinite(sim.dt, 1e-6, 0.1, 0.006)),
    fmt(clampFinite(sim.G, 1e-6, 1e4, 1)),
    fmt(clampFinite(sim.softeningSq, 0, 10, 1e-4)),
    sim.adaptiveOn ? '1' : '0',
  ];

  const bodyVals = [];
  for (let i = 0; i < 3; i++) {
    const p = st.pos[i];
    const v = st.vel[i];
    if (!Array.isArray(p) || p.length !== 3 || !Array.isArray(v) || v.length !== 3) {
      throw new Error(`Invalid vector at body ${i}`);
    }
    bodyVals.push(
      fmt(clampFinite(sim.masses[i], 1e-6, 1e6, 1)),
      fmt(clampFinite(p[0], -1e4, 1e4, 0)),
      fmt(clampFinite(p[1], -1e4, 1e4, 0)),
      fmt(clampFinite(p[2], -1e4, 1e4, 0)),
      fmt(clampFinite(v[0], -1e4, 1e4, 0)),
      fmt(clampFinite(v[1], -1e4, 1e4, 0)),
      fmt(clampFinite(v[2], -1e4, 1e4, 0))
    );
  }

  const hash = `#sim=${header.join(',')};${bodyVals.join(',')}`;
  if (hash.length > MAX_SHARE_URL_LENGTH) {
    throw new Error('Encoded simulation hash exceeds maximum allowed length');
  }
  return hash;
}

export function encodeSimulationToUrl(sim, baseUrl = 'https://three-body-dynamics.vercel.app/app') {
  const hash = encodeSimulationToHash(sim);
  const url = new URL(baseUrl);
  url.hash = hash;
  const full = url.toString();
  if (full.length > MAX_SHARE_URL_LENGTH) {
    throw new Error('Share URL exceeds maximum allowed length');
  }
  return full;
}

export function decodeSimulationFromHash(rawHash) {
  if (typeof rawHash !== 'string' || rawHash.length === 0 || rawHash.length > MAX_SHARE_URL_LENGTH) {
    return null;
  }
  const normalized = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  if (!normalized.startsWith('sim=')) return null;

  const payload = normalized.slice(4);
  const sections = payload.split(';');
  if (sections.length !== 2) return null;

  const header = sections[0].split(',');
  const numsRaw = sections[1].split(',');
  if (header.length !== 6 || header[0] !== 'v1' || numsRaw.length !== 21) {
    return null;
  }

  const integrator = header[1];
  if (!ALLOWED_SHARE_INTEGRATORS.has(integrator)) return null;

  const dt = Number(header[2]);
  const G = Number(header[3]);
  const softeningSq = Number(header[4]);
  const adaptiveFlag = header[5];
  if (
    !Number.isFinite(dt) ||
    !Number.isFinite(G) ||
    !Number.isFinite(softeningSq) ||
    (adaptiveFlag !== '0' && adaptiveFlag !== '1')
  ) {
    return null;
  }

  const nums = numsRaw.map((x) => Number(x));
  if (nums.some((n) => !Number.isFinite(n))) {
    return null;
  }

  const masses = [];
  const pos = [];
  const vel = [];
  for (let i = 0; i < 3; i++) {
    const k = i * 7;
    masses.push(clampFinite(nums[k], 1e-6, 1e6, 1));
    pos.push([
      clampFinite(nums[k + 1], -1e4, 1e4, 0),
      clampFinite(nums[k + 2], -1e4, 1e4, 0),
      clampFinite(nums[k + 3], -1e4, 1e4, 0),
    ]);
    vel.push([
      clampFinite(nums[k + 4], -1e4, 1e4, 0),
      clampFinite(nums[k + 5], -1e4, 1e4, 0),
      clampFinite(nums[k + 6], -1e4, 1e4, 0),
    ]);
  }

  return {
    version: 'v1',
    integrator,
    dt: clampFinite(dt, 1e-6, 0.1, 0.006),
    G: clampFinite(G, 1e-6, 1e4, 1),
    softeningSq: clampFinite(softeningSq, 0, 10, 1e-4),
    adaptiveOn: adaptiveFlag === '1',
    masses,
    state: { pos, vel },
  };
}
