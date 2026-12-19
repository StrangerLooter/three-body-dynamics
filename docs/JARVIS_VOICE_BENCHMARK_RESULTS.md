# Project JARVIS Benchmark Results (Master Prompt XIX)

**Date:** 2026-12-19  
**Base Commit:** `c6f8b6a5aa97d58fe04473193cdc027d89203d10` (`main`)

## 1. Before vs. After Measurements

| Metric | Phase 0 Baseline | Post-Optimization (XIX) | Delta |
|---|---:|---:|---|
| `npm test` suites passing | `21/21` | `22/22` (added `test-jarvis-lifecycle-xix.js`) | `+1 suite` |
| `AgentRuntime` fast-path dispatch (600 calls) | `0.3244 ms/command` (`194.7 ms`) | `0.2771 ms/command` (`166.3 ms`) | `-0.0473 ms` |
| `latencyStats` (`p50`/`p95`, 5-sample mock check) | Not tracked | `p50=0.21 ms`, `p95=0.7 ms` | Added |
| Entry `/` bundle (`index-*.js`) | `57.69 kB` (`17.80 kB` gzip) | `57.69 kB` (`17.79 kB` gzip) | Unchanged |
| Lazy `ChatPanel-*.js` bundle | `465.42 kB` (`137.26 kB` gzip) | `424.62 kB` (`123.14 kB` gzip) | **`-40.80 kB` raw (`-14.12 kB` gzip)** |
| Lazy research chunks emitted | 0 (inlined in `ChatPanel`) | 4 (`7.51`, `8.12`, `12.30`, `16.61 kB`) | Deferred on demand |
| `npm run build` duration | `25.98s` | `15.44s` | `-10.54s` |
| `node scripts/test-jarvis-e2e.mjs` | Not re-run in Phase 0 (`53s` in MP XVIII) | **`12/12 PASSED` (`26s`, 0 errors)** | Clean |

## 2. Unverified / Manual Hardware Checks
- Real microphone acoustics, loudspeaker echo suppression, Indian-English STT WER, and live Kokoro-82M WASM download/playback time were not benchmarked in this headless run.
