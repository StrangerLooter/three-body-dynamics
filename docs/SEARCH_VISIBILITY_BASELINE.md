# Search Visibility Baseline Audit

**Audit Date:** 2026-12-19  
**Latest Committed Git HEAD:** `9585b1255e27e2af50f733b348e60a6f839344fa` (plus local Master Prompt XIII landing/SEO implementation on working tree)

## 1. Current Architecture & Route Inventory
- **Framework:** React 18 + Vite 5.4.21 + Tailwind CSS + Three.js (`App.jsx` lazy-loaded).
- **Current routes (post-Prompt XIII):**
  - `/` — Semantic landing page (`src/pages/LandingPage.jsx`), `24.67 kB` entry JS (`8.03 kB` gzip); zero `three` or `.glb` requests.
  - `/app` — Lazy-loaded 3D Three-Body Simulator (`src/App.jsx`, `initialEntered={true}`).
- **Current missing routes:** Dedicated educational/knowledge pages (`/learn`, `/learn/*`, `/guide`, `/science`) do not yet exist, leaving informational queries ("what is the three-body problem", "RK4 vs Velocity Verlet", "Figure-8 orbit", "Lagrange points", "CR3BP") underserved by `/` alone.

## 2. Indexability, Metadata & SPA Rendering Risk
- **Baseline issue (Medium/High):** Currently only `index.html` exists as a single HTML shell for all routes (`/` and `/app`), so non-JS fetchers (social preview scrapers, Bing/AI fetchers that do not execute full React hydration on subroutes) see the homepage `<title>`, `<meta name="description">`, and `<link rel="canonical" href="https://three-body-dynamics.vercel.app/">` even when requesting `/app` or future `/learn/*` pages.
- **Mitigation planned:** Add route-level metadata updates in `Root.jsx` **and** a post-build static per-route HTML generator (`scripts/prerender-seo-routes.mjs`) that writes `dist/<route>/index.html` with unique `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph tags, and crawlable `<noscript>`/SSR-fallback content for every public route.

## 3. Robots, Sitemap & Security Headers
- `public/robots.txt` currently allows `/` and lists `https://three-body-dynamics.vercel.app/sitemap.xml`, but does not explicitly disallow `/api/` or document AI search crawler policies.
- `public/sitemap.xml` currently lists `/` and `/app` only.
- `vercel.json` enforces strict CSP (`script-src 'self'`), `X-Frame-Options: DENY`, `nosniff`, and `/api/*` `no-store`. All new routes and SEO updates must preserve these security controls intact.

## 4. Prioritized Gaps
1. **High:** Add a focused, scientifically accurate Educational Knowledge Centre (`/learn`, `/learn/*`, `/science`, `/guide`) so informational and educational queries land on dedicated, high-value pages instead of one general landing page.
2. **High:** Emit route-specific `<title>`, `<meta name="description">`, and `<link rel="canonical">` in static `dist/<route>/index.html` files at build time so both JS and non-JS crawlers see accurate per-URL metadata.
3. **Medium:** Update `robots.txt` (`Disallow: /api/`, explicit search-bot clarity) and `sitemap.xml` with all canonical public routes.
4. **Medium:** Provide owner operations guide covering Google Search Console, Bing Webmaster Tools, IndexNow, and query monitoring.
