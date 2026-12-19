/**
 * Master Prompt XV — Preset Provenance & Hardened Share URL Test Suite
 */
import assert from 'assert';
import { PRESETS } from '../src/physics/presets.js';
import { PRESET_PROVENANCE, getPresetProvenance } from '../src/constants/presetMetadata.js';
import {
  MAX_SHARE_URL_LENGTH,
  decodeSimulationFromHash,
  encodeSimulationToHash,
  encodeSimulationToUrl,
} from '../src/services/shareUrlService.js';

console.log('🧪 Starting Master Prompt XV External-Research Improvements Test Suite...\n');

// 1. Preset provenance completeness
const presetKeys = Object.keys(PRESETS);
for (const key of presetKeys) {
  const meta = getPresetProvenance(key);
  assert.ok(meta, `Missing PRESET_PROVENANCE entry for "${key}"`);
  assert.strictEqual(meta.key, key);
  assert.ok(typeof meta.discoverer === 'string' && meta.discoverer.length > 0);
  assert.ok(Number.isInteger(meta.year) && meta.year >= 1700 && meta.year <= 2030);
  assert.ok(typeof meta.source === 'string' && meta.source.length > 10);
  assert.ok(typeof meta.verificationStatus === 'string' && meta.verificationStatus.length > 0);
}
assert.strictEqual(Object.keys(PRESET_PROVENANCE).length, presetKeys.length);
console.log(`  ✅ PASS: All ${presetKeys.length} presets have verified provenance metadata`);

// 2. 3D Share URL round-trip on Figure-8 preset
const fig8 = PRESETS.figureEight();
const simSample = {
  masses: fig8.masses,
  initialState: fig8.state,
  G: fig8.G,
  softeningSq: fig8.softeningSq,
  integrator: 'yoshida4',
  dt: 0.004,
  adaptiveOn: false,
};
const url = encodeSimulationToUrl(simSample);
assert.ok(url.length <= MAX_SHARE_URL_LENGTH);
const hash = new URL(url).hash;
const decoded = decodeSimulationFromHash(hash);
assert.ok(decoded, 'Decoded share hash must not be null');
assert.strictEqual(decoded.integrator, 'yoshida4');
assert.strictEqual(decoded.adaptiveOn, false);
assert.ok(Math.abs(decoded.dt - 0.004) < 1e-6);
assert.ok(Math.abs(decoded.state.pos[0][0] - fig8.state.pos[0][0]) < 1e-5);
assert.ok(Math.abs(decoded.state.vel[2][1] - fig8.state.vel[2][1]) < 1e-5);
console.log('  ✅ PASS: 3D Share URL round-trip accuracy verified');

// 3. Security & clamping tests
assert.strictEqual(decodeSimulationFromHash('#sim=' + '1'.repeat(2100)), null, 'Must reject oversized hash');
assert.strictEqual(decodeSimulationFromHash('#sim=v1,evil,0.01,1,0,0;1,0,0,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,0,0'), null, 'Must reject unknown integrator');
assert.strictEqual(decodeSimulationFromHash('#sim=v1,rk4,NaN,1,0,0;1,0,0,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,0,0'), null, 'Must reject NaN');
assert.strictEqual(decodeSimulationFromHash('#sim=<script>alert(1)</script>'), null, 'Must reject XSS payload');

const clampedHash = encodeSimulationToHash({
  masses: [-5, 1e12, 1],
  initialState: {
    pos: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
    vel: [[0, 0, 0], [0, 1, 0], [-1, 0, 0]],
  },
  G: 1,
  softeningSq: -2,
  integrator: 'rk4',
  dt: 0.005,
});
const clamped = decodeSimulationFromHash(clampedHash);
assert.ok(clamped.masses[0] >= 1e-6, 'Negative mass clamped positive');
assert.ok(clamped.masses[1] <= 1e6, 'Extreme mass clamped');
assert.strictEqual(clamped.softeningSq, 0, 'Negative softening clamped to 0');
console.log('  ✅ PASS: Share URL security bounds, clamping & injection rejection verified');

console.log('\n🎉 All Master Prompt XV tests passed!\n');
