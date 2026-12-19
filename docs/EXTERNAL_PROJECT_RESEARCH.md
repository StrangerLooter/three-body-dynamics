# External Open-Source Project Research

**Research Date:** 2026-12-19  
**Isolation Policy:** All cloned repositories were inspected read-only inside an isolated temporary directory outside the production repository without executing `npm install`, build scripts, or binaries, and deleted after inspection.

## 1. Repositories Cloned & Inspected

### A. `sizyph/three-body-simulator`
- **URL:** `https://github.com/sizyph/three-body-simulator`
- **Inspected Commit SHA:** `1217efb21d5c8448198bc9c888a23377cea6dc6c` (2026-06-18)
- **License:** MIT License (`LICENSE` verified: `Copyright (c) 2026 Sizyph`)
- **Stack:** TypeScript, Vite, 2D HTML5 Canvas
- **Relevant Files Inspected:** `src/presets/historical.ts`, `src/share.ts`, `src/physics/integrator.ts`, `src/physics/simulation.ts`
- **Useful Ideas:**
  1. Structured historical preset metadata (`year`, `discoverers`, `family`, `period`, `summary`).
  2. Compact, human-readable URL hash state sharing (`encodeBodies` / `decodeBodies`).
- **Limitations / Not Adopted:** 2D-only simulation, single Velocity Verlet integrator, no CR3BP, no variational Lyapunov analysis.

### B. `Dimitriuses/gravity-simulator`
- **URL:** `https://github.com/Dimitriuses/gravity-simulator`
- **Inspected Commit SHA:** `74d04421fb5f260393e43bae4a360909ce0bd774` (2026-08-28)
- **License:** MIT License (`LICENSE` verified: `Copyright (c) 2026 Dimitriuses`; `NOTICE.md` documents third-party LGPL-2.1 `p5.js`)
- **Stack:** TypeScript, Vite, p5.js
- **Relevant Files Inspected:** `src/` (`integrators.ts`, `serialization.ts`, `quadtree.ts`, `streamlines.ts`, `contours.ts`, `ephemeris.ts`), `tests/` (17 unit test files), `KNOWNISSUES.md`
- **Useful Ideas:**
  1. Strict separation between physics core and rendering, backed by dedicated unit tests per subsystem.
  2. Versioned URL state serialization with explicit bounds validation.
  3. Honest documentation of measured defects and rejected changes (`KNOWNISSUES.md`).
- **Limitations / Not Adopted:** 2D N-body with Barnes–Hut quadtree and fragmentation/collisions (inappropriate for our 3D point-mass three-body model).

### C. `robmdunn/nbody-rs`
- **URL:** `https://github.com/robmdunn/nbody-rs`
- **Inspected Commit SHA:** `790ae3b24f4aaf7c77eaf4020adc846900812cd3` (2025-06-27)
- **License:** MIT License (`LICENSE` verified: `Copyright (c) 2024 Robert Dunn`)
- **Stack:** Rust (`nbody-core`, `nbody-native`, `nbody-wasm`), WebGL
- **Useful Ideas:** Clean core/native/WASM workspace boundary.
- **Decision:** **Reject WASM/Barnes–Hut** for our 3-body solver because 3-body pairwise gravity has only 3 body pairs; Rust/WASM build complexity provides zero measured benefit here.

### D. `Joliaus/three-body-problem-python`
- **URL:** `https://github.com/Joliaus/three-body-problem-python`
- **Inspected Commit SHA:** `c04848a99c58217556bbfe94abce7983ee3957f4` (2025-07-07)
- **License:** **NO `LICENSE` FILE PRESENT** -> treated strictly as all-rights-reserved; zero code/assets copied.
- **Useful Conceptual Lesson:** Visual side-by-side integrator error comparison (Euler vs RK4 vs adaptive Bogacki–Shampine), which our app already implements via `validationLab.js` and `AnalysisDrawer.jsx`.

## 2. Additional Ecosystem Discovery (Web Search)
- `pja/three-body` (Three.js periodic choreography viewer)
- `lemmingapex/n-body-gravity` (WebGL2 2D/3D N-body with Pythagorean & Figure-8 presets)
- `nicolasadamini/three-body-search` (periodic orbit search)
- `jmripic/orbit-gen` (CR3BP periodic orbit generator)
