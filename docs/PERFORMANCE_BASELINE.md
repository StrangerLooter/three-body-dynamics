# Performance Baseline (Before Master Prompt VII)

**Measured Environment:** Windows 11, headless Microsoft Edge (Playwright `1.66.1`) with SwiftShader software WebGL (`--use-gl=angle --use-angle=swiftshader`), Vite preview build (`npm run build && vite preview --port 4173`).

## 1. Bundle Baseline (`npm run build`)
- `dist/assets/index-*.js`: `495.71 kB` (`153.84 kB` gzip)
- `dist/assets/react-*.js`: `140.87 kB` (`45.26 kB` gzip)
- `dist/assets/three-*.js`: `511.35 kB` (`130.28 kB` gzip)
- `dist/assets/index-*.css`: `73.96 kB` (`16.12 kB` gzip)

## 2. Viewport & Frame-Time Baseline (`scripts/qa-responsive.mjs`)
| Viewport | Dimensions | Canvas Size | Overflow X/Y | Frame Time (p50 / p95 / p99 ms, SwiftShader) |
|---|---|---|---|---|
| `small-phone` | 320 × 568 | 320 × **600** (clipped 32px) | false / false | — |
| `common-phone` | 360 × 800 | 360 × 800 | false / false | — |
| `iphone` | 390 × 844 (DPR 2) | 390 × 844 | false / false | **233.2 / 482.9 / 1298.7** |
| `large-phone` | 430 × 932 | 430 × 932 | false / false | — |
| `phone-landscape` | 844 × 390 | 844 × **600** (clipped 210px) | false / false | — |
| `tablet-portrait` | 768 × 1024 | 768 × 1024 | false / false | **233.3 / 349.9 / 1065.7** |
| `tablet-landscape` | 1024 × 768 | 1024 × 768 | false / false | — |
| `compact-laptop` | 1280 × 720 | 1280 × 720 | false / false | — |
| `standard-laptop` | 1366 × 768 | 1366 × 768 | false / false | — |
| `desktop` | 1440 × 900 | 1440 × 900 | false / false | **349.7 / 433.0 / 1499.2** |
| `full-hd` | 1920 × 1080 | 1920 × 1080 | false / false | — |
| `qhd` | 2560 × 1440 | 2560 × 1440 | false / false | — |
| `4k-tv` | 3840 × 2160 | 3840 × 2160 | false / false | — |
| `ultrawide` | 3440 × 1440 | 3440 × 1440 | false / false | — |

*Note: Software-rendered SwiftShader frame times reflect CPU rasterization overhead and serve as a deterministic relative baseline for comparing rendering optimizations.*
