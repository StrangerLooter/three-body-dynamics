/**
 * Master Prompt XIX — Phase 1/2/5 Lifecycle, Epoch, Latency & Confirmation Regression Tests.
 */
import assert from 'node:assert';
import { createAgentRuntime } from '../src/features/agent-control/core/runtime.js';
import { createVoiceSessionController } from '../src/features/agent-control/voice/voiceSessionController.js';
import { EXECUTION_MODES } from '../src/features/agent-control/core/policyEngine.js';
import { listTools } from '../src/features/agent-control/tools/toolRegistry.js';
import { speechManager } from '../src/services/speech/index.js';

console.log('🧪 Starting Master Prompt XIX Lifecycle & Race Test Suite...\n');

function makeMockAdapter() {
  let rev = 1;
  let running = false;
  let speed = 1;
  return {
    getSnapshot: () => ({
      revision: rev,
      simulation: {
        running,
        speed,
        integrator: 'rk4',
        presetKey: 'figureEight',
        dt: 0.005,
        G: 1,
        softeningSq: 0,
        unitSystem: 'normalized',
        selected: 0,
        simTime: 0,
      },
      layout: { panelLeft: true, panelRight: true, analysisOpen: false, workspaceOpen: false },
    }),
    getBodyState: () => ({ mass: 1, pos: [0, 0, 0], vel: [0, 0, 0], speed: 0 }),
    play: () => { running = true; rev += 1; },
    pause: () => { running = false; rev += 1; },
    reset: () => { running = false; rev += 1; },
    setSpeed: (s) => { speed = s; rev += 1; },
  };
}

// 1. D-1: speakIfEnabled does NOT emit agent.response.completed synchronously; notifySpeechFinished transitions SPEAKING -> IDLE
{
  const adapter = makeMockAdapter();
  const events = [];
  let spoken = '';
  const runtime = createAgentRuntime({
    adapter,
    onSpeak: (t) => { spoken = t; },
    onStopSpeech: () => {},
  });
  runtime.eventBus.subscribe((e) => events.push(e));

  const res = await runtime.processInput('pause', { source: 'voice', speak: true });
  assert.strictEqual(res.status, 'success');
  assert.ok(spoken.length > 0, 'Expected speech dispatch');
  assert.strictEqual(runtime.getStatus().state, 'SPEAKING', 'State must remain SPEAKING until audio finishes');
  assert.strictEqual(
    events.filter((e) => e.type === 'agent.response.completed').length,
    0,
    'agent.response.completed must NOT fire synchronously on dispatch'
  );

  runtime.notifySpeechFinished('completed');
  assert.strictEqual(runtime.getStatus().state, 'IDLE', 'State must transition back to IDLE after speech completes');
  assert.strictEqual(
    events.filter((e) => e.type === 'agent.response.completed').length,
    1,
    'agent.response.completed must fire once on notifySpeechFinished'
  );
  runtime.dispose();
  console.log('  ✅ PASS: D-1 real TTS playback lifecycle (SPEAKING -> IDLE) verified');
}

// 2. D-4: executeDirectTool creates a real pendingConfirmation record for high-risk tools
{
  const adapter = makeMockAdapter();
  const runtime = createAgentRuntime({ adapter, initialMode: EXECUTION_MODES.ASSIST });
  const res = await runtime.executeDirectTool('reset_simulation', {});
  assert.strictEqual(res.status, 'needs_confirmation');
  assert.ok(res.confirmationId, 'Must return a confirmationId');
  assert.ok(runtime.getStatus().pendingConfirmation, 'pendingConfirmation must be registered');
  assert.strictEqual(runtime.getStatus().pendingConfirmation.confirmationId, res.confirmationId);

  const confirmRes = await runtime.confirmPending(res.confirmationId);
  assert.strictEqual(confirmRes.status, 'success');
  assert.strictEqual(runtime.getStatus().pendingConfirmation, null);
  runtime.dispose();
  console.log('  ✅ PASS: D-4 executeDirectTool confirmation record binding verified');
}

// 3. Phase 2: Latency percentile stats accumulate cleanly
{
  const adapter = makeMockAdapter();
  const runtime = createAgentRuntime({ adapter });
  for (let i = 0; i < 5; i++) {
    await runtime.processInput('pause', { source: 'text', speak: false });
  }
  const stats = runtime.getStatus().latencyStats;
  assert.strictEqual(stats.count, 5);
  assert.ok(Number.isFinite(stats.p50Ms) && stats.p50Ms >= 0);
  assert.ok(Number.isFinite(stats.p90Ms) && stats.p90Ms >= stats.p50Ms);
  assert.ok(Number.isFinite(stats.p95Ms) && stats.p95Ms >= stats.p90Ms);
  runtime.dispose();
  console.log(`  ✅ PASS: Latency percentile stats verified (count=${stats.count}, p50=${stats.p50Ms}ms, p95=${stats.p95Ms}ms)`);
}

// 4. D-2: voiceSessionController rejects delayed onFinal/onPartial after stop()
{
  const adapter = makeMockAdapter();
  const runtime = createAgentRuntime({ adapter });
  let capturedCallbacks = null;
  let dispatchedCount = 0;
  const origStart = speechManager.startVoiceInput.bind(speechManager);
  const origCancel = speechManager.cancelVoiceInput.bind(speechManager);
  const origStop = speechManager.stop.bind(speechManager);

  speechManager.startVoiceInput = (cbs) => {
    capturedCallbacks = cbs;
    cbs.onStateChange?.('listening');
    return true;
  };
  speechManager.cancelVoiceInput = () => {};
  speechManager.stop = () => {};

  const origWindow = globalThis.window;
  globalThis.window = { SpeechRecognition: class MockSR {} };
  try {
    const voice = createVoiceSessionController({
      runtime,
      endpointSilenceMs: 20,
      onTranscriptMessage: () => { dispatchedCount += 1; },
    });
    voice.start({ continuousMode: true });
    assert.ok(capturedCallbacks, 'Voice session should have registered STT callbacks');
    voice.stop();

    // Simulate delayed stale callbacks from browser SpeechRecognition after stop()
    capturedCallbacks.onPartial('stale partial');
    capturedCallbacks.onFinal('pause');
    await new Promise((r) => setTimeout(r, 60));

    assert.strictEqual(dispatchedCount, 0, 'Stale onFinal after stop() must NOT dispatch');
    assert.strictEqual(voice.getState().partialText, '', 'Stale onPartial after stop() must be ignored');
    voice.dispose();
  } finally {
    globalThis.window = origWindow;
    speechManager.startVoiceInput = origStart;
    speechManager.cancelVoiceInput = origCancel;
    speechManager.stop = origStop;
    runtime.dispose();
  }
  console.log('  ✅ PASS: D-2 voiceEpoch rejects delayed STT callbacks after stop()');
}

// 5. D-5: Authoritative 70-tool allowlist preserved after lazy research imports
{
  assert.strictEqual(listTools().length, 70, 'Tool registry must retain all 70 allowlisted tools');
  console.log('  ✅ PASS: D-5 70-tool allowlist preserved with lazy research executors');
}

console.log('\n🎉 All Master Prompt XIX Lifecycle & Race tests passed!\n');
