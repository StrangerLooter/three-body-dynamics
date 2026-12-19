# Scientific Baseline Audit (Master Prompt X)

**Inspected Commit:** `0fd13b0`  
**Audit Date:** 2026-12-19  

## Baseline Status Matrix
| Area | Current Implementation | Verified Status | Remaining Issue / Action |
|---|---|---|---|
| Force model | `src/physics/gravity.js` (Plummer softening `eps^2`) | Tested (`test-physics-integrity.js`) | Add explicit softening convergence experiment & UI clarity |
| Units and scaling | `src/physics/units.js` (`normalized`, `astronomical`) | Partially implemented | Add `computeCharacteristicScales` + dimensional↔nondimensional equivalence tests |
| Integrators | Euler, Verlet, RK4, Yoshida4, Step-Doubling, DOPRI45 | Tested (`test-advanced-math.js`, `test-research-grade.js`) | Add unified Integrator Comparison Lab & formal $h, h/2, h/4, h/8$ order table |
| Conservation | `src/physics/conservation.js` ($E, \mathbf{P}, \mathbf{L}, \mathbf{R}_{\text{CM}}$) | Tested | Use $\max(|E(0)|, E_{\text{scale}})$ fallback & document modified Hamiltonian |
| CR3BP | `src/physics/jacobi.js`, `lagrange.js` | Tested | Validate Jacobi drift across valid/invalid CR3BP cases & L1–L5 residuals |
| Chaos | `src/physics/chaos.js`, `variational.js`, `ftle.js` | Tested | Add Lyapunov duration/timestep/perturbation convergence studies |
| Periodic orbits | `src/physics/periodicOrbits.js` | Tested | Cross-check monodromy $M$ vs FD & verify Floquet neutral multipliers |
| Poincaré analysis | `src/physics/poincare.js` (cubic Hermite) | Tested | Verify event convergence under timestep refinement |
| Reference benchmarks | `scripts/test-independent-benchmarks.js` | Tested (Analytical Kepler, Figure-8) | Add Python/SciPy or analytical cross-validation report & Validation Lab UI |
| Reproducibility | `src/services/exportService.js`, `batchRunner.js` | Tested | Enrich manifest with units, frame, $\epsilon$, scales, seed, provenance & repeat-run test |
