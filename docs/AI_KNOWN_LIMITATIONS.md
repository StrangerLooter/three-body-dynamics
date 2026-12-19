# AI Known Limitations

1. **Serverless Rate Limiting Scope:** `server/assistant/rateLimiter.js` uses in-memory per-instance counters; for strict distributed quotas across multiple serverless instances, back it with Redis/KV.
2. **Local Vite Dev vs. Vercel Serverless:** `vite dev` / `vite preview` does not execute `api/` serverless functions without `vercel dev`; in local Vite-only dev without a session BYOK key, `/api/chat/stream` returns 404 unless proxied or run via `vercel dev`.
3. **Temporary Chat Retention Boundary:** Temporary Chat prevents local IndexedDB persistence in the browser; provider-side retention of transmitted prompts is governed by Groq's API policy.
4. **RAG / File Attachments:** Local `docs/` RAG retrieval and PDF/CSV file uploads are architected for future Phase 8 expansion and are not yet enabled in the UI.
