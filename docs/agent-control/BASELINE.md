# Project JARVIS — Baseline Reconnaissance Report (Phase 0)

**Date:** 2026-12-19  
**Repository:** `three-body-dynamics`  
**Branch:** `main`  
**HEAD Commit:** `dacd09968830f16286fa8b0e75b4b70b5c0338c4`  
**Runtime:** Node `v24.19.0` / npm `11.17.0` (Windows PowerShell)

## 1. Working Tree State at Baseline

Uncommitted local changes already present prior to Project JARVIS work (preserved untouched):
- `package.json`, `package-lock.json` (`kokoro-js ^1.2.1` installed)
- `vite.config.js` (`worker: { format: 'es' }`)
- `vercel.json` (CSP updated with `'wasm-unsafe-eval'` and Hugging Face / jsDelivr origins for Kokoro WASM; **note**: `AGENTS.md` states `script-src 'self'` — flagged as a pre-existing policy discrepancy requiring owner review)
- `src/services/speech/tts/ttsWorker.js` (untracked)
- `src/services/speech/tts/kokoroTtsEngine.js` (untracked)
- `src/services/speech/speechManager.js` (Kokoro-82M default with browser TTS fallback)
- `src/features/assistant/hooks/useSpeechOutput.js`
- `src/features/assistant/components/VoiceSettings.jsx`
- `src/components/chat/ChatPanel.jsx`
- `.github/` (untracked, excluded from pushes due to OAuth scope)

## 2. Baseline Build & Test Results

Ran `npm test`: **17/17 test suites PASSED** (`test:physics`, `test:spacegrid`, `test:benchmarks`, `test:clock`, `test:roadmap`, `test:math`, `test:research`, `test:validation`, `test:quality`, `test:workspace`, `test:ai`, `test:assistant`, `test:security`, `test:export`, `test:seo`, `test:external`, `test:voice`).

## 3. Existing Control & Assistant Architecture

- `src/features/assistant/commands/commandParser.js`
  - `TOOL_ALLOWLIST` (14 tools): `get_simulation_snapshot`, `get_selected_body_data`, `list_available_presets`, `get_integrator_information`, `play_simulation`, `pause_simulation`, `step_simulation`, `set_simulation_speed`, `set_integrator`, `toggle_trails`, `set_camera_mode`, `load_simulation_preset`, `reset_simulation`, `set_body_mass`.
  - `HIGH_IMPACT_TOOLS`: `load_simulation_preset`, `reset_simulation`, `set_body_mass`.
  - `validateToolProposal()` checked allowlist membership and object arguments only (no JSON schema validation, range checks, revision checks, idempotency, or post-action verification).
  - **Bugs found during reconnaissance**:
    1. Preset alias IDs `hierarchicalTriple`, `equalMassChaos`, and `restrictedThreeBody` do **not** match `PRESETS` in `src/physics/presets.js` (actual keys: `hierarchical`, `chaos`, `restricted`).
    2. `solarSystemJPL` and `sunEarthJupiter` were missing distance presets in `App.jsx` `presetDistances` fallback map (falls back to `6.5`).
    3. `parseNaturalLanguageCommand()` called `actions.reset()` directly without confirmation gating.
    4. No compound command planning, no undo/redo, no post-action verification, no workspace/analysis/camera/panel control actions.
- `src/App.jsx`
  - Exposes `commandActionsRef` with 14 callbacks (`play`, `pause`, `reset`, `step`, `setSpeed`, `loadPreset`, `setIntegrator`, `setTrails`, `enableChaos`, `disableChaos`, `setVectors`, `setLagrange`, `setMass`, `setAudio`).
  - Contains additional domain callbacks not exposed to Copilot: `setCamMode`, `resetCamera`, `toggleFlag` (`showCOM`, `showGrid`, `showAxes`, `showLabels`, `showSpacetime`, `showAtmosphere`, `ftleTrailsOn`, `adaptiveOn`, `workerOn`), `setAdaptiveField`, `setChaosField`, `flipSimulationVelocities`, `setFieldMode`, `applyEditVals`, `clearTrails`, `handleExportCSV`, `handleExportJSON`, `handleCopyShareUrl`, analysis drawer open/tab (`ANALYSIS_TABS`), left/right panels, and `WorkspaceShell`.
- `src/features/workspace/state/workspaceReducer.js`
  - Pure reducer supporting `SET_SCREEN`, `OPEN_PANEL`, `CLOSE_WINDOW`, `MINIMIZE_WINDOW`, `RESTORE_WINDOW`, `TOGGLE_MAXIMIZE_WINDOW`, `FOCUS_WINDOW`, `MOVE_WINDOW`, `RESIZE_WINDOW`, `TOGGLE_PIN_WINDOW`, `TILE_WINDOWS`, `CASCADE_WINDOWS`, `APPLY_PRESET`, `RESET_LAYOUT`.
  - Note: custom arbitrary X/Y graph creation is **not** a feature of the current app; graphs are predefined monitors in `PANEL_CATALOG` (11 panels) and `ANALYSIS_TABS` (10 tabs).

## 4. Existing Voice Architecture (Prompt XVI + Kokoro Working Tree)

- TTS: `speechManager.js` -> lazy `kokoroTtsEngine.js` (Web Worker running `kokoro-js`, default voice `bm_george`, downloads ~86 MB on first speak) with graceful fallback to `browserTtsFallback.js` (`speechSynthesis`).
- STT: `webSpeechFallback.js` (browser `SpeechRecognition` / `webkitSpeechRecognition`, default `en-IN`; clearly disclosed as potentially cloud-backed).
- Sanitizer: `textSanitizer.js` (strips `<think>`, code fences, tables, complex LaTeX, citations, emojis; sentence-safe chunking).
- Session guard: `audioQueue.js` (`createSpeechSessionController`).
- No continuous voice control loop, no VAD/endpointing turn state machine, no barge-in controller tied to agent planning, no shared action receipts UI.

## 5. Latency & Performance Baseline

Measured in Node `v24.19.0` (Windows) with mock action callbacks across 9,000 invocations (9 representative commands × 1,000 iterations):
- `parseNaturalLanguageCommand` average: **`0.00292 ms / call`** (`26.24 ms` total for 9,000 calls).
- Note: Browser end-to-end latency (STT endpointing, React commit, Three.js frame) and live simulation FPS were **not** benchmarked at baseline and are tracked in `PERFORMANCE_REPORT` / post-build verification notes.

## 6. Security Baseline

- `vercel.json` enforces `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(self), geolocation=()`.
- `api/chat.js` and `api/chat/stream.js` enforce `POST`, `application/json`, server-side allowlist validation (`server/assistant/requestValidator.js`), rate limiting (`server/assistant/rateLimiter.js`), and `Cache-Control: no-store`.
- `GROQ_API_KEY` stays server-side only (BYOK keys remain session-only).
- Limitation at baseline: `commandParser.js` had no confirmation binding, no idempotency tokens, no stale-revision detection, and no structured prompt-injection boundary for agent tool dispatch.

## 7. Control Scope Boundary

- **Scope A (Implemented):** In-app deterministic control engine over Three-Body Dynamics React state and physics adapters.
- **Scope B (Secondary/Progressive):** `data-agent-id` semantic UI map + non-intercepting highlight overlay + feature-detected `WebMCP` adapter.
- **Scope C (Explicitly Out of Scope):** Whole-desktop/OS control. A browser tab cannot safely control other desktop applications; this requires a separate companion app with authenticated loopback pairing (documented as future scope only).
