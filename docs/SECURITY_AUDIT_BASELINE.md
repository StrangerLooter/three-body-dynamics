# Security Audit Baseline (Master Prompt XII)

**Inspected Commit:** `51d741d`  
**Audit Date:** 2026-12-19

| ID | Severity | Confidence | Component | Evidence | Threat | Fix | Status |
|---|---|---|---|---|---|---|---|
| SEC-01 | Medium | Confirmed | `vercel.json` | Only asset `Cache-Control` headers present | Missing CSP, `nosniff`, `X-Frame-Options`, and API `no-store` | Add security headers + CSP + `/api/(.*)` `no-store` | Open → Fixing |
| SEC-02 | Medium | Confirmed | `server/assistant/rateLimiter.js` | `getClientIp` reads `x-forwarded-for` first | Rate-limit bypass via spoofed `X-Forwarded-For` | Prefer `x-vercel-forwarded-for` first; add safe metadata logging | Open → Fixing |
| SEC-03 | Low | Confirmed | `api/health.js` | Exposes `serverConfigured` boolean publicly | Reveals server secret configuration state | Minimize response to `{ ok: true, status: 'operational' }` | Open → Fixing |
| SEC-04 | Medium | Confirmed | `src/services/exportService.js` | `parseAndValidateExperimentJSON` lacks size/row cap; `buildExportCSV` lacks formula guard | Browser DoS via huge JSON import; CSV formula injection | Enforce `2 MB` / `50k` row caps, prototype-safe reconstruction, CSV text prefix guard | Open → Fixing |
| SEC-05 | Low | Confirmed | `src/App.jsx` | No React `ErrorBoundary` wrapping workspace/app | Unhandled UI error could show blank screen or raw message | Add `ErrorBoundary` with safe generic recovery UI | Open → Fixing |
| SEC-06 | Low | Confirmed | `api/chat.js`, `api/chat/stream.js` | Missing explicit `Content-Type: application/json` check & `Cache-Control: no-store` | Content-type confusion / intermediate caching | Enforce `application/json`, `no-store`, correlation `requestId` | Open → Fixing |
| SEC-07 | Info | Confirmed | `src/components/chat/ChatFormatter.jsx` | `dangerouslySetInnerHTML` used only for KaTeX (`trust: false`) | Macro/XSS risk if `trust` enabled | Verified `trust: false` & `https:`/`http:` link allowlist; add adversarial tests | Verified |
| SEC-08 | Info | Confirmed | `package-lock.json` | `npm audit --omit=dev` -> `0 vulnerabilities` | Transitive dependency CVEs | Keep lockfile committed; document update policy | Verified |
