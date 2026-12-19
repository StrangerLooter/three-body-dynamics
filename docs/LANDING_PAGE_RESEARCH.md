# Landing Page & SEO Research Notes

**Date Checked:** 2026-12-19  

## 1. Sources & Recommendations
1. **Google Search Central — JavaScript SEO & Canonicalization** (`https://developers.google.com/search/docs`):
   - Crawlers process initial HTML first; semantic `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, real `<a>` links, unique `<title>`, `<meta name="description">`, and `<link rel="canonical">` must be in `index.html` and the rendered `/` DOM.
   - Structured data (`WebApplication`, `Person`, `EducationalOrganization`) via JSON-LD `<script type="application/ld+json">` helps search engines parse project identity without inventing ratings or awards.
2. **Core Web Vitals** (`https://web.dev/`, `https://pagespeed.web.dev/`):
   - Targets (75th percentile field): LCP $\le 2.5\text{ s}$, INP $\le 200\text{ ms}$, CLS $\le 0.1$.
   - **Application:** Separating `/` (Landing Page) from `/app` (`React.lazy(() => import('./App.jsx'))`) keeps Three.js (`511 kB`), KaTeX, and GLB model preloads completely out of the `/` initial critical bundle.
3. **Vercel Static Delivery & SPA Routing** (`https://vercel.com/docs`):
   - Add `"rewrites": [{ "source": "/app", "destination": "/index.html" }]` in `vercel.json` so direct navigation and refresh on `/app` resolve cleanly.
4. **Verified Academic Attribution (IEHE Prospectus 2025)** (`https://www.iehe.ac.in/PDF/Prospectus/Prospectus2025.pdf`):
   - Supervisor: **Dr. Benoy Kumar Sinha**, Professor, Department of Physics & Electronics, Institute for Excellence in Higher Education (IEHE), Bhopal (listed areas: Nanoparticle Physics, Radio Physics & Electronics).
   - Creator/Developer: **Ram Vishwakarma**, B.Sc. Physics student, IEHE Bhopal.
