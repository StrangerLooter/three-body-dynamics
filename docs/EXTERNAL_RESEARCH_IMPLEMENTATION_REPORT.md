# External Research Implementation Report (Master Prompt XV)

**Date:** 2026-12-19  
**Base Commit:** `ff5fe9d`

## A. Research Coverage
- **Repositories Cloned & Inspected (read-only in isolated `%TEMP%\three-body-research`, removed after inspection):**
  - `sizyph/three-body-simulator` (`1217efb21d5c8448198bc9c888a23377cea6dc6c`, MIT)
  - `Dimitriuses/gravity-simulator` (`74d04421fb5f260393e43bae4a360909ce0bd774`, MIT)
  - `robmdunn/nbody-rs` (`790ae3b24f4aaf7c77eaf4020adc846900812cd3`, MIT)
  - `Joliaus/three-body-problem-python` (`c04848a99c58217556bbfe94abce7983ee3957f4`, no `LICENSE` file — conceptual study only)
- **Web Ecosystem Search:** Inspected public metadata for `pja/three-body`, `lemmingapex/n-body-gravity`, `nicolasadamini/three-body-search`, and `jmripic/orbit-gen`.

## B. Implementation Decisions
- **Adapted (Original Implementation):**
  1. `src/constants/presetMetadata.js` — Structured preset provenance registry (`family`, `discoverer`, `year`, `source`, `units`, `frame`, `expectedPeriod`, `verificationStatus`) for all 8 presets in `PRESETS`.
  2. `src/services/shareUrlService.js` + `AnalysisDrawer.jsx` (`LINK` button) + `App.jsx` (`#sim=v1:...` URL hash hydration) — Compact, security-hardened 3D shareable experiment URL codec (`MAX_SHARE_URL_LENGTH = 2048`, finite/range clamping, integrator whitelist, zero secrets).
- **Rejected:**
  - **Barnes–Hut quadtree/octree & Rust/WASM:** Unnecessary for 3-body pairwise gravity (3 body pairs) and degrades exact symmetry/conservation.
  - **Contact/fragmentation collision physics:** Explicitly outside the classical point-mass three-body model.

## C. Code & Provenance
- **Zero external code or datasets copied.** `THIRD_PARTY_NOTICES.md` was not required because no external code or assets were imported.

## D. Verification Evidence
- **`npm test`:** All 16 test suites passed (`exit code 0`), including `scripts/test-external-improvements.js`.
- **`npm run build`:** Succeeded in `11.89s` (`index-DFeD0nzV.js` = `53.33 kB` / `15.60 kB` gzip; `App-C5mX4nj5.js` = `234.42 kB` / `74.90 kB` gzip; `three-Cb92vWty.js` = `511.35 kB` lazy-loaded).
- **Playwright Emulation (`vite preview`):** Tested 8 viewports (`320px` to `1920px`) on `/` and `/learn/numerical-integrators` with `overflows: []`, plus `/app#sim=v1,yoshida4,...` URL hydration (`appHasCanvas: true`, `integratorShown: true`, `errors: []`).
