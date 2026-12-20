# Project JARVIS Open-Source Integration Audit (Master Prompt XXV — Stage 0)

**Date:** 2026-12-20  
**Baseline:** `main` @ `d06c763`  
**Constraint:** Do **not** install competing LLM stacks, desktop-automation agents, or multi-hundred-MB model weights into the default client bundle.

| Candidate | Layer | License | Decision | Reason |
|---|---|---|---|---|
| **`fuse.js@7.5.0`** (`krisk/Fuse`) | Layer 1 — Deterministic fuzzy matching | Apache-2.0 | **ADOPT (pinned)** | Tiny, zero-dependency fuzzy matcher over single-source-of-truth aliases & entities; paired with strict confidence + ambiguity gating |
| **`compromise`** (`spencermountain/compromise`) | Layer 1 — English NLP | MIT | **DEFER / REJECT** | Marginal gain over existing deterministic grammar; adds bundle weight and provides no Hindi/Hinglish/scientific notation understanding |
| **`WebLLM`** (`mlc-ai/web-llm`) | Layer 2 — In-browser WebGPU LLM | Apache-2.0 | **OPTIONAL (Release C)** | Multi-hundred-MB model downloads + WebGPU requirement; never bundle on default load |
| **`Transformers.js`** (`huggingface/transformers.js`) | Layer 2 — Browser ML pipelines | Apache-2.0 | **ALREADY INDIRECT (Kokoro)** | Already pulled transitively by `kokoro-js`; keep lazy & opt-in for future Release C tasks |
| **`Ollama`** (`ollama/ollama`) | Layer 2 — External local service | MIT | **OPTIONAL (Release C)** | External desktop daemon requiring CORS setup; default hosted web app must work without it |
| **Web Speech API** (`SpeechRecognition`) | Layer 3 — Voice input | Browser native | **ACTIVE FALLBACK** | Behind `providerRegistry.js` explicitly labeled `browser-uncertain` (may use cloud services) |
| **Vercel AI SDK** (`vercel/ai`) | Optional orchestration | Apache-2.0 | **DEFER (Release E)** | Existing `api/chat.js` server route already works with zero client key leak |
| **MCP TypeScript SDK** | Optional external tool client | MIT | **DEFER (Release E)** | Not needed for in-app JARVIS; keep disabled by default unless external client use case arises |
| **`Cua` / `MacOS-Use` / `mac_computer_use`** | Desktop / OS computer use | Various | **REJECT** | Unsafe & inappropriate for controlling a React/Three.js simulator; no screen-coordinate clicking |

*Note:* During audit, a pre-existing `ChatPanel.jsx` regression (`useAgentControl` still mounted inside `ChatPanel`) was confirmed and is fixed in Release A to restore strict `StandaloneJarvisDock.jsx` isolation.
