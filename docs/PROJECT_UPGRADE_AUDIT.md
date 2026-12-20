# Project Upgrade Audit (Master Prompt XXIII — Stage 0)

**Date:** 2026-12-20  
**Branch / HEAD:** `main` @ `e583212`  
**Stack Verified:** React `18.3.1`, Vite `5.4.0`, Three.js `0.160.0`, Tailwind `3.4.19`, KaTeX `0.19.1`, Kokoro-js `1.2.1`, Playwright `1.66.1`, Node `v24.19.0`, Python `3.13.15` (`numpy`, `scipy`, `pytest`, `typst 0.15.0`).

## 1. Feature-to-Code Map (Actual Current State)

| Capability Track | Existing Implementation | Status | Concrete Gap Addressed / Deferred |
|---|---|---|---|
| **1. Scientific Simulation Engine** | `src/physics/gravity.js`, `integrators.js`, `conservation.js`, `validationLab.js`, `simulationClock.js`, `units.js`, `workers/physicsWorker.js` | Implemented & tested | **Release A:** No single unified `computeSystemDiagnostics()` snapshot (missing `computeCOMVelocity`, close-approach classification label, & solver counters bundle) and no standalone `buildReplayConfig()` helper. |
| **2. Advanced Chaos Laboratory** | `src/physics/chaos.js`, `variational.js`, `ftle.js`, `src/features/chaos-lab/` | Implemented & tested | Deferred to **Release C** (sweep UX & convergence UI polish). |
| **3. Experiment Laboratory** | `src/physics/presets.js`, `src/services/exportService.js`, `src/features/experiments/`, `workers/datasetWorker.js` | Implemented & tested | Deferred to **Release D** (Pythagorean preset provenance & comparison UI). |
| **4. 3D Scientific Visualization** | `src/hooks/useThreeSimulation.js`, `src/physics/potentialField.js`, `fieldVisualization.js` | Implemented & tested | Deferred to **Release E** (pairwise force decomposition vectors). |
| **5. Standalone Project JARVIS** | `StandaloneJarvisDock.jsx`, `hinglishNormalizer.js`, `providerRegistry.js`, 70 tools | Implemented (`b114437`) | Deferred to **Release F** (local-first Whisper WER benchmark). |
| **6. Education & Research Mode** | `KnowledgePage.jsx`, `AnalysisDrawer.jsx` Validation Lab, `publication/`, `research-paper-revision/` | Implemented & tested | Deferred to **Release E** (interactive equation explorer linked to active solver). |

## 2. Baseline Verification Recorded Prior to Release A
- `npm test`: **23/23 suites PASSED** (`12 s`).
- `npm run build`: **Succeeded** (`30.04 s`, 10 prerendered SEO HTML shells; `/` entry `57.69 kB` / `17.79 kB` gzip; lazy `ChatPanel` `294.82 kB` / `88.09 kB` gzip).
- Python `scientific/` `pytest`: **15 passed**.
- Independent `SciPy DOP853` validation (`e583212`): passed (`results_xxii.json`).

## 3. Identified Debt & Open Owner Items
1. No `LICENSE` file in repository root.
2. `REBOUND` not installed (SciPy `DOP853` used as independent reference).
3. `vercel.json` `'wasm-unsafe-eval'` CSP entry for Kokoro-82M WASM awaits owner review against `AGENTS.md` §3.
4. Real-microphone Hindi/Hinglish/English STT WER and acoustic barge-in remain unmeasured.
