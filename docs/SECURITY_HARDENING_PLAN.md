# Security Hardening Plan (Prioritized)

1. **Phase 1 (Secrets & Error Disclosure):** Minimize `api/health.js` public output; add React `ErrorBoundary.jsx` so UI crashes never leak raw errors or stack traces.
2. **Phase 2 (API Gateway & Abuse Controls):** Upgrade `server/assistant/rateLimiter.js` to prefer `x-vercel-forwarded-for`; enforce `application/json` `Content-Type`, `Cache-Control: no-store`, and `requestId` correlation in `api/chat.js` and `api/chat/stream.js`.
3. **Phase 3 (HTTP Headers & CSP):** Add `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy` (compatible with Three.js, WebGL, Blob Workers, KaTeX, and Groq API), and `/api/(.*)` `Cache-Control: no-store` in `vercel.json`.
4. **Phase 4 (Import/Export & XSS):** Harden `exportService.js` (`2 MB` / `50k` row limits, prototype-safe parsing, CSV formula injection neutralization preserving negative numbers).
5. **Phase 5–7 (Testing, Incident Response & Verification):** Create `docs/SECURITY_INCIDENT_RESPONSE.md`, `scripts/test-security-hardening.js`, run `npm test`, `npm run build`, and publish `docs/SECURITY_VERIFICATION_REPORT.md`.
