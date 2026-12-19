# AI Security Audit

## 1. Verified Vulnerabilities in Baseline (`9457f81`)
1. **`VITE_GROQ_API_KEY` Support (`aiService.js:20`):** Any `VITE_*` env var is inlined into the client JS bundle at build time. Production secrets must never use `VITE_*`.
2. **`localStorage` Key Persistence by Default (`aiService.js:16-37`):** Persists BYOK keys in `localStorage` (`groq_api_key`), which is readable by any same-origin script (XSS). Session memory must be the default for optional BYOK, with explicit "Forget key" and migration notice for legacy stored keys.
3. **Unrestricted Serverless Proxy (`api/chat.js`):**
   - Accepts arbitrary `model` strings, arbitrary `messages` roles (including forged `system` or `tool` roles), unbounded message counts/sizes, and unbounded `max_tokens`/`temperature`.
   - Lacks rate limiting, request timeouts, and normalized error sanitization.
4. **Misleading Error Fallback:** Client treats proxy failures as missing local API key when `effectiveKey` is absent.
5. **Unbounded Prose-Driven Action Chips:** `ChatFormatter.jsx` generates clickable simulation actions from prose keywords rather than validated tool schemas/explicit commands.

## 2. Security Controls to Enforce
- **Server-Side Key Only for Hosted Mode:** `GROQ_API_KEY` read strictly in `api/` / `server/assistant/`; remove `import.meta.env.VITE_GROQ_API_KEY`.
- **Gateway Validation (`server/assistant/requestValidator.js`):**
  - Enforce `POST`, `application/json`, max body size (`64 KB`), max messages (`24`), max per-message length (`8,000` chars), allowed roles (`user`, `assistant` only — reject client `system`/`tool`), allowlisted `model` from `modelRegistry`, allowlisted `mode`, bounded `temperature` (`0..2`), `topP` (`0..1`), `maxOutputTokens` (`1..2048`), and `25s` upstream timeout with `AbortSignal`.
  - Assemble system instructions strictly server-side from trusted `assistantModes` + `systemInstructions` (never trust client system prompts).
- **Rate Limiting:** Per-IP sliding-window rate limiter (`20 req / 60s`) with `429` + `Retry-After` header (documented as best-effort per-instance in serverless without external Redis).
- **XSS & Output Safety:** Keep KaTeX `trust: false`, never use `dangerouslySetInnerHTML` on raw model text, sanitize link protocols (`https:` / `http:` only; reject `javascript:` / `data:`), and validate JSON imports by schema and size (`<= 2 MB`).
## 3. Cross-Reference & Hardening Status
See [SECURITY_AUDIT_BASELINE.md](./SECURITY_AUDIT_BASELINE.md) and [SECURITY_VERIFICATION_REPORT.md](./SECURITY_VERIFICATION_REPORT.md) for the full-stack audit. All AI gateway routes enforce `application/json`, `Cache-Control: no-store`, `x-vercel-forwarded-for` rate limiting, model/role allowlists, and `requestId` correlation.
