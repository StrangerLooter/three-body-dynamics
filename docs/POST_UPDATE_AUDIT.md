# Post-Update Baseline Audit (`ce763ca`)

**Repository:** `https://github.com/StrangerLooter/three-body-dynamics`  
**Local HEAD:** `ce763caa4f5c8c9c4e01e269442851c9ef004224` (`main`)  
**Uncommitted Local Files:** `?? .github/` (contains `.github/workflows/ci.yml`; excluded from `ce763ca` push because local OAuth token lacks `workflow` scope)  
**Audit Date:** 2026-12-19

## Baseline Verification Commands
- `npm test`: Passed (16 physics tests, 5 AI service tests, 2 export service tests).
- `npm run build`: Executed to verify Vite + Tailwind CSS production bundle.

## Item-by-Item Status

| Area | Status | Evidence & File Paths | Remaining Gap |
|---|---|---|---|
| **Softening consistency** | Complete | `src/physics/vectorMath.js` (`SOFTENING_LENGTH = 0.01`, `SOFTENING_SQ = 1e-4`), `gravity.js`, `conservation.js`, `integrators.js` | Exact overlap at `softeningSq = 0` silently skips force/potential instead of raising a domain error/flag (Priority 3). |
| **Figure-8 & Presets** | Complete | `src/physics/presets.js` (`z = 0, vz = 0`, `softeningSq = 0`, `toBarycentricFrame`), `src/constants/bodies.js` | Needs independent two-body Kepler & invariance benchmarks (Priority 4). |
| **Simulation-time accounting** | Partial | `src/hooks/useThreeSimulation.js` (`simAccum` clamped to `maxAccum` both before and after loop) | Clamping `simAccum` can silently discard unprocessed simulation time backlog (Priority 1). |
| **Adaptive controller** | Partial | `src/physics/integrators.js` (`stepDoubling`, `computeNextAdaptiveDt`), `src/hooks/useThreeSimulation.js` | Shared `atol` for pos/vel; terminal partial step `< dtMin` can trigger `dtMin` failure; comment says PI though formula is proportional safety-factor (Priority 2). |
| **Exact overlap singularity** | Broken / Silent | `src/physics/gravity.js` (`dist > 0 ? ... : 0`), `src/physics/conservation.js` | Silently returns zero force/potential at exact overlap with `softeningSq = 0` (Priority 3). |
| **Lagrange solver** | Partial | `src/physics/lagrange.js` (`computeCR3BPResidual`, `solveBisection`, `isTriangularStable`) | Does not verify circular primary motion or return full solver metadata (bracket, iterations, residual, convergence status) (Priority 5). |
| **Live chaos metric** | Partial | `src/physics/chaos.js` (`computeSeparation`, `computePhaseSpaceSeparation`, `renormalizeTwinState`), `src/components/panels/LeftControlPanel.jsx` (`λ_FT (DIVERGENCE)`) | Live overlay still uses unrenormalized positional separation; `velWeight` is not nondimensionalized (Priority 6). |
| **Independent benchmarks** | Partial | `scripts/test-physics-integrity.js` | Missing independent 2-body Kepler circular/eccentric analytical tests, Verlet 2nd-order convergence, long-duration drift, and Galilean/rotation/permutation invariance (Priority 4). |
| **Experiment export/import** | Partial | `src/services/exportService.js` (`buildExportCSV`, `buildExportJSON`, `downloadTextFile`) | JSON exports history rows only, without initial state, config, tolerances, or import/round-trip schema (Priority 7). |
| **Lifecycle & `stepOnce`** | Partial | `src/App.jsx` (`stepOnce`, `resetSim`, `loadPreset`, `setMass`), `src/hooks/useThreeSimulation.js` | `stepOnce` in adaptive mode runs a single fixed RK4 step rather than tolerance-controlled step; `simAccum` is closure-local in `useThreeSimulation` (Priority 8). |
| **CI & README** | Blocked (Remote Push) | `.github/workflows/ci.yml` (exists locally, untracked), `README.md` | Push of `.github/workflows/ci.yml` blocked by GitHub OAuth `workflow` scope; README should state local workflow status accurately. |
| **Trails, DPR, Disposal, Build CSS** | Complete | `src/hooks/useThreeSimulation.js`, `src/visuals/CelestialRenderer.js`, `tailwind.config.js`, `postcss.config.js`, `index.html` | Preserved; no regression. |
