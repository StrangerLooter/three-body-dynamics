import assert from 'node:assert';
import { buildExportCSV, buildExportJSON } from '../src/services/exportService.js';
import { EXPORT_KEYS, makeEmptyHistory } from '../src/constants/exportKeys.js';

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
console.log('  ✅ PASS: CSV alignment, JSON parseability, and non-finite handling verified\n');

console.log('🎉 All Export Service tests completed successfully!');
