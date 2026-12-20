# Project JARVIS Target Layered Architecture (Master Prompt XXV)

```text
Microphone / Typed Command
        |
        v
Voice Input Adapter (providerRegistry.js — privacy-labeled)
        |
        v
Final Transcript Only + Language Detection (hinglishNormalizer.js)
        |
        v
Deterministic Parser (intentPlanner.js + entityResolver.js + Fuse.js fuzzyMatcher.js)
  - exact grammar & Hindi/Hinglish/Devanagari aliases
  - strict confidence threshold + ambiguity clarification gate
        |
        +---- High confidence ----> Schema Validator (70 allowlisted tools)
        |                                  |
        +---- Ambiguous ----------> Clarification prompt (NO silent guess!)
                                           |
                                           v
                                Risk / Confirmation Policy (bound ID + rev)
                                           |
                                           v
                                Typed App Adapter (appAdapter.js)
                                           |
                                           v
                                Postcondition Verify + Ephemeral RAM Receipt + TTS
```

**Core Invariants:**
- **Single Runtime Owner:** `StandaloneJarvisDock.jsx` mounted as a persistent sibling in `App.jsx` (never inside `ChatPanel.jsx`).
- **Zero Database / Zero Chat Pollution:** No IndexedDB writes, no Copilot `appendLocalTurn()`, no raw audio persistence.
- **No Unvalidated Execution:** Fuse.js proposes candidates only; `toolRegistry.js` + `policyEngine.js` authorize every mutation.
- **Optional Future Layers:** WebLLM / Ollama (Release C) and MCP / Vercel AI SDK (Release E) remain opt-in and off by default.
