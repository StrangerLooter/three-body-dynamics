# External Research Baseline (Our Repository)

**Inspected Base:** `StrangerLooter/three-body-dynamics` (`ff5fe9d` + Master Prompt XIV SEO/Knowledge Centre)

| Capability | Current Status in Our Repo | Evidence |
|---|---|---|
| 3D Pairwise Newtonian Gravity + Softening | **Already implemented & verified** | `src/physics/gravity.js`, `test-physics-integrity.js` |
| 5 Numerical Integrators (Euler, Verlet, RK4, Yoshida4, Adaptive RK4) | **Already implemented & verified** | `src/physics/integrators.js`, `test-advanced-math.js` |
| Conservation Diagnostics ($E, \mathbf{P}, \mathbf{L}, \mathbf{R}_{\text{CM}}$) | **Already implemented & verified** | `src/physics/conservation.js` |
| Chaos Lab (Twin Benettin + Variational Jacobian) | **Already implemented & verified** | `src/physics/chaos.js`, `src/physics/variational.js` |
| CR3BP & Lagrange L1–L5 | **Already implemented & verified** | `src/physics/lagrange.js`, `src/physics/jacobi.js` |
| Poincaré Sections & Periodic Orbit Monodromy | **Already implemented & verified** | `src/physics/poincare.js`, `src/physics/periodicOrbits.js` |
| Web Worker Offload + Deterministic Clock | **Already implemented & verified** | `src/workers/physicsWorker.js`, `src/physics/simulationClock.js` |
| Versioned JSON Experiment Export / Import | **Already implemented & verified** | `src/services/exportService.js`, `test-export-service.js` |
| Structured Preset Historical Metadata / Provenance | **Implemented but needs improvement** | `src/physics/presets.js` has descriptions/units, lacks structured `family`, `discoverer`, `year`, `source`, `verificationStatus` registry |
| Shareable Experiment URL Codec | **Not implemented** | Only JSON file export exists; no compact bounded URL sharing |
| Barnes–Hut / Contact Collisions / WASM | **Unsafe or unnecessary for 3-body point-mass** | Only 3 body pairs; tree approximation breaks exact symmetry |
