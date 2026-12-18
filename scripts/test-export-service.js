import assert from 'node:assert';
import {
  buildExportCSV,
  buildExportJSON,
  buildExperimentJSON,
  parseAndValidateExperimentJSON,
  EXPERIMENT_SCHEMA_VERSION,
} from '../src/services/exportService.js';
import { EXPORT_KEYS, makeEmptyHistory } from '../src/constants/exportKeys.js';
import { PRESETS } from '../src/physics/index.js';

console.log('🧪 Starting Export Service Test Suite...\n');

// 1. Empty history export
const emptyH = makeEmptyHistory();
const emptyCsv = buildExportCSV(emptyH);
const emptyLines = emptyCsv.split('\n');
assert.strictEqual(emptyLines.length, 1, 'Empty CSV should have only header line');
assert.strictEqual(emptyLines[0], EXPORT_KEYS.join(','), 'CSV header must match EXPORT_KEYS');

const emptyJson = JSON.parse(buildExportJSON(emptyH));
assert.deepStrictEqual(emptyJson, [], 'Empty JSON export should parse to []');
console.log('  ✅ PASS: Empty history exports cleanly without throwing');

// 2. Aligned rows + non-finite value handling
const sampleH = makeEmptyHistory();
EXPORT_KEYS.forEach((k) => {
  sampleH[k].push(1.25);
  sampleH[k].push(k === 'Etot' ? NaN : 2.5);
});

const csv = buildExportCSV(sampleH);
const lines = csv.split('\n');
assert.strictEqual(lines.length, 3, 'CSV should have header + 2 data rows');
assert.strictEqual(lines[1].split(',').length, EXPORT_KEYS.length, 'Row 1 column count must match header');
assert.strictEqual(lines[2].split(',').length, EXPORT_KEYS.length, 'Row 2 column count must match header');

const parsedJson = JSON.parse(buildExportJSON(sampleH));
assert.strictEqual(parsedJson.length, 2, 'JSON should contain 2 sample objects');
assert.strictEqual(parsedJson[1].Etot, null, 'Non-finite NaN should serialize as null in JSON');
console.log('  ✅ PASS: CSV alignment, JSON parseability, and non-finite handling verified');

// 3. Versioned Experiment Envelope Round-Trip & Legacy Compatibility
const f8 = PRESETS.figureEight();
const mockSim = {
  presetKey: 'figureEight',
  masses: [...f8.masses],
  radii: [...f8.radii],
  G: 1,
  softeningSq: 0,
  integrator: 'rk4',
  dt: 0.006,
  adaptiveOn: true,
  dtMin: 0.0005,
  dtMax: 0.02,
  tolerance: 1e-6,
  speed: 1,
  initialState: f8.state,
  state: f8.state,
  initialEnergy: -1.287,
  simTime: 2.5,
  adaptiveRejections: 1,
  chaosOn: false,
  epsilon: 1e-6,
};

const envJson = buildExperimentJSON(mockSim, sampleH);
const validated = parseAndValidateExperimentJSON(envJson);
assert.strictEqual(validated.kind, 'experiment-v1');
assert.strictEqual(validated.experiment.schemaVersion, EXPERIMENT_SCHEMA_VERSION);
assert.strictEqual(validated.experiment.config.presetKey, 'figureEight');
assert.strictEqual(validated.experiment.history.length, 2);

// Legacy history-only compatibility
const legacy = parseAndValidateExperimentJSON(buildExportJSON(sampleH));
assert.strictEqual(legacy.kind, 'legacy-history');
assert.strictEqual(legacy.history.length, 2);

// Reject invalid schema
assert.throws(
  () => parseAndValidateExperimentJSON(JSON.stringify({ schemaVersion: '1.0.0' })),
  /Missing required experiment fields/
);
console.log('  ✅ PASS: Versioned experiment envelope round-trip, validation, and legacy compatibility verified\n');

console.log('🎉 All Export Service tests completed successfully!');
