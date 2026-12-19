# Project JARVIS Standalone Architecture Audit (Master Prompt XXI — Phase 0)

**Date:** 2026-12-20  
**Baseline Commit:** `1a7caff776dab8f254117957768a04eec70eae7e` (`main`)

## 1. Confirmed Root Causes
1. **Lifecycle Coupling & Chat Pollution:** `src/components/chat/ChatPanel.jsx` instantiated `useAgentControl()` directly and wired:
   - `onTranscriptTurn -> appendLocalTurn(...)` (polluting Copilot chat history & IndexedDB with voice commands).
   - `onFallbackToLlm -> sendMessage(...)` (sending utterances into Copilot chat).
   - Because `src/App.jsx` renders `{chatOpen && <ChatPanel ... />}`, closing Copilot unmounted and killed JARVIS.
2. **Multilingual / Hinglish Gaps:** `src/features/agent-control/planner/intentPlanner.js` expected English command verbs/phrases only, and `entityResolver.js` lacked Hindi/Hinglish spoken number forms (`ek`, `do`, `teen`, `aadha`, `dugna`).
3. **Single-Backend STT:** `src/services/speech/stt/webSpeechFallback.js` wraps browser `SpeechRecognition` (potentially cloud-backed) without a provider-neutral registry explicitly labeling privacy status.

## 2. Target Standalone Architecture Implemented
- **`src/features/agent-control/components/StandaloneJarvisDock.jsx`** mounted directly as a persistent sibling in `src/App.jsx`.
- **Single authoritative `useAgentControl()`** instance lives for the full `/app` lifetime, with `onTranscriptTurn: null` and `onFallbackToLlm: null` (zero writes to Copilot messages or `conversationRepository`).
- **Dedicated left-side floating JARVIS orb button** stays visible whether Copilot is open/closed or the left simulation panel is collapsed.
- **Separate `Hide Panel` vs `Stop Listening` controls**, ephemeral RAM-only status/receipts, and explicit `Language Mode` selector (`Auto`, `English`, `Hindi`, `Hinglish`).
- **`src/features/agent-control/language/hinglishNormalizer.js`** normalizes English, Hindi (Devanagari), Romanised Hindi, and Hinglish while preserving canonical physics/tool identifiers.
- **`src/services/speech/stt/providerRegistry.js`** introduces a provider-neutral STT interface with honest privacy labels (`browser-uncertain`, `local`, `cloud`).
