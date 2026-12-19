# Project JARVIS — Threat Model & Security Controls

## 1. Assets Protected
- Live simulation state integrity (positions, velocities, masses, integrator, preset, initial conditions).
- User work / saved experiments / conversation history.
- Server-side `GROQ_API_KEY` and session-only BYOK keys.
- Microphone access and spoken transcript privacy.
- Browser origin integrity (CSP, allowlisted navigation routes, no arbitrary JS execution).

## 2. Trust Boundaries
1. **Spoken / typed user input -> AgentRuntime:** Untrusted strings parsed strictly through allowlisted intent grammar and schema validation.
2. **External / imported data -> Agent context:** Imported experiment labels, chart titles, or chat text are treated strictly as inert data; embedded tool-like strings never trigger actions.
3. **Model proposals -> ToolRegistry:** Even future LLM-generated tool calls pass through allowlist lookup, schema validation, range checks, policy check, and revision binding.
4. **Browser tab -> Host OS:** No OS, filesystem, shell, or cross-origin control exists in this web app.
5. **Client -> Groq API Proxy:** API keys remain server-side in `api/chat.js` / `api/chat/stream.js` (with existing BYOK session-only path).

## 3. Threats & Mitigations

| Threat | Mitigation Implemented | Residual Risk |
| --- | --- | --- |
| **Arbitrary code / disallowed tool invocation** | Exact `ToolRegistry` allowlist; zero `eval`/`Function`/dynamic imports; unknown tool names rejected cleanly. | Low |
| **Out-of-range / NaN / Infinity physics inputs** | Strict `schemaValidator.js` rejects non-finite numbers, wrong types, extra properties (`additionalProperties: false`), and out-of-range values. | Low |
| **Prompt injection in imported labels / pasted text** | Intent planner only parses direct top-level commands, strips zero-width/bidi control chars, refuses embedded JSON/tool-call strings or `"ignore previous instructions"` directives, and requires confirmation for high-risk actions regardless of text content. | Medium for future LLM-planned mode; mitigated by client-side PolicyEngine & confirmation UI. |
| **Destructive action without consent (`reset`, clipboard share)** | `reset_simulation`, `reset_workspace_layout`, and `copy_share_url` are classified `high_risk` and ALWAYS pause in `WAITING_FOR_CONFIRMATION`. In `observe` mode, zero mutations execute. In `guided` mode, all mutations require confirmation. | Spoken `"yes"` requires an active pending confirmation matching taskId, argsHash, revision, and TTL. |
| **Replay / duplicate action / stale callback** | Session epoch counter, bounded idempotency key set, and state `revision` checks on confirmation execution and undo. | Low |
| **Silent failure / false success claim** | Every tool defines a `verify()` function reading back actual state after dispatch; failed verification emits `agent.verification.failed` and never claims success. | Low |
| **Undo clobbering unrelated user edits** | `UndoManager` compares current revision/value against recorded post-action state before applying compensating undo. | Some actions (e.g. `clear_trails`, `flip_velocities` after stepping) explicitly report non-undoable or compensating semantics. |
| **Microphone / cloud STT privacy surprise** | Mic opens only on explicit user click; `Permissions-Policy: camera=(), microphone=(self), geolocation=()`; UI discloses that browser SpeechRecognition fallback may use OS/browser cloud services; raw audio is never logged or persisted. | Browser SpeechRecognition implementation varies by vendor. |
| **CSP / WASM note** | Working tree currently has `'wasm-unsafe-eval'` in `vercel.json` `script-src` from the prior uncommitted Kokoro-82M change (needed by ONNX WASM). Flagged explicitly for owner decision against `AGENTS.md` (`script-src 'self'`). | Owner review required before production deploy. |
| **Two tabs / dual sessions** | Voice session tracks single active `sessionId` per app instance; unmount/dispose stops mic, TTS, timers, and listeners. | Multi-tab simultaneous mic control relies on browser mic indicators. |
