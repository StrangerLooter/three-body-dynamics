/**
 * Unit tests for clean-room Jarvis 2 Live voice & agent bridge (Phase 0 + Phase 1).
 * Covers replyFilter, pcmStreamPlayer decoder, voiceModeConfig, liveToolBridge,
 * and liveSessionClient with mocked WebSocket (zero network / API key required).
 */

import assert from 'node:assert/strict';
import { createReplyFilter, stripThoughtSummary, toSpokenPlainText } from '../src/features/agent-control/voice/replyFilter.js';
import { planUtterance } from '../src/features/agent-control/planner/intentPlanner.js';
import { decodeBase64Pcm16ToFloat32 } from '../src/services/speech/output/pcmStreamPlayer.js';
import {
  DEFAULT_VOICE_MODE,
  normalizeVoiceMode,
  isValidLiveVoice,
} from '../src/features/agent-control/voice/voiceModeConfig.js';
import {
  buildLiveFunctionDeclarations,
  createLiveToolBridge,
} from '../src/features/agent-control/voice/liveToolBridge.js';
import { createLiveSessionClient } from '../src/services/speech/live/liveSessionClient.js';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('\n=== Jarvis 2 Live Voice & Bridge Tests ===');

await test('voiceModeConfig defaults safely to classic', () => {
  assert.equal(DEFAULT_VOICE_MODE, 'classic');
  assert.equal(normalizeVoiceMode('live'), 'live');
  assert.equal(normalizeVoiceMode('invalid'), 'classic');
  assert.equal(normalizeVoiceMode(undefined), 'classic');
  assert.equal(isValidLiveVoice('Charon'), true);
  assert.equal(isValidLiveVoice('UnknownVoice'), false);
});

await test('replyFilter strips split tool echoes and control tags', () => {
  const f = createReplyFilter();
  let out = '';
  out += f.push('Sure! [cal');
  out += f.push('led play_simulation {}]\n');
  out += f.push('Tool use: set_preset {}\n');
  out += f.push('[calm] Running now.');
  out += f.flush();
  assert.ok(!out.includes('[called'), `unexpected echo in: ${out}`);
  assert.ok(!out.includes('Tool use:'), `unexpected Tool use in: ${out}`);
  assert.ok(!out.includes('[calm]'), `unexpected cue in: ${out}`);
  assert.ok(out.includes('Sure!'), `missing prefix in: ${out}`);
  assert.ok(out.includes('Running now.'), `missing tail in: ${out}`);

  const plain = toSpokenPlainText('Energy is **$E = T + V$** using `RK4`.');
  assert.equal(plain, 'Energy is E = T + V using RK4.');
});

await test('decodeBase64Pcm16ToFloat32 decodes signed 16-bit samples accurately', () => {
  const int16 = new Int16Array([0, 16384, -16384, 32767, -32768]);
  const b64 = Buffer.from(int16.buffer).toString('base64');
  const f32 = decodeBase64Pcm16ToFloat32(b64);
  assert.equal(f32.length, 5);
  assert.ok(Math.abs(f32[0] - 0) < 1e-6);
  assert.ok(Math.abs(f32[1] - 0.5) < 1e-4);
  assert.ok(Math.abs(f32[2] + 0.5) < 1e-4);
  assert.ok(f32[3] > 0.99 && f32[3] <= 1);
  assert.ok(f32[4] === -1);
});

await test('buildLiveFunctionDeclarations exports allowlisted tools with parameters', () => {
  const decls = buildLiveFunctionDeclarations();
  assert.ok(decls.length >= 60, `expected >=60 allowlisted tools, got ${decls.length}`);
  for (const d of decls) {
    assert.equal(typeof d.name, 'string');
    assert.ok(d.parameters && typeof d.parameters === 'object');
  }
  const hasReset = decls.some((d) => d.name === 'reset_simulation');
  assert.ok(hasReset, 'expected reset_simulation in declarations');
});

await test('liveToolBridge rejects unknown tools and holds high-risk actions for confirmation', async () => {
  const responses = [];
  const receipts = [];
  const fakeRuntime = {
    getStatus: () => ({ mode: 'assist' }),
    runSteps: async (steps) => {
      if (steps[0].tool === 'reset_simulation') {
        return { status: 'needs_confirmation', summary: 'Confirm reset_simulation' };
      }
      return { status: 'completed', summary: `${steps[0].tool} ok`, executed: steps };
    },
  };
  const bridge = createLiveToolBridge({
    runtime: fakeRuntime,
    adapter: {},
    onReceipt: (r) => receipts.push(r),
    respond: (r) => responses.push(...r),
  });

  await bridge.handleToolCalls([
    { id: 'c1', name: 'evil_shell_exec', args: { cmd: 'rm -rf /' } },
    { id: 'c2', name: 'reset_simulation', args: {} },
  ]);

  const byId = Object.fromEntries(responses.map((r) => [r.id, r]));
  assert.ok(byId.c1.response.error, 'unknown tool must error');
  assert.ok(
    /confirm/i.test(byId.c2.response.output || ''),
    `high-risk tool must wait for confirmation, got: ${JSON.stringify(byId.c2)}`
  );
  assert.equal(receipts.length, 1);
});

await test('liveToolBridge cancelCalls suppresses stale response', async () => {
  const responses = [];
  let resolveSlow;
  const fakeRuntime = {
    getStatus: () => ({ mode: 'assist' }),
    runSteps: () => new Promise((r) => { resolveSlow = r; }),
  };
  const bridge = createLiveToolBridge({
    runtime: fakeRuntime,
    adapter: {},
    respond: (r) => responses.push(...r),
  });
  const pending = bridge.handleToolCalls([{ id: 'slow1', name: 'play_simulation', args: {} }]);
  bridge.cancelCalls(['slow1']);
  resolveSlow({ status: 'completed', summary: 'late', executed: [{ tool: 'play_simulation' }] });
  await pending;
  assert.equal(responses.length, 0, 'cancelled tool must not send stale response');
});

await test('liveSessionClient handles setup, audio, interrupted, toolCall, and 501 fallback', async () => {
  const sent = [];
  const events = [];
  class FakeWS {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      setTimeout(() => this.onopen?.(), 0);
    }
    send(data) { sent.push(JSON.parse(data)); }
    close() { this.readyState = 3; }
  }

  let latestWs;
  class CapturingWS extends FakeWS {
    constructor(url) {
      super(url);
      latestWs = this;
    }
  }

  const client = createLiveSessionClient({
    emit: (e) => events.push(e),
    fetchToken: async () => ({ token: 'ephemeral_tok_123' }),
    WebSocketImpl: CapturingWS,
    systemInstruction: 'Test system prompt',
    tools: [{ name: 'play_simulation', description: 'Play', parameters: { type: 'object', properties: {} } }],
  });

  await client.start();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(latestWs.url.includes('access_token=ephemeral_tok_123'));
  assert.ok(sent[0]?.setup?.tools?.[0]?.functionDeclarations?.length === 1);

  latestWs.onmessage({
    data: JSON.stringify({
      serverContent: {
        modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'AAAA' } }] },
        interrupted: true,
      },
      toolCall: { functionCalls: [{ id: 't1', name: 'pause_simulation', args: {} }] },
    }),
  });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(events.some((e) => e.type === 'interrupted'));
  assert.ok(events.some((e) => e.type === 'toolCall' && e.calls[0].name === 'pause_simulation'));
  assert.ok(events.some((e) => e.type === 'audio' && e.sampleRate === 24000));
  client.stop();

  const errEvents = [];
  const unconfigured = createLiveSessionClient({
    emit: (e) => errEvents.push(e),
    fetchToken: async () => {
      const err = new Error('Not configured');
      err.code = 'LIVE_NOT_CONFIGURED';
      throw err;
    },
    WebSocketImpl: CapturingWS,
  });
  await unconfigured.start();
  assert.ok(errEvents.some((e) => e.type === 'error' && e.reason === 'unconfigured'));
});

await test('stripThoughtSummary removes leaked reasoning headings safely', () => {
  const leaked = '**Planning Response**\n\nI should load the figure-eight orbit first.\n\n\nLoading Figure-Eight now.';
  assert.equal(stripThoughtSummary(leaked), 'Loading Figure-Eight now.');
  const normal = '**Figure-Eight Orbit**\n\nThis periodic solution has zero angular momentum.';
  assert.equal(stripThoughtSummary(normal), normal);
});

await test('JARVIS local command latency benchmark (< 5 ms mean across EN/HI/Hinglish)', () => {
  const utterances = [
    'play simulation',
    'pause',
    'load figure eight orbit',
    'trails band karo',
    'upar se dekho',
    'analysis kholo',
    'switch to yoshida',
    'double speed',
    'reset simulation',
    'एनालिसिस खोलो',
  ];
  const t0 = performance.now();
  const rounds = 5;
  for (let r = 0; r < rounds; r++) {
    for (const u of utterances) {
      const plan = planUtterance(u);
      assert.ok(plan && typeof plan === 'object');
    }
  }
  const elapsedMs = performance.now() - t0;
  const meanMs = elapsedMs / (utterances.length * rounds);
  console.log(`    BENCHMARK: ${utterances.length * rounds} voice plans in ${elapsedMs.toFixed(2)} ms (mean ${meanMs.toFixed(3)} ms/cmd)`);
  assert.ok(meanMs < 5, `expected mean < 5 ms, got ${meanMs.toFixed(3)} ms`);
});

console.log(`\nALL ${passed} JARVIS 2 LIVE BRIDGE TESTS PASSED!\n`);
