# Search Visibility & AI Discoverability Implementation Report

**Date:** 2026-12-19  
**Latest Committed Base:** `9585b1255e27e2af50f733b348e60a6f839344fa`  
**Production Domain:** `https://three-body-dynamics.vercel.app`

## 1. Architecture & Route Strategy
- **Entry Shell (`src/Root.jsx`):** Routes `/`, `/learn`, `/learn/:slug`, `/science`, `/guide` to lightweight static-friendly React views (`LandingPage.jsx`, `KnowledgePage.jsx`) with zero `three` or `katex` imports, and lazy-loads `/app` (`App.jsx`) via `React.lazy`.
- **Dynamic + Static Route Metadata:** `Root.jsx` updates `document.title`, `<meta name="description">`, and `<link rel="canonical">` on client-side navigation, while `scripts/prerender-seo-routes.mjs` emits `dist/<route>/index.html` for all 10 non-root routes at build time so non-JS fetchers also receive unique metadata and `<noscript>` summary content.
- **Vercel SPA Rewrites (`vercel.json`):** Added explicit rewrites for `/app`, `/learn`, `/learn/:slug`, `/science`, and `/guide` while keeping all CSP (`script-src 'self'`) and security headers intact.

## 2. Educational Knowledge Centre (`src/content/knowledgeRoutes.js`, `src/pages/KnowledgePage.jsx`)
Implemented 9 focused, scientifically audited educational and documentation pages:
- `/learn` — Physics Knowledge Centre index
- `/learn/three-body-problem` — The Three-Body Problem Explained
- `/learn/equations-of-motion` — Newtonian Equations of Motion & Plummer Softening ($\epsilon$ vs $\epsilon^2$)
- `/learn/chaos-and-sensitivity` — Chaos, Sensitivity & Finite-Time Lyapunov Divergence
- `/learn/numerical-integrators` — RK4, Velocity Verlet, Yoshida4 & Adaptive Stepping comparison table
- `/learn/figure-eight-orbit` — Chenciner–Montgomery Figure-Eight Orbit
- `/learn/lagrange-solutions` — Lagrange Points ($L_1$–$L_5$) & CR3BP validity gating
- `/science` — Scientific Validation, Conservation Diagnostics & Known Limitations
- `/guide` — Simulator User Guide & Keyboard Shortcuts

## 3. Technical SEO & Crawler Policy
- `public/robots.txt`: Allows `/` and explicitly permits `OAI-SearchBot`, `Claude-SearchBot`, and `PerplexityBot` while disallowing `/api/`.
- `public/sitemap.xml`: Lists all 11 canonical public URLs.
- No `llms.txt` or unverified "AI SEO hacks" were added, following Google Search Central guidance.

## 4. Verification Summary
- `npm test`: All 15 test suites passed (including `scripts/test-seo-discoverability.js`).
- `npm run build`: Built cleanly (`index-4o0bt-5L.js` = `53.33 kB` / `15.59 kB` gzip; `three-Cb92vWty.js` = `511.35 kB` lazy-loaded) and emitted 10 route-specific HTML shells.
- Playwright (`vite preview`): Verified `/`, `/learn`, `/learn/figure-eight-orbit`, `/science`, `/guide`, and `/app` with unique titles, exact canonicals, zero horizontal overflow (desktop `1280x800` and mobile `390x844`), zero heavy assets on content routes, and zero console/page errors.

## 5. Honest Assessment & Limitations
- Technical eligibility, crawlability, semantic structure, and scientific accuracy are now implemented.
- Search rankings, Google AI Overviews citations, and ChatGPT/Perplexity references depend on external indexing, domain authority, genuine external references, and ongoing content maintenance—they cannot be guaranteed by code changes alone.
- Lighthouse scores were not run in this environment; Core Web Vitals should be monitored in Google Search Console field data once deployed.
