---
name: vercel-groq-verify
description: >-
  Deploy Three-Body Dynamics to GitHub and Vercel production, configure/verify
  the Groq AI Copilot endpoint, and run Playwright live verification. Use when
  pushing changes, deploying to Vercel, or debugging AI chat or chunk errors.
---

# Vercel Deploy & Groq AI Verification Runbook

## 1. Git Commit & Push
- Stage files while excluding untracked `.github/` (current OAuth token lacks `workflow` scope):
  `git add --all -- ':!.github'`
- Commit and push to `origin/main`.

## 2. Vercel & CSP Checks
- Ensure `vercel.json` `Content-Security-Policy` keeps `blob:` in `connect-src` (`connect-src 'self' blob: https://api.groq.com`) so `THREE.GLTFLoader` can load embedded `.glb` textures without CSP errors.
- Ensure `src/Root.jsx` retains single-attempt reload recovery for stale `React.lazy` chunk imports across deployments.

## 3. Groq API Key & Model Verification
- `api/chat.js` and `api/chat/stream.js` must read `process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY` server-side.
- Verify the active `DEFAULT_MODEL_ID` in `src/features/assistant/config/modelRegistry.js` against live `/api/chat` (`mode: "normal"`), because Groq account model availability can change (`openai/gpt-oss-120b` verified active; `llama-3.3-70b-versatile` returned `404`).

## 4. Verification Before Finishing
1. Run `npm test` (all 16 suites must pass) and `npm run build` (must emit 10 prerendered SEO routes).
2. Deploy with `vercel --prod --yes`.
3. Verify live `https://three-body-dynamics.vercel.app/` and `/app` in Playwright:
   - `/` loads with zero `three-*.js` or `.glb` requests.
   - `/app` renders `<canvas>` with zero CSP/console errors.
   - Copilot chat returns `HTTP 200` from `/api/chat/stream`.
