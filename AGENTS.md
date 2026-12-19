---
description: Core attribution, landing-page UI, asset-isolation, and physics test invariants for Three-Body Dynamics.
---

# Three-Body Dynamics — Workspace Rules

## 1. Public Attribution Policy
- Public-facing product attribution (landing page, `index.html` metadata/JSON-LD, `README.md` header/credits, and `/learn` / `/science` pages) must credit **only Ram Vishwakarma** (B.Sc. Physics Student, IEHE Bhopal) as Creator & Lead Developer and **Dr. Benoy Kumar Sinha** (Professor, Department of Physics & Electronics, IEHE Bhopal) for academic supervision, sourced from `src/config/creatorProfile.js`.
- Do **not** remove or alter historical test fixtures (`TEAM_LINE` in `src/features/assistant/config/systemInstructions.js`) asserted by `scripts/test-ai-service.js`.

## 2. Landing Page & Route Asset Isolation
- `/` (`src/pages/LandingPage.jsx`) must keep the classic dark hero view (`THREE-BODY` + nebula `DYNAMICS`, `ENTER SIMULATION`, `BUILT BY RAM VISHWAKARMA`) as the default viewport, with extended project/SEO/science sections collapsed behind the **View More** toggle.
- Never import `three`, `katex`, or preload `.glb` models in `index.html`, `LandingPage.jsx`, or `KnowledgePage.jsx`; keep `App.jsx` lazy-loaded on `/app`.

## 3. Physics & Security Invariants
- Preserve the full automated test pipeline (`npm test`) and strict CSP headers in `vercel.json` (`script-src 'self'`; owner review pending for Kokoro-82M `'wasm-unsafe-eval'`).
- Never expose `GROQ_API_KEY` or `VITE_GROQ_API_KEY` in client bundles; read them only inside `api/` serverless routes.
