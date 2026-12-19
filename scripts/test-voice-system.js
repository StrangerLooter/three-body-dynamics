/**
 * Master Prompt XVI — Voice System Unit Test Suite
 */
import assert from 'assert';
import fs from 'fs';
import {
  ALLOWED_VOICE_IDS,
  DEFAULT_VOICE_ID,
  MAX_SPEECH_RATE,
  MIN_SPEECH_RATE,
  VOICE_PRESETS,
  clampSpeechRate,
  isValidVoiceId,
  sanitizeTextForSpeech,
  chunkTextForSpeech,
  mapMicError,
} from '../src/services/speech/index.js';
import { createSpeechSessionController } from '../src/services/speech/audio/audioQueue.js';

console.log('🧪 Starting Master Prompt XVI Voice System Test Suite...\n');

// 1. Voice ID allowlist & rate clamping
assert.strictEqual(DEFAULT_VOICE_ID, 'bm_george');
assert.ok(isValidVoiceId('bm_george'));
assert.ok(isValidVoiceId('am_michael'));
assert.ok(!isValidVoiceId('fake_celebrity_clone'));
assert.strictEqual(clampSpeechRate(0.2), MIN_SPEECH_RATE);
assert.strictEqual(clampSpeechRate(2.5), MAX_SPEECH_RATE);
assert.strictEqual(clampSpeechRate(1.05), 1.05);
assert.strictEqual(VOICE_PRESETS.length, ALLOWED_VOICE_IDS.size);
console.log('  ✅ PASS: Voice preset allowlist & speaking rate clamping verified');

// 2. Markdown, LaTeX, code, table & emoji sanitization
const raw = [
  '<think>internal reasoning</think>',
  '### Figure-8 Orbit',
  'Total energy $E = \\frac{1}{2} m v^2$ is conserved [1]. ◈',
  '```js',
  'const x = 42;',
  '```',
  '| Body | Mass |',
  '| --- | --- |',
  '| 1 | 1.0 |',
  '$$\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} + \\int_0^1 x^2 dx + \\partial_t \\mathbf{r} + \\frac{1}{2}m$$',
].join('\n');

const spoken = sanitizeTextForSpeech(raw);
assert.ok(!spoken.includes('internal reasoning'), 'Must strip <think> blocks');
assert.ok(!spoken.includes('const x = 42'), 'Must skip fenced code by default');
assert.ok(spoken.includes('Code snippet omitted'), 'Must announce omitted code');
assert.ok(spoken.includes('Data table displayed on screen'), 'Must summarize markdown tables');
assert.ok(spoken.includes('Equation follows'), 'Must replace complex display LaTeX');
assert.ok(!spoken.includes('[1]'), 'Must strip citation brackets');
assert.ok(!spoken.includes('◈'), 'Must strip decorative UI icons');
assert.ok(spoken.includes('1 over 2'), 'Must convert simple inline fraction');
console.log('  ✅ PASS: Markdown/LaTeX/code/table/emoji speech sanitizer verified');

// 3. Read-code opt-in works
const withCode = sanitizeTextForSpeech('```js\nconst a = 1;\n```', { readCode: true });
assert.ok(withCode.includes('const a = 1'));
console.log('  ✅ PASS: Explicit readCode option verified');

// 4. Sentence chunking never splits words mid-token
const longText = 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.';
const chunks = chunkTextForSpeech(longText, { maxChunkChars: 35 });
assert.ok(chunks.length >= 3);
assert.strictEqual(chunks.join(' '), longText);
console.log(`  ✅ PASS: Sentence chunking split into ${chunks.length} intact chunks`);

// 5. Stale session cancellation protection
const ctrl = createSpeechSessionController();
const s1 = ctrl.nextSession();
assert.ok(ctrl.isCurrent(s1));
const s2 = ctrl.nextSession();
assert.ok(!ctrl.isCurrent(s1), 'Old session must be invalidated when new playback starts');
assert.ok(ctrl.isCurrent(s2));
ctrl.invalidate();
assert.ok(!ctrl.isCurrent(s2));
console.log('  ✅ PASS: Speech session controller prevents overlapping/stale playback');

// 6. Mic error mapping & Vercel Permissions-Policy
assert.ok(mapMicError('not-allowed').toLowerCase().includes('permission'));
assert.ok(mapMicError('audio-capture').toLowerCase().includes('microphone'));
assert.strictEqual(mapMicError('aborted'), '');

const vercel = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const rootHeaders = vercel.headers.find((h) => h.source === '/(.*)').headers;
const perm = rootHeaders.find((h) => h.key === 'Permissions-Policy').value;
assert.ok(perm.includes('microphone=(self)'), 'Permissions-Policy must allow microphone=(self)');
assert.ok(perm.includes('camera=()'), 'camera must stay disabled');
assert.ok(perm.includes('geolocation=()'), 'geolocation must stay disabled');
console.log('  ✅ PASS: Microphone error mapping & narrow Permissions-Policy verified');

console.log('\n🎉 All Master Prompt XVI Voice System tests passed!\n');
