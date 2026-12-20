# AI Copilot Privacy & Personalization Audit (Master Prompt XXVII)

## 1. Candidate Personal Names Scan (`src/`, `api/`, `docs/`)
Per owner instruction (*"Scan the repository and report any candidate personal names for review before removing anything"*), **zero names were silently deleted**. Observed matches:

| Name / Fixture | Location | Status | Action |
|---|---|---|---|
| **Ram Vishwakarma** | `src/config/creatorProfile.js`, `README.md`, papers | Verified Creator & Lead Developer | **Retain** (`AGENTS.md` §1) |
| **Dr. Benoy Kumar Sinha** | `src/config/creatorProfile.js`, `README.md`, papers | Verified Academic Supervisor | **Retain** (`AGENTS.md` §1) |
| **Historical `TEAM_LINE` fixture** | `src/services/aiService.js` (lines 7 & 13) | Asserted by `scripts/test-ai-service.js` | **Retained for owner review** (no removal performed without explicit name confirmation) |

## 2. Chat Separation & Privacy Check
- `ChatPanel.jsx` no longer owns `useAgentControl`, `VoiceControlPanel`, or `onTranscriptTurn` (`test-jarvis-standalone-xxi.js` passed **8/8**).
- `StandaloneJarvisDock.jsx` sets `onTranscriptTurn: null` and `onFallbackToLlm: null` (zero voice commands saved into Copilot messages or IndexedDB).
- Browser `SpeechRecognition` remains explicitly labeled `browser-uncertain` (may use vendor cloud services).
