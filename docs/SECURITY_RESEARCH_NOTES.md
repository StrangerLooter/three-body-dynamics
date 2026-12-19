# Security Research Notes (Master Prompt XII)

**Date Accessed:** 2026-12-19  

## 1. Standards & Platform References
1. **OWASP Top 10 & ASVS** (`https://owasp.org/`, `https://asvs.owasp.org/`, `https://cheatsheetseries.owasp.org/`):
   - Input validation at every server boundary (method, Content-Type, schema, length, numeric bounds).
   - Error handling: return generic public messages + opaque correlation ID; never return `err.stack`, filesystem paths, or raw upstream provider payloads.
   - XSS & untrusted content: avoid raw HTML injection; keep KaTeX `trust: false`; allow only `https:`/`http:` URLs.
   - CSV formula injection: neutralize untrusted text cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` without altering legitimate negative numeric telemetry.
2. **Vercel Security & Edge Headers** (`https://vercel.com/docs`):
   - `vercel.json` supports route-scoped `headers` for security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`) and `Cache-Control: no-store` on `/api/(.*)`.
   - **Trusted Client IP:** Vercel overwrites/injects `x-vercel-forwarded-for` at the edge; serverless functions should prefer `x-vercel-forwarded-for` over generic `x-forwarded-for` to prevent header-spoofing rate-limit bypasses.
3. **Vite / React / Three.js / KaTeX CSP Compatibility** (`https://vite.dev/`, `https://react.dev/`, `https://developer.mozilla.org/en-US/docs/Web/Security`):
   - Three.js WebGL shader compilation and `Blob:`/`self` Web Workers (`physicsWorker.js`) require `worker-src 'self' blob:` and `connect-src 'self' https://api.groq.com` (for optional session BYOK).
   - KaTeX CSS/fonts are bundled locally by Vite (`dist/assets/*.woff2`), requiring `font-src 'self' data:` and `style-src 'self' 'unsafe-inline'` (for inline styles used by KaTeX/React).
4. **Dependency Audit (`npm audit --omit=dev`):**
   - Verified `0 vulnerabilities` in production dependencies (`react`, `react-dom`, `three`, `katex`).
