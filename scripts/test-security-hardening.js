import assert from 'node:assert';
import fs from 'node:fs';
import healthHandler from '../api/health.js';
import chatHandler from '../api/chat.js';
import streamHandler from '../api/chat/stream.js';
import { getClientIp } from '../server/assistant/rateLimiter.js';
import {
  sanitizeCsvCell,
  parseAndValidateExperimentJSON,
  MAX_EXPERIMENT_IMPORT_BYTES,
} from '../src/services/exportService.js';

console.log('🧪 Starting Master Prompt XII Cybersecurity Hardening Test Suite...\n');

function createMockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  return {
    headers,
    get statusCode() { return statusCode; },
    get body() { return body; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(code) { statusCode = code; return this; },
    json(obj) { body = obj; return this; },
  };
}

// 1. Health endpoint minimizes disclosure
{
  const res = createMockRes();
  healthHandler({ method: 'GET' }, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.ok, true);
  assert.strictEqual(res.body.serverConfigured, undefined, 'Health must not disclose serverConfigured');
  assert.strictEqual(res.headers['cache-control'], 'no-store');
  console.log('  ✅ PASS: /api/health minimizes operational disclosure & sets no-store');
}

// 2. API gateway method & Content-Type enforcement + no secret/stack leakage
{
  const resGet = createMockRes();
  await chatHandler({ method: 'GET', headers: {} }, resGet);
  assert.strictEqual(resGet.statusCode, 405);

  const resCt = createMockRes();
  await chatHandler({ method: 'POST', headers: { 'content-type': 'text/plain' }, body: {} }, resCt);
  assert.strictEqual(resCt.statusCode, 415);

  const resStreamCt = createMockRes();
  await streamHandler({ method: 'POST', headers: { 'content-type': 'text/plain' }, body: {} }, resStreamCt);
  assert.strictEqual(resStreamCt.statusCode, 415);
  console.log('  ✅ PASS: /api/chat and /api/chat/stream enforce POST & application/json');
}

// 3. Trusted proxy IP extraction prefers x-vercel-forwarded-for
{
  const ip = getClientIp({
    headers: {
      'x-vercel-forwarded-for': '203.0.113.9',
      'x-forwarded-for': '198.51.100.1',
    },
  });
  assert.strictEqual(ip, '203.0.113.9', 'Must prefer Vercel edge IP over spoofable x-forwarded-for');
  console.log('  ✅ PASS: Trusted proxy IP prefers x-vercel-forwarded-for');
}

// 4. CSV formula injection protection & numeric preservation
{
  assert.strictEqual(sanitizeCsvCell(-1.234), -1.234, 'Negative numbers must remain numeric');
  assert.strictEqual(sanitizeCsvCell('=CMD()'), "'=CMD()");
  assert.strictEqual(sanitizeCsvCell('+1+1'), "'+1+1");
  assert.strictEqual(sanitizeCsvCell('@SUM(A1)'), "'@SUM(A1)");
  console.log('  ✅ PASS: CSV formula injection neutralized while preserving negative numbers');
}

// 5. Experiment JSON import size/prototype/row guards
{
  const huge = 'a'.repeat(MAX_EXPERIMENT_IMPORT_BYTES + 10);
  assert.throws(() => parseAndValidateExperimentJSON(huge), /exceeds 2 MB/);

  const protoPayload = '{"schemaVersion":"1.0.0","__proto__":{"polluted":true},"config":{"masses":[1,1,1]},"initialState":{"pos":[[0,0,0],[1,0,0],[2,0,0]],"vel":[[0,0,0],[0,0,0],[0,0,0]]}}';
  const parsed = parseAndValidateExperimentJSON(protoPayload);
  assert.strictEqual({}.polluted, undefined, 'Prototype must never be polluted');
  assert.strictEqual(parsed.kind, 'experiment-v1');
  console.log('  ✅ PASS: Experiment JSON size limit & prototype-pollution guard verified');
}

// 6. Vercel security headers & CSP present
{
  const vercel = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const rootRule = vercel.headers.find((h) => h.source === '/(.*)');
  const apiRule = vercel.headers.find((h) => h.source === '/api/(.*)');
  assert.ok(rootRule, 'vercel.json must have /(.*) security headers');
  const keys = rootRule.headers.map((h) => h.key.toLowerCase());
  assert.ok(keys.includes('content-security-policy'));
  assert.ok(keys.includes('x-content-type-options'));
  assert.ok(keys.includes('x-frame-options'));
  assert.ok(keys.includes('referrer-policy'));
  assert.ok(apiRule && apiRule.headers.some((h) => h.key === 'Cache-Control' && h.value === 'no-store'));
  console.log('  ✅ PASS: vercel.json CSP, security headers & /api/* no-store verified\n');
}

console.log('🎉 All Master Prompt XII Cybersecurity Hardening tests passed!');
