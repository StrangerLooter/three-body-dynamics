# Repository Optimization & Reliability Audit (Master Prompt XIX — Phase 0)

**Audit Date:** 2026-12-19  
**Branch:** `main` (`origin/main`)  
**HEAD Commit:** `c6f8b6a5aa97d58fe04473193cdc027d89203d10` (`feat(hybrid): add Phase 4 adaptive assist, Phase 5 quantum lab, Phase 6-7 tests & docs`)  
**Worktree State:** Clean except untracked `.github/` (excluded from git pushes because OAuth token lacks `workflow` scope).  
**Environment:** Node `v24.19.0`, npm `11.17.0`, Python `3.13.15`, Windows PowerShell.

---

## 1. Baseline Verification Results (Actually Executed)

| Check | Command | Exit | Observed Result |
|---|---|---:|---|
| Node test pipeline | `npm test` | `0` | **21/21 suites PASSED** (`test-agent-control.js`: 70 tools, 6 workflows, fast-path `0.3244 ms/command`, 600 calls in `194.7 ms`) |
| Dataset determinism | `node scripts/generate-sample-dataset.mjs --check` | `0` | SHA-256 matched: `23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b` |
| Python scientific suite | `Push-Location scientific; python -m pytest -q` | `0` | **15 passed** |
| Production build | `npm run build` | `0` | `vite build` in `25.98s`, 165 modules transformed, 10 prerendered SEO HTML shells emitted (`dist/index.html` + 10 sub-routes) |
| Playwright JARVIS E2E | `node scripts/test-jarvis-e2e.mjs` | — | Not re-run in this Phase 0 pass (previously 12/12 passed in Phase 7 at `c6f8b6a`) |

---

## 2. Production Bundle Baseline (`dist/`)

| Asset | Size | Gzip | Scope |
|---|---:|---:|---|
| `dist/index.html` | `4.82 kB` | `1.61 kB` | Landing shell (isolated) |
| `dist/assets/index-DaL89KRb.js` | `57.69 kB` | `17.80 kB` | Entry router + `/` & `/learn` |
| `dist/assets/index-CU_7IKBx.css` | `59.75 kB` | `10.93 kB` | Global CSS |
| `dist/assets/react-nf7bT_Uh.js` | `140.87 kB` | `45.26 kB` | React vendor |
| `dist/assets/three-Cb92vWty.js` | `511.35 kB` | `130.28 kB` | Lazy Three.js |
| `dist/assets/App-BoPmWQZL.js` | `268.58 kB` | `86.33 kB` | Lazy `/app` simulator |
| `dist/assets/ChatPanel-CKA7nkGT.js` | `465.42 kB` | `137.26 kB` | Lazy Copilot + KaTeX + JARVIS + research tools |
| `dist/assets/WorkspaceShell-eGtR5_XD.js` | `28.23 kB` | `7.46 kB` | Lazy TBD-OS workspace |
| `dist/assets/AnalysisDrawer-CEKKXVVw.js` | `14.43 kB` | `4.95 kB` | Lazy analysis drawer |
| `dist/assets/MultiLineChart-BwXYj1AT.js` | `12.10 kB` | `4.95 kB` | Lazy chart helper |
| `dist/assets/physicsWorker-DYf04pEe.js` | `11.24 kB` | — | Dedicated ES Web Worker |
| `dist/assets/ttsWorker-02vD3zEq.js` | `2,218.48 kB` | — | Lazy Kokoro-82M worker |
| `dist/assets/ort-wasm-simd-threaded.jsep-B0T3yYHD.wasm` | `21,596.02 kB` | — | Lazy ONNX Runtime WASM binary |

---

## 3. Confirmed Defects & Risks

| Priority | ID | Location | Evidence / Defect | Proposed Fix | Risk / Rollback |
|---|---|---|---|---|---|
| **P1** | `D-1` | `src/features/agent-control/core/runtime.js` (`speakIfEnabled`, lines 133–144) | Sets `AGENT_STATES.SPEAKING`, invokes `onSpeak(text)` synchronously, and immediately emits `agent.response.completed` before audio playback ends; `executeValidatedSteps` leaves state stuck in `SPEAKING`. | Track actual playback completion/error via `speechManager` subscription and emit `agent.response.completed` + transition back to `IDLE` when playback finishes or is cancelled. | Low; isolate behind existing `onSpeak` lifecycle. |
| **P1** | `D-2` | `src/features/agent-control/voice/voiceSessionController.js` | No local `sessionEpoch` guard against delayed `SpeechRecognition` `onFinal`/`onPartial` callbacks arriving after `stop()`; `bargeIn()` triggers both `speechManager.stop()`'s subscriber (`scheduleRestart(300)`) and its own `scheduleRestart(120)`. | Add explicit voice turn state + local `voiceEpoch` checked in every async/timer/callback handler, and suppress duplicate restart scheduling inside `bargeIn()`. | Low; deterministic mocked-STT unit tests verify. |
| **P1** | `D-3` | `src/services/speech/tts/ttsWorker.js` | `ensureLoaded()` has no single-flight load promise (concurrent `warmup` + `synthesize` can trigger duplicate `KokoroTTS.from_pretrained` downloads); `cancelledIds.clear()` at `size > 200` wipes recent cancelled IDs instead of evicting oldest; `navigator.gpu.requestAdapter()` has no timeout. | Cache single-flight `loadPromise`, evict oldest entry FIFO from `cancelledIds`, and add adapter-detection timeout with WASM fallback. | Low; rollback is single-file revert. |
| **P2** | `D-4` | `src/features/agent-control/core/runtime.js` (`executeDirectTool`) | Returns `{ status: 'needs_confirmation' }` without creating a `pendingConfirmation` record (callers must use `runSteps()` + `confirmPending()`). | Either route confirmation through `evaluateAndExecuteSteps` or document/enforce `runSteps()` as the sole mutating entrypoint. | Low; add unit test. |
| **P2** | `D-5` | `src/features/agent-control/tools/toolRegistry.js` | Statically imports `chaos-lab`, `adaptive-assist`, `quantum-lab`, and `phase2BaselineSummary.js`, keeping lazy `ChatPanel` at `465.42 kB` (`137.26 kB` gzip). | Evaluate dynamic `import()` inside research tool executors (keeping one authoritative registry/allowlist) in Phase 5. | Medium; verify chunk graph and E2E. |
| **P2** | `D-6` | `AGENTS.md` vs `vercel.json` | `AGENTS.md` §3 still says `16 automated test suites` (actual: `21`) and `script-src 'self'` while `vercel.json` has `'wasm-unsafe-eval'` + HF/jsDelivr origins for Kokoro-82M WASM. | Owner decision: formally reconcile `AGENTS.md` to preserve full `npm test` pipeline and document `'wasm-unsafe-eval'` scope for Kokoro WASM. | Policy decision only. |
| **P3** | `D-7` | Docs drift (`docs/agent-control/BASELINE.md`, `docs/VOICE_ENGINE_RESEARCH.md`) | Earlier docs reference `dacd099` / 14-tool legacy parser and research-only STT candidates. | Add dated status headers linking to this audit without erasing history. | None. |

---

## 4. Recommended Implementation Order (Next Phases)
1. **Phase 1 — Lifecycle & correctness fixes (`D-1`, `D-2`, `D-3`, `D-4`):** Fix `speakIfEnabled` playback lifecycle, `voiceSessionController` epoch/restart races, `ttsWorker` single-flight load & FIFO cancel eviction, and add deterministic race tests.
2. **Phase 2 — Latency instrumentation & planner polish:** Add p50/p90/p95 timestamp spans across `voice → plan → policy → tool → verify → TTS`.
3. **Phase 3 — Voice turn-taking & optional local STT evaluation:** Benchmark WebGPU/WASM Whisper/Moonshine only as an optional download; keep browser STT explicitly labelled as potentially cloud-backed.
4. **Phase 5 — Tool registry lazy-loading (`D-5`):** Split research tool executors with dynamic `import()` to slim `ChatPanel-*.js`.
5. **Phase 6–7 — Runtime profiling & docs refresh (`D-6`, `D-7`).**

*No application source files were modified during Phase 0.*
