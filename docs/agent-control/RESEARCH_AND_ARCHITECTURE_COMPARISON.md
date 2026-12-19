# Project JARVIS — Research & Architecture Comparison (Phase 0)

**Note on verification honesty:** Upstream GitHub repositories were researched via official documentation and licence metadata checks via web search; **none** were cloned or copied into this repository. Therefore, upstream commit SHAs are marked `not cloned` rather than guessed. Zero third-party source code was copied; all code in `src/features/agent-control/` is original.

## 1. Product Principles Extracted from OpenAI Skydive & Standards

Sources inspected via web search:
- OpenAI Skydive announcement (`openai.com/index/meet-skydive/`), ChatGPT desktop docs (`chatgpt.com`)
- Model Context Protocol Tools Specification (`modelcontextprotocol.io`)
- W3C WebMCP Draft Community Group Report (`webmachinelearning.github.io/webmcp`) & Chrome early preview docs (`developer.chrome.com`)

Key principles adapted (without copying branding or claiming Skydive speed/internals):
1. **Direct typed app APIs over pixel guessing:** Because we own Three-Body Dynamics, invoking validated domain actions directly is faster, safer, and deterministic compared to screenshot-and-click loops.
2. **Interruptibility & human priority:** User speech/Stop/Take Control immediately cancels TTS, speculative work, and pending plans; completed action receipts remain visible.
3. **Safe speculative work only:** Partial transcripts may update UI and read-only context; mutations wait for finalized utterances and policy checks.
4. **Visible annotations & receipts:** Compact action feed, explicit confirmation cards, and non-intercepting highlight overlays around referenced UI controls.
5. **Progressive enhancement via WebMCP:** Internal `ToolRegistry` is authoritative; `navigator.modelContext.registerTool` is registered only when feature-detected and explicitly enabled.

## 2. Open-Source Reference Comparison

| Project | Licence (verified) | Upstream SHA | Runtime / Stack | Decision | Rationale |
| --- | --- | --- | --- | --- | --- |
| `browser-use/browser-use` | MIT | not cloned | Python + CDP | Reference only | Python/browser-automation stack; unsuitable as primary SPA runtime. Adapted session/retry/error concepts. |
| `browserbase/stagehand` | MIT | not cloned | TS + Playwright | Reference only | Adopted hybrid deterministic-first + LLM-fallback philosophy (`act`/`observe`/`extract` mental model). |
| `microsoft/playwright-mcp` | Apache-2.0 | not cloned | Node MCP Server + Playwright | Reference only | Accessibility-first locator & MCP JSON-Schema tool design patterns. External server not needed for in-tab controls. |
| `vercel-labs/agent-browser` | Apache-2.0 | not cloned | Rust CLI + CDP | Reject (bundle) | Native CLI cannot run inside a normal web tab; concept of compact element IDs adopted via `data-agent-id` UI map. |
| `web-infra-dev/midscene` | MIT | not cloned | TS Vision Agent | Reject (hot path) | Screenshot vision models add latency, cost, and privacy surface where direct React/physics APIs exist. |
| `arnavgupta00/Orion-AI-Voice-Agent` | Verify root `LICENSE` before reuse | not cloned | TypeScript | Reference only | Unverified license status; zero code reused. Concept of separate transcript/cancel/tool layers noted. |
| `sarmakska/voice-agent-starter` | Verify root `LICENSE` before reuse | not cloned | WebRTC + Fastify + Next.js | Reference only | Pluggable STT/LLM/TTS + VAD architecture reference; zero code reused. |
| `app-vox/vox` (`eleven-am/vox`) | Source-available w/ future Apache-2.0 grant | not cloned | Self-hosted voice stack | Reference only | Custom source-available terms; zero code reused. |
| `livekit/agents` | Apache-2.0 (models separate) | not cloned | Python/Node + WebRTC | Reference only | Future option only if hosted WebRTC voice rooms are requested; overkill for local-first SPA. |
| `ggml-org/whisper.cpp` | MIT | not cloned | C++/WASM | Reference only (future) | Candidate for optional desktop companion / local WASM STT; not bundled here to keep initial load light. |
| `hexgrad/kokoro` | Apache-2.0 | not cloned (`kokoro-js ^1.2.1` installed) | ONNX / Web Worker | **Adopted (Prompt XVI)** | Already integrated lazily in `src/services/speech/tts/ttsWorker.js` for natural local neural TTS. |
| `modelcontextprotocol/typescript-sdk` | MIT | not cloned | TypeScript | Reference only | Zero-dependency internal JSON Schema validator matches MCP tool contract without adding SDK bundle weight. |

## 3. Architecture Selected for Three-Body Dynamics

```text
User (Voice / Text)
  │
  ▼
VoiceSessionController (reuses Prompt XVI speechManager: Kokoro-82M + browser STT)
  │  (partial -> UI/context only | final -> dispatch | barge-in -> immediate cancel)
  ▼
AgentRuntime (State Machine + Event Bus + Epoch/Idempotency + AbortController)
  │
  ├──► IntentPlanner (EntityResolver + Number/Unit Parser + PlanOptimizer)
  │        ├── Deterministic Fast Path (single & compound commands, read queries)
  │        └── Fallback -> Existing Physics Copilot / Groq Proxy (/api/chat/stream)
  │
  ├──► PolicyEngine (observe | guided | assist | fast; risk taxonomy; bound confirmation)
  │
  ├──► ToolRegistry (JSON Schema validator + allowlist + risk + verify + undo metadata)
  │
  ├──► AppAdapter (direct App.jsx callbacks + Workspace bridge + HighlightOverlay)
  │        └── Postcondition Verification -> Actual State Readback -> Receipt + UndoManager
  │
  └──► Optional WebMCPAdapter (feature-detected progressive enhancement)
```

## 4. Rejected Designs

- **Screenshot-and-click primary loop:** Slow, brittle, privacy-sensitive, unnecessary inside our own app.
- **Duplicate TTS/STT stack:** Reuses Prompt XVI's `speechManager` directly.
- **Vector DB / Redis / microservice backend:** Unjustified complexity for an in-browser simulator with ~60 deterministic tools and declarative workflow recipes.
- **Unrestricted local desktop bridge in SPA:** Violates browser security boundary; future companion only.
