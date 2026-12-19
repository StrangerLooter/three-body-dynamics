# Project JARVIS & Voice Architecture Audit (Master Prompt XIX — Phase 0)

**Date:** 2026-12-19  
**Commit:** `c6f8b6a5aa97d58fe04473193cdc027d89203d10` (`main`)

## 1. Current End-to-End Voice Lifecycle
1. **Capture (STT):** `src/services/speech/stt/webSpeechFallback.js` wraps browser `SpeechRecognition` / `webkitSpeechRecognition` (default `en-IN`, explicitly labelled as potentially cloud-backed). Local ONNX Whisper/Moonshine models are **researched/allowlisted only** — not yet implemented as a live STT engine.
2. **Turn Control:** `src/features/agent-control/voice/voiceSessionController.js` debounces finalized transcripts (`endpointSilenceMs = 350`), tracks `active`/`muted`/`continuous`/`sessionSpeaking` booleans, and calls `runtime.processInput(text, { source: 'voice', speak: true })`. `listenDuringSpeech` defaults to `false` to prevent speaker-echo loops.
3. **Planning & Governance:** `src/features/agent-control/core/runtime.js` runs deterministic `planUtterance()` (`intentPlanner.js` + `entityResolver.js`), checks `policyEngine.js` (`OBSERVE`/`GUIDED`/`ASSIST`/`FAST`), validates arguments via `schemaValidator.js` against the **70 allowlisted tools** in `toolRegistry.js`, and executes typed `appAdapter.js` actions with postcondition `verify()` and `undoManager.js` tracking.
4. **TTS Output:** `src/services/speech/speechManager.js` defaults to `kokoroTtsEngine.js` → `ttsWorker.js` (`onnx-community/Kokoro-82M-v1.0-ONNX`, `bm_george`, WebGPU `fp32` / WASM `q8` fallback) with automatic fallback to `browserTtsFallback.js` (`window.speechSynthesis`).

## 2. Confirmed Voice & Runtime Issues
1. **`runtime.js` (`speakIfEnabled`):** Emits `agent.response.completed` synchronously on dispatch rather than on real audio completion, and leaves agent state in `SPEAKING` until another event occurs.
2. **`voiceSessionController.js` (delayed callbacks after `stop()`):** Lacks a local `voiceEpoch` guard inside `onPartial`/`onFinal`/`onError`/`flushPendingFinal`, and relies on loose booleans rather than an explicit turn state machine.
3. **`voiceSessionController.js` (`bargeIn` double restart):** Calling `speechManager.stop()` triggers the `subscribe` callback (`scheduleRestart(300)`) right before `bargeIn()` calls `scheduleRestart(120)`.
4. **`ttsWorker.js` (single-flight & cancel eviction):** Missing single-flight `loadPromise` in `ensureLoaded()`, clears entire `cancelledIds` set at size > 200 (could drop recent cancels), and `navigator.gpu.requestAdapter()` has no timeout.
5. **Half-duplex default vs. full-duplex:** With `listenDuringSpeech: false`, hands-free voice barge-in during TTS is honestly disabled by default; **Take Control** button is the reliable interruption path on loudspeakers.

## 3. Skydive Principle Comparison (No Speed-Parity Claims)
| Principle | Current Status | Phase 1–4 Target |
|---|---|---|
| Typed app tools over screenshot loops | **Strong** (70 allowlisted tools) | Split heavy research modules lazily |
| Live progress & receipts | **Present** (`VoiceControlPanel.jsx`) | Add latency breakdown & plan preview |
| Safe speculative planning | Partial (`onPartial` updates UI only) | Read-only entity/state preview with no mutation |
| True interruption / Stop | Good, but `voiceEpoch` & TTS lifecycle need hardening | Instant epoch invalidation + real TTS completion events |
| Full-duplex voice barge-in | Half-duplex default (`listenDuringSpeech: false`) | Explicit opt-in with honest echo warning |
