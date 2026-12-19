# Next-Phase Implementation Plan — Three-Body Dynamics

**Created:** 2026-12-19  
**Base Commit:** `3465169` (`main`)  
**Status:** Planned for later execution

---

## 1. UI/UX & Simulator Polish
- **Decision:** Keep the current dark observatory UI and restored landing page as-is.
- **No UI redesign tasks queued.**

---

## 2. External SEO Indexing & Performance Audit
- **Tasks:**
  1. Run an automated **Lighthouse & Core Web Vitals** audit against live production `https://three-body-dynamics.vercel.app/` and `https://three-body-dynamics.vercel.app/learn` (record LCP, INP/TBT, CLS, Accessibility, Best Practices, and SEO scores).
  2. Add Google Search Console verification (`<meta name="google-site-verification" content="..." />` in `index.html` or verification file in `public/`) once the owner provides the verification token.
  3. Submit `https://three-body-dynamics.vercel.app/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

---

## 3. Physics & Validation Drawer Integration
- **Decision:** Freeze the physics core as-is (all 16 automated validation & benchmark suites passing).
- **Tasks:**
  1. Surface `getPresetProvenance(simState.presetKey)` from `src/constants/presetMetadata.js` inside `src/components/analysis/AnalysisDrawer.jsx` (Validation Lab / Summary header) to display `discoverer`, `year`, `family`, `source`, and `verificationStatus`.
  2. Verify no regressions across `npm test` and `npm run build`.

---

## 4. Codebase Cleanup & Viva / Submission Package
- **Tasks:**
  1. Audit for unused/stale files (e.g., check if `src/components/overlay/WelcomeScreen.jsx` is still imported anywhere now that `Root.jsx` renders `LandingPage.jsx`) and remove or archive safely.
  2. Create `docs/VIVA_AND_SUBMISSION_GUIDE.md` containing:
     - Executive summary & project scope (IEHE Bhopal Major Project — Ram Vishwakarma, supervised by Dr. Benoy Kumar Sinha).
     - Verified numerical accuracy & convergence-order table from `npm test`.
     - Architecture & data-flow diagram (`Root.jsx` → `LandingPage` / `KnowledgePage` / lazy `App.jsx` → `physicsWorker` / `/api/chat`).
     - Likely viva questions and concise, mathematically accurate answers.
