# Security Threat Model (STRIDE)

## 1. Assets & Data Classification
- **Secret:** `process.env.GROQ_API_KEY` (Vercel server-only).
- **Confidential (Local User):** Optional session BYOK key (memory-only), IndexedDB Copilot history, workspace layout preferences.
- **Untrusted Inputs:** AI model outputs, user chat prompts, imported experiment JSON/CSV, URL links in Markdown, `localStorage` / IndexedDB reads.
- **Public:** Static Vite bundle, 3D `.glb` models, physics equations, model registry metadata.

## 2. Trust Boundaries & Mitigations
1. **Browser ↔ Vercel Serverless (`/api/chat`, `/api/chat/stream`):**
   - *Threats:* Spoofing (`X-Forwarded-For`), Tampering (forged `system` role, arbitrary `model`), DoS (oversized body, API credit exhaustion).
   - *Controls:* `x-vercel-forwarded-for` IP extraction, strict role/model/mode allowlists, `64 KB` payload cap, `25s` upstream timeout, per-IP rate limiting (`429` + `Retry-After`).
2. **Untrusted Data ↔ Browser DOM (`ChatFormatter.jsx`, `exportService.js`):**
   - *Threats:* XSS via AI HTML/LaTeX/links, CSV formula injection, oversized JSON DoS, prototype pollution.
   - *Controls:* KaTeX `trust: false`, `https:`/`http:` link allowlist, `2 MB` / `50k` row import caps, `__proto__` stripping, CSV formula escaping on strings.
3. **Browser ↔ Optional BYOK:**
   - *Threats:* XSS reading `localStorage`.
   - *Controls:* Memory-only session storage by default, explicit legacy key removal, CSP headers.
