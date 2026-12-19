# External Research Implementation Plan

## Selected P1 Improvements (Original Implementations)

### P1.1 — Structured Preset Provenance & Metadata Registry (`src/constants/presetMetadata.js`)
- **Evidence & Problem Solved:** Presets in `src/physics/presets.js` carry runtime state, but lack a structured metadata catalog for `family`, `discoverer`, `year`, `source`, `expectedPeriod`, and `verificationStatus`.
- **Physics & Architecture Impact:** Pure data module (`src/constants/presetMetadata.js`); zero impact on integration loops or frame rate.
- **Test Plan:** Verify every preset key has finite metadata, valid verification status, and matches `presets.js`.
- **Rollback:** Delete `src/constants/presetMetadata.js`.

### P1.2 — Hardened Shareable Experiment URL Codec (`src/services/shareUrlService.js`)
- **Evidence & Problem Solved:** Users can export JSON files, but cannot share a 3D orbital configuration via a compact link.
- **Security & Physics Impact:** Encodes versioned `sim` hash/query payload (`v1`) with strict bounds (`MAX_URL_LENGTH = 2048`, finite checks, mass clamping `>= 1e-6`, softening clamping `>= 0`, whitelist of valid integrators, zero secrets/API keys).
- **UI Integration:** Add a compact "Share URL" action next to JSON/CSV export in `AnalysisDrawer.jsx` / `App.jsx` and auto-hydrate valid `?sim=` / `#sim=` URLs cleanly on `/app` startup.
- **Test Plan:** Round-trip encoding/decoding, clamping of extreme values, rejection of malformed/oversized/XSS payloads.
- **Rollback:** Remove `src/services/shareUrlService.js` and its UI hook.
