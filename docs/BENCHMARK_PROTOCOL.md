# Benchmark Protocol (Phase 1 Baseline & Future ML/Quantum Comparisons)

**Document ID:** `TBD-MPXVIII-BENCHMARK-001`  
**Phase:** Master Prompt XVIII — Phase 1  
**Authoritative Reference:** `src/physics/validationLab.js`, `src/features/experiments/`

---

## 1. Core Rule: Apples-to-Apples Fair Comparison
Every benchmark — classical, neural, hybrid, or simulated quantum — must satisfy:
1. **Identical Initial Conditions & Units:** Same `initialState`, `masses`, `G`, `softeningConvention: 'plummer_epsilon_squared'`, `softeningSq`, and `characteristicScales`.
2. **Identical Splits:** Same grouped train/val/test/ood manifest verified with `validateGroupedSplit()` (zero leakage across `familyId`, `regimeId`, `seed`).
3. **Explicit Method Badge:** `reference-numerical`, `ml-prediction`, `quantum-simulation`, `quantum-inspired`, or `quantum-hardware`.
4. **Full Compute Accounting:** Report force evaluations, accepted/rejected steps, wall-clock runtime, parameter count / memory (for ML), or qubit count / circuit depth / shots (for quantum simulation).
5. **Honest Failure Reporting:** Never exclude `singularity`, `non_finite`, `adaptive_failure`, `escape`, or `collision` trajectories silently; report rates alongside metrics on `completed` trajectories.

---

## 2. Classical Integrator Baseline Regression Suite
Enforced automatically by `scripts/test-scientific-dataset.js` using `runIntegratorComparison()` on `circularKepler` ($T = 2\pi$, `dt = 0.05`, `softeningSq = 0`) and `figureEight` (`dt = 0.02`, `duration = 2.0`, `softeningSq = 0`):

| Integrator | Category | Required `|ΔE|/|E₀|` Bound (`circularKepler`) | Required `|ΔL|` Bound (`circularKepler`) |
|---|---|---|---|
| `euler` | 1st-order explicit (baseline floor) | Bounded & strictly worse than `rk4`/`yoshida4`/`dopri45` | Finite & bounded |
| `verlet` | 2nd-order symplectic | $< 5 \times 10^{-3}$ | $< 10^{-11}$ (exact angular momentum conservation) |
| `rk4` | 4th-order classical | $< 10^{-5}$ | $< 10^{-5}$ |
| `yoshida4` | 4th-order symplectic | $< 10^{-5}$ | $< 10^{-11}$ (exact angular momentum conservation) |
| `stepDoubling` | Adaptive RK4 (`atol=rtol=1e-7`) | $< 10^{-5}$ | $< 10^{-5}$ |
| `dopri45` | Adaptive Dormand–Prince 5(4) (`atol=rtol=1e-7`) | $< 10^{-6}$ | $< 10^{-6}$ |

Additional baseline regression checks enforced in Phase 1:
- **Reset & Repeatability:** Resetting restores exact initial state, `simTime = 0`, `simAccum = 0`, energy, momentum, and angular momentum; re-running produces bit-identical states.
- **Preset-Switch Runtime Validity:** All 8 presets in `PRESETS` initialize with positive finite masses, valid `softeningSq >= 0`, finite energy/accelerations, and advance multiple steps without `NaN`/`Infinity`.
- **Singularity & Non-Finite Guarding:** Unsoftened overlap yields `terminationReason: 'singularity'`; NaN inputs yield `terminationReason: 'non_finite'`.
- **Export Round-Trip & Sanitization:** `buildExperimentJSON` / `parseAndValidateExperimentJSON` preserve numeric values and neutralize spreadsheet formulas while preserving negative telemetry numbers.

---

## 3. Required Metrics for Future Phases

### 3.1 Phase 2 — Neural Surrogate & PINN Comparisons
Always evaluate against:
- **Baseline 0:** Persistence / constant-velocity extrapolation.
- **Classical Truth:** `yoshida4` or `dopri45` with exact wall-clock timing and force evaluation count.

Report:
- **Short-horizon** (e.g., $\le 0.5\,t_\lambda$ or $\le 0.5\,T$): position RMSE, velocity RMSE, max error, relative energy drift `max |ΔE|/|E₀|`, momentum drift, angular momentum drift.
- **Long-horizon / Chaotic:** **Do not** claim pointwise prediction beyond a few Lyapunov times. Report outcome classification metrics (precision/recall/F1/AUROC on escape/collision/close-encounter), calibration (ECE / Brier score), and distribution metrics.
- **Generalization:** In-distribution `test` vs. held-out `ood` regime reported separately.
- **Efficiency:** Inference latency vs. direct `rk4`/`yoshida4` CPU step time.

### 3.2 Phase 3 — Chaos & Instability Maps
- Cross-check variational-equation Benettin MLE (`src/physics/variational.js`) against timestep refinement and twin-trajectory perturbations with explicit `LStar`/`TStar` scales.
- Distinguish `converged` heuristic (`renormCount >= 10`) from finite-time estimates, `unclassified`, and `numerical_failure`.

### 3.3 Phase 5 — Quantum Research Lab
- Label all browser/CPU runs **`quantum-circuit-simulation`** (never hardware execution).
- Compare any quantum-kernel classifier against strong classical baselines (logistic regression, RBF-SVM, small MLP) on the **exact same grouped split** with identical feature preprocessing and total compute accounting.
- Include shot-noise sweeps and barren-plateau / depth caveats.

---

## 4. Reproducibility Checklist
- [ ] Dataset generated from tagged/recorded commit with `createdAt` fixed if byte-identity is asserted.
- [ ] SHA-256 checksum verified via `validateDatasetJSON({ verifyChecksum: true })`.
- [ ] Zero split leakage verified via `assertNoSplitLeakage()` (`disjoint` mode).
- [ ] Dataset card (`SAMPLE_DATASET_CARD.md` or equivalent) states limitations and non-claims.
- [ ] `npm test` (including `test:dataset`) and `npm run build` pass with exit code 0.
