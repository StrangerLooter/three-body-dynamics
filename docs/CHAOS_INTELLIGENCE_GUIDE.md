# Chaos Intelligence Guide (Phase 3)

This guide documents the modular Chaos Intelligence layer in [`src/features/chaos-lab/`](../src/features/chaos-lab/). It builds strictly on the trusted classical physics core in [`src/physics/`](../src/physics/) with **zero modifications** to the core solver modules and **zero** `three`/`katex`/ML runtime imports.

## 1. Scientific Terminology & Non-Overlapping Metrics
Chaos analysis distinguishes **four** concepts that must never be conflated:

| Metric / Label | Field / `methodLabel` | Meaning | What it is **NOT** |
|---|---|---|---|
| **Finite-time divergence** | `metricType: 'finite-time-divergence'` | Unrenormalized twin-trajectory growth $\frac{1}{\Delta t}\ln\!\frac{d(t)}{d(0)}$ over a bounded window. | Not a true infinite-time Lyapunov exponent (saturates at system size). |
| **Finite-time Lyapunov estimate (FTLE)** | `metricType: 'finite-time-lyapunov-estimate'` | Benettin-style tangent renormalization in nondimensional $6N$ phase space over a finite window. | Not a mathematically proven asymptotic maximum Lyapunov exponent (MLE). |
| **Variational tangent FTLE** | `metricType: 'finite-time-variational-lyapunov'` | Linearized variational equations integrated synchronously via `computeTangentLyapunov`. | Still finite-time; requires convergence checks across $\Delta t$ and horizon $T$. |
| **Heuristic ML classification** | `methodLabel: 'ml-classification-heuristic'` | Interpretable logistic score from nondimensional finite-window features. | **Never** a proof of chaos, ergodicity, or long-term orbital stability. |

Every payload explicitly sets `isMathematicalProof: false`.

## 2. Explicit Nondimensional Scaling (`{ L*, T* }`)
`deriveCharacteristicScales(state, masses, G, unitKey)` computes `L*` from the actual initial pairwise distances (never hardcoded to `1`) and calls `computeCharacteristicScales` from `src/physics/units.js`:

$$T^* = \sqrt{\frac{(L^*)^3}{G M^*}}, \qquad V^* = \frac{L^*}{T^*}, \qquad E^* = \frac{G (M^*)^2}{L^*}.$$

`{ LStar, TStar }` are passed explicitly into every call to:
- `generateSeededPerturbation` (Mulberry32 via `createSeededRNG` + Box-Muller isotropic $6N$ direction)
- `computePhaseSpaceSeparation`
- `renormalizeTwinState`
- `stepDOPRI45`
- `computeTangentLyapunov`

This guarantees identical behavior across both `normalized` ($G=1$) and `astronomical` ($M_\odot$, AU, Julian yr, $G = 4\pi^2$) systems.

## 3. Outcome Taxonomy & Honest Failure Handling
Reference numerical outcomes (`referenceOutcome`) are never overwritten by the heuristic classifier:
- `bound_like` — remained within `escapeFactor * L*` with no close encounter over the finite observation window.
- `close_encounter` — at least one pair distance dropped below `closeEncounterFactor * L*`.
- `escape_observed` — at least one pair separation exceeded `escapeFactor * L*`.
- `collision_or_singularity` — `PhysicsSingularityError` or pair distance below `collisionFactor * L*`.
- `numerical_failure` — non-finite state, adaptive iteration exhaustion, or relative energy drift exceeding `energyFailThreshold`.
- `unknown` — cancelled (`AbortSignal`) or insufficient observation duration.

## 4. Parameter-Space Chaos Maps & Budgets
`generateChaosMap(mapConfig, { signal, onProgress })` samples bounded 2D grids (`MAX_GRID_AXIS = 32`, `MAX_GRID_CELLS = 256`) over distinct axes in `['massRatio', 'separationScale', 'velocityScale', 'perturbationMagnitude', 'angularMomentumScale']`:
- Each cell stores a complete `reproductionSpec` so any cell can be re-executed identically via `runPerturbationExperiment`.
- `summary.outcomeCounts`, `summary.numericalFailureCount`, and `summary.unknownCount` surface failures explicitly.
- `chaosMapToCSV(mapResult)` neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR).

## 5. Verification & Reproduction
```bash
npm run test:chaos
```
See [`scripts/test-chaos-intelligence.js`](../scripts/test-chaos-intelligence.js) for end-to-end checks on determinism, astronomical scaling, `dt`-halving convergence (`runLyapunovConvergenceCheck`), singularity/cancellation handling, map budgets/CSV safety, heuristic classifier separation, and Phase 2 JS report contracts.
