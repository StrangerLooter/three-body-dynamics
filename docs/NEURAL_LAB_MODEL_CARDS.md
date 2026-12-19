# Neural Network Lab — Phase 2 Model Cards

**Report Artifact:** [`docs/benchmarks/phase2-neural-baseline.json`](benchmarks/phase2-neural-baseline.json) (`schemaVersion: 1.0.0`)  
**Dataset:** `tbd-sample-reference-v1` ([`docs/datasets/sample-three-body-v1.json`](datasets/sample-three-body-v1.json))  
- **Canonical JSON SHA-256:** `23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b`  
- **Raw UTF-8 File SHA-256:** `9e7c9dde7c2fb7a97e7b59f975e91bd39177f16f5e691b880e1091089d09c539`  
**Environment:** Python `3.13.15`, NumPy `2.5.3`, Windows-11-10.0.26300-SP0 (CPU only, no `torch`/`jax`, no `pickle`)  
**Softening Convention:** `plummer_epsilon_squared` (`softeningSq` = $\varepsilon^2$, `softeningLength` = $\varepsilon$)

> **Scientific Integrity Notice**  
> These baselines are a **pipeline-validation benchmark** evaluated on the tiny 8-trajectory Phase 1 fixture (`4` completed train, `1` val, `1` test, `1` completed OOD `chaotic_scattering`, `1` excluded `singularity` failure fixture `singularity_demo_s999`).  
> - **Does ML replace the classical solver?** **No.**  
> - **Is generalization proven?** **No.**  
> - **Are conservation laws guaranteed by ML?** **No.**

---

## Summary Comparison (Nondimensionalized by per-trajectory $L^*, V^* = L^*/T^*$)

| Model ID | Method Label | Params | Test Pos RMSE | Test Vel RMSE | OOD Pos RMSE | OOD Vel RMSE | Test Max $|\Delta E|$ | OOD Max $|\Delta E|$ | Test Max $|\Delta L|$ |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `classical-rk4-ref` | `reference-numerical` | 0 | `1.451e-11` | `2.609e-11` | `4.683e-05` | `1.258e-03` | `4.519e-14` | `4.408e-02` | `5.995e-14` |
| `constant-velocity-v1` | `reference-numerical` | 0 | `1.666e-03` | `1.924e-02` | `3.301e-02` | `3.588e-01` | `4.978e-03` | `8.307e+00` | `1.332e-15`\* |
| `persistence-v1` | `reference-numerical` | 0 | `4.386e-02` | `1.924e-02` | `9.647e-02` | `3.588e-01` | `1.110e-15`\* | `5.000e-06`\* | `1.332e-15`\* |
| `ridge-transition-v1` | `ml-prediction` | 360 | `5.848e-02` | `1.187e-01` | `2.243e+00` | `1.357e+01` | `8.222e-01` | `1.133e+04` | `7.263e-01` |
| `windowed-seq-mlp-v1` | `ml-prediction` | 3,442 | `3.690e-02` | `2.438e-01` | `8.722e-02` | `3.618e-01` | `4.250e-01` | `3.924e+00` | `1.850e+00` |

\* `persistence-v1` trivially leaves state unchanged, and `constant-velocity-v1` moves along straight lines ($\mathbf{v} \times \mathbf{v} = \mathbf{0}$), so low $|\Delta L|$ (and for persistence, low $|\Delta E|$) do **not** indicate gravitational accuracy.

*Notable numerical diagnostic on `classical-rk4-ref`:* On `chaos_dopri45_s909` (OOD close encounter reaching $d_{\min} \approx 0.1458$ at $t=1.0$), fixed-substep RK4 (`maxSubstep = 0.01`) records `energyDriftMax = 0.044`, whereas the reference adaptive `dopri45` trajectory maintained `maxAbsRelEnergyError = 3.21e-6`. This directly motivates Phase 4 (close-encounter detection & adaptive step control).

---

## Card 1: Classical RK4 Reference Solver (`classical-rk4-ref`)
- **Version:** `1.0.0`
- **Method Label:** `reference-numerical` (`isReferenceSolver: true`)
- **Architecture:** Fixed-substep 4th-order Runge-Kutta (`maxSubstep = min(dt, 0.01)`) over softened Newtonian gravity (`softeningSq` $= \varepsilon^2$).
- **Task:** One-step & short-horizon (`H = 3`) authoritative baseline.
- **Training:** None (0 trainable parameters).
- **Strengths:** Machine-precision agreement with sample dataset on smooth regimes (`lagrangeTriangle` test posRMSE `1.45e-11`, `max|ΔE| = 4.52e-14`).
- **Known Failure Modes:** Fixed substep loses energy accuracy during close encounters compared to adaptive DOPRI45; throws `ZeroDivisionError` on exact overlap with `softeningSq = 0`.
- **Intended Use:** Trusted ground-truth comparator against learned ML models.
- **Prohibited Use:** Do not assume fixed-step RK4 is symplectic over very long horizons without step-size convergence checks.

---

## Card 2: Constant-Velocity Kinematic Baseline (`constant-velocity-v1`)
- **Version:** `1.0.0`
- **Method Label:** `reference-numerical` (`isReferenceSolver: false`)
- **Architecture:** Zero-acceleration extrapolation $\mathbf{r}_{t+\Delta t} = \mathbf{r}_t + \mathbf{v}_t \Delta t$, $\mathbf{v}_{t+\Delta t} = \mathbf{v}_t$.
- **Strengths:** Strong zero-parameter lower bound that both current ML baselines fail to beat on held-out `test` and `ood` position RMSE.
- **Limitations:** Ignores gravitational attraction entirely; energy diverges rapidly (`OOD max|ΔE| = 8.31`).

---

## Card 3: Naive Persistence Baseline (`persistence-v1`)
- **Version:** `1.0.0`
- **Method Label:** `reference-numerical` (`isReferenceSolver: false`)
- **Architecture:** Identity mapping $\mathbf{s}_{t+\Delta t} = \mathbf{s}_t$.
- **Intended Use:** Sanity floor ensuring ML models actually learn non-zero dynamics beyond copying the previous frame.

---

## Card 4: Ridge Linear State-Transition (`ridge-transition-v1`)
- **Version:** `1.0.0`
- **Method Label:** `ml-prediction` (`isReferenceSolver: false`)
- **Architecture:** Closed-form L2-regularized linear regression solving $(X_b^\top X_b + \alpha P) W = X_b^\top Y_{\Delta}$ on training-split-standardized `[state_t (18), dt (1)]` $\rightarrow$ `Δstate (18)`.
- **Hyperparameters:** `alpha = 1.0`, `seed = 42` (intercept unpenalized).
- **Parameters / Size:** `360` float64 parameters (`9,540` bytes JSON; zero `pickle`).
- **Training Split:** 62 windows from 4 completed `train` trajectories (`periodic_choreography`, `hierarchical_triple`, `cr3bp`).
- **Evaluation Splits:** Disjoint grouped split (`familyId`, `regimeId`, `seed`); `val`: `astronomical_subset` (8 windows), `test`: `central_configuration` (18 windows), `ood`: `chaotic_scattering` (13 windows). `singularity_demo_s999` explicitly excluded and reported.
- **Known Failure Modes:** Catastrophic OOD blow-up (`ood posRMSE = 2.243`, `ood max|ΔE| = 1.133e+4`). Gravitational $1/r^2$ dynamics are strongly nonlinear and cannot be represented by a single global linear operator across heterogeneous mass/energy regimes.
- **Intended Use:** Linear baseline diagnostic & pipeline verification.
- **Prohibited Use:** Never deploy for simulation integration, orbital forecasting, or stability decisions.

---

## Card 5: Windowed Sequence MLP (`windowed-seq-mlp-v1`)
- **Version:** `1.0.0`
- **Method Label:** `ml-prediction` (`isReferenceSolver: false`)
- **Architecture:** Two-hidden-layer `tanh` MLP (`in=55` for `W=3` states + `dt`, `h1=32`, `h2=32`, `out=18` residual `Δstate`), pure NumPy with analytical backpropagation, Adam optimizer, gradient clipping (`max_grad_norm = 5.0`), and explicit L2 weight decay.
- **Hyperparameters:** `windowSize = 3`, `hiddenDim = 32`, `epochs = 200`, `learningRate = 0.01`, `l2Reg = 1e-2`, `seed = 42`.
- **Parameters / Size:** `3,442` float64 parameters (`77,617` bytes JSON; zero `pickle`).
- **Training Dynamics:** Pure CPU fit in ~0.5 s; achieves low **in-sample** training error (`train posRMSE = 1.11e-3`, `velRMSE = 3.24e-3`), confirming overfitting against only 62 training windows.
- **Held-Out Metrics:** Beats naive persistence on `test` (`3.69e-2` vs `4.39e-2`) and `ood` (`8.72e-2` vs `9.65e-2`), but **loses badly** to `constant-velocity-v1` and `classical-rk4-ref`, and violates energy (`test max|ΔE| = 0.425`, `ood max|ΔE| = 3.924`) and angular momentum (`test max|ΔL| = 1.850`).
- **Known Failure Modes:** Heavy overfitting on small heterogeneous datasets; no physical inductive bias (no symplectic/Hamiltonian structure, no permutation or rotational equivariance, no explicit masses/$G$/$\varepsilon^2$ conditioning); compounding error under autoregressive rollout.
- **Intended Use:** Reproducible Phase 2 sequence-model baseline and UI comparison fixture (Phase 7 lazy integration).
- **Prohibited Use:** Never present predictions as exact numerical solutions, never replace the classical solver, and never claim long-horizon chaotic accuracy.

---

## Reproduction Commands
```bash
cd scientific
python -m pytest -v
python -m tbd_scientific.run_baseline
```
