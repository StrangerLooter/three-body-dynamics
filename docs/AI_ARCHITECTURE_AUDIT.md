# AI Architecture Audit

**Repository:** `StrangerLooter/three-body-dynamics`  
**Baseline Revision:** `9457f81`  
**Audit Date:** 2026-12-19

## 1. Current State Inventory
- `src/services/aiService.js` (770 lines): Mixes system prompts, local answer heuristics, simulation telemetry snapshotting (`buildSimSnapshot`), in-memory exact-query cache, Groq HTTP client (`callGroqChat`), model fallback chain, retry logic, and natural-language command parsing (`parseNaturalLanguageCommand`).
- `src/constants/ai.js`: Flat `AVAILABLE_MODELS` array without capability metadata, token limits, or parameter constraints.
- `api/chat.js`: Minimal Vercel serverless proxy forwarding `{ model, messages, temperature, top_p, max_tokens }` to Groq without allowlist enforcement, role validation, body-size limits, or streaming.
- `src/App.jsx`: Owns `chatOpen`, `chatMessages`, `chatInput`, `chatLoading`, `chatError`, `chatMode`, `groqKey`, `selectedModel`, `narrateTimer`, and request orchestration (`sendChatMessage`, `handleRegenerate`, `startNarrate`).
- `src/components/chat/ChatPanel.jsx` & `ChatFormatter.jsx` & `ApiKeyModal.jsx`: Monolithic chat UI with keyword-matched action chips in `ChatFormatter.jsx`, no conversation history sidebar, no message IDs, and no streaming UI.

## 2. Verified Architectural Gaps
1. **No Token Streaming:** `callGroqChat()` awaits the full JSON response; no `POST /api/chat/stream` or `ReadableStream` parser exists.
2. **Unsafe Cache Semantics:** `EXACT_QUERY_CACHE` keys only on `${mode}:${query}`, ignoring model ID, conversation history, and live simulation state.
3. **Silent Model Fallback:** `callGroqChat()` iterates a hardcoded fallback array on 404, silently switching away from the user's selected model.
4. **Array-Index Message Identity:** `chatMessages` lacks stable IDs, timestamps, turn status (`pending | streaming | complete | error | cancelled`), and durable IndexedDB persistence.
5. **Fragile Keyword Action Chips:** `ChatFormatter.jsx` infers preset action chips from prose keywords.
6. **Tight Coupling in `App.jsx`:** Chat state, narration timers, and request lifecycle live inside the 1,258-line `App.jsx`.

## 3. Target Modular Architecture
Refactor into `src/features/assistant/` with clean separation:
- `config/`: `assistantModes.js`, `modelRegistry.js`, `generationProfiles.js`, `systemInstructions.js`
- `context/`: `buildSimulationContext.js`, `contextBudget.js`
- `core/`: `turnStateMachine.js`, `errorMapper.js`, `messageFactory.js`
- `api/`: `streamParser.js`, `assistantClient.js`
- `providers/`: `groqAdapter.js`
- `commands/`: `commandParser.js`, `toolRegistry.js`, `permissionPolicy.js`
- `persistence/`: `conversationRepository.js` (IndexedDB with versioned schema + temporary chat support + validated JSON/Markdown/text export)
- `hooks/`: `useAssistant.js` (replacing `App.jsx` chat state/orchestration)
- `server/assistant/` + `api/chat.js` + `api/chat/stream.js` + `api/models.js` + `api/health.js`
