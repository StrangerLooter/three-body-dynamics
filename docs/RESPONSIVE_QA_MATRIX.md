# Responsive QA Matrix (Playwright Headless Edge)

Tested via `scripts/qa-responsive.mjs` against `vite preview` (`dist/`) with SwiftShader WebGL across all 14 required viewports:

| Tier | Viewport | Canvas Size | Overflow X / Y | Status |
|---|---|---|---|---|
| Small phone | 320 × 568 | 320 × 568 | false / false | PASS (clipping fixed: was 600px) |
| Common phone | 360 × 800 | 360 × 800 | false / false | PASS |
| iPhone-sized | 390 × 844 | 390 × 844 | false / false | PASS |
| Large phone | 430 × 932 | 430 × 932 | false / false | PASS |
| Phone landscape | 844 × 390 | 844 × 390 | false / false | PASS (clipping fixed: was 600px) |
| Tablet portrait | 768 × 1024 | 768 × 1024 | false / false | PASS |
| Tablet landscape | 1024 × 768 | 1024 × 768 | false / false | PASS |
| Compact laptop | 1280 × 720 | 1280 × 720 | false / false | PASS |
| Standard laptop | 1366 × 768 | 1366 × 768 | false / false | PASS |
| Desktop | 1440 × 900 | 1440 × 900 | false / false | PASS |
| Full HD | 1920 × 1080 | 1920 × 1080 | false / false | PASS |
| QHD | 2560 × 1440 | 2560 × 1440 | false / false | PASS |
| 4K / TV | 3840 × 2160 | 3840 × 2160 | false / false | PASS |
| Ultrawide | 3440 × 1440 | 3440 × 1440 | false / false | PASS |

- **Note on console 404:** Headless preview logs 1–2 resource 404s for optional favicon / preloaded `.glb` fallback when running offline/static; no uncaught `pageerror` exceptions occurred.
- **Screenshots:** Before/after screenshots captured for `iphone`, `tablet-portrait`, and `desktop` in the session scratch directory.
