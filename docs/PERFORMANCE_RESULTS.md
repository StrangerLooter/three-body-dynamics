# Performance Results (Master Prompt VII)

## 1. Bundle Splitting & Startup Payload (`npm run build`)
Lazy-loading `ChatPanel` (with KaTeX) and `AnalysisDrawer` via `React.lazy` + `Suspense` reduced the initial entry JS bundle by **57%**:

| Asset | Baseline | After Phase 5 | Delta |
|---|---|---|---|
| Entry JS (`dist/assets/index-*.js`) | `495.71 kB` (`153.84 kB` gzip) | `211.71 kB` (`68.72 kB` gzip) | **-284.00 kB (-57.3%)** |
| Lazy Chat Chunk (`ChatPanel-*.js`) | bundled in entry | `287.05 kB` (`85.84 kB` gzip) | loaded on demand |
| Lazy Analysis Chunk (`AnalysisDrawer-*.js`) | bundled in entry | `9.45 kB` (`3.76 kB` gzip) | loaded on demand |

## 2. Adaptive Quality & Rendering Improvements
- **QualityManager (`src/visuals/qualityManager.js`):** Implements `auto`, `low`, `balanced`, and `high` tiers with rolling 30-frame hysteresis (steps down only after sustained >36 ms for >=2.5 s; steps up after <18 ms for >=6 s; 5 s cooldown).
- **Dynamic DPR & Starfield DrawRange:** `useThreeSimulation.js` updates `renderer.setPixelRatio` on resize/quality changes and adjusts skybox `BufferGeometry.setDrawRange` (`35%` / `70%` / `100%`) with zero buffer reallocation.
- **Hidden-Tab Loop Pause:** `visibilitychange` cancels `requestAnimationFrame` while `document.hidden` is true.
- **WebGL Context Resilience:** `webglcontextlost` pauses simulation with a recoverable notice; `webglcontextrestored` clears the notice and re-applies quality settings.

## 3. Worker Architecture Decision
- **Decision:** Keep the 3-body numerical integration on the main thread via `advanceSimulationFrame` rather than enabling `physicsWorker.js` in the live loop.
- **Evidence:** Force evaluation for $N=3$ bodies is $O(1)$ per substep; SwiftShader CPU rasterization (`p50 = 233–383 ms` on software WebGL) and initial bundle parsing were the dominant bottlenecks, not 3-body arithmetic. Keeping main-thread integration avoids structured-clone overhead and preserves exact synchronous telemetry/trail/Poincaré coupling.

## 4. Scientific Test Suite
All 9 Node test suites (`npm test`) pass after all responsive and performance edits:
- `test-physics-integrity.js` (22/22)
- `test-spacegrid-potential.js` (6/6)
- `test-independent-benchmarks.js` (5/5)
- `test-simulation-clock.js` (6/6)
- `test-roadmap-features.js` (6/6)
- `test-advanced-math.js` (5/5)
- `test-quality-manager.js` (2/2)
- `test-ai-service.js` (5/5)
- `test-export-service.js` (3/3)
