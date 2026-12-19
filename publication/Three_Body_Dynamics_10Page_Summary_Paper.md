# A Reproducible Web-Based Three-Body Dynamics Laboratory: Newtonian Simulation, Numerical Validation, and Governed AI-Assisted Interaction

**Ram Vishwakarma** (Project Creator & Lead Developer) — B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal, Madhya Pradesh, India.  
**Academic Supervision:** Dr. Benoy Kumar Sinha, Professor, Department of Physics & Electronics, IEHE Bhopal *(supervisor acknowledgement vs. co-authorship pending explicit confirmation)*.  
**Snapshot:** `https://github.com/StrangerLooter/three-body-dynamics` @ `1a7caff` (`main`) | **Date:** December 20, 2026 | **Edition:** v2 Preprint Draft (Not Peer-Reviewed)

> **Abstract.** *Three-Body Dynamics* is a browser-based computational-physics laboratory that simulates classical Newtonian three-body gravitation with optional Plummer softening (`softeningSq = eps^2`), integrates motion in a dedicated Web Worker using six pure-function schemes (Euler, Velocity Verlet, RK4, Yoshida4, step-doubling, DOPRI45), and pairs interactive 3D visualization with real-time conservation diagnostics, CR3BP/Lagrange analysis, variational Lyapunov estimation, SHA-256 deterministic datasets, and a governed 70-tool AI/voice layer (Project JARVIS). On analytical circular Kepler refinement (`T = 0.8`), observed convergence orders match theory (`0.964` Euler, `2.000` Verlet, `4.025` RK4, `4.000` Yoshida4), with symplectic defects near `1e-11` for Verlet/Yoshida4 vs. `1.4e-5` for RK4. Equivalent dimensional (`Msun, AU, yr`) and nondimensional (`G = 1`) Sun–Earth–Jupiter propagations agree to `3.00e-15 AU` over 50 Yoshida4 steps. At commit `1a7caff`, `22/22` Node suites, `15/15` Python `pytest` checks, and `12/12` Playwright E2E tests passed, and lazy loading reduced `ChatPanel-*.js` by `40.80 kB` raw while keeping `/` at `57.69 kB`. Exploratory extensions are reported honestly: pure-NumPy ML baselines lose to `constant-velocity-v1` and `classical-rk4-ref`; the heuristic adaptive-step seeder records `speedupMeasured: false`; the classical 1–4 qubit quantum demo claims zero quantum advantage; and JARVIS synthetic dispatch (`0.2771 ms/cmd`) does not measure spoken microphone latency.

**Keywords:** three-body problem; Newtonian gravity; symplectic integrators; numerical validation; work–precision; chaos diagnostics; reproducible scientific software.

---

## 1. Introduction & Related Software

The general classical three-body problem admits no closed-form elementary solution and exhibits sensitive dependence on initial conditions and close-encounter singularities (Poincaré, 1890; Valtonen & Karttunen, 2006). Unlike many visual WebGL demos that hide timesteps or conflate potential reliefs with General Relativistic curvature, *Three-Body Dynamics* pairs browser-native interactivity with explicit numerical diagnostics and transparent model boundaries.

| Software | Runtime | Integrators | Strengths & Honest Trade-Off |
|---|---|---|---|
| **REBOUND** (Rein & Liu, 2012) | C / Python | IAS15, WHFast, Mercurius | Research gold standard; requires local setup |
| **SciPy `solve_ivp`** | Python | RK45, DOP853, Radau | Mature ODEs; no 3D N-body UI or symplectic composition |
| **Typical WebGL Demos** | Browser | Euler / unverified RK4 | Visually appealing; often omit `dt`, invariants & scope |
| **Three-Body Dynamics (v2)** | Browser + tests | Euler, Verlet, RK4, Yoshida4, SD, DOPRI45 | Zero-install UI, invariants, Validation Lab, JARVIS; **not** a REBOUND replacement |

## 2. Physical Model, Hamiltonian & CR3BP Validity

The physics core (`src/physics/gravity.js`, `conservation.js`) models three point masses with optional Plummer softening (`softeningSq` $= \varepsilon^2$, never confused with $\varepsilon$):

$$ \ddot{\mathbf{r}}_i = G \sum_{j \neq i} m_j \frac{\mathbf{r}_j - \mathbf{r}_i}{\left(|\mathbf{r}_j - \mathbf{r}_i|^2 + \varepsilon^2\right)^{3/2}} || (1) $$

$$ H(\mathbf{q}, \mathbf{p}) = \sum_{i=1}^{3} \frac{|\mathbf{p}_i|^2}{2m_i} - G \sum_{1 \le i < j \le 3} \frac{m_i m_j}{\sqrt{|\mathbf{q}_j - \mathbf{q}_i|^2 + \varepsilon^2}}, \qquad \delta E(t) = \frac{|E(t) - E(0)|}{\max(|E(0)|,\, E_{\mathrm{scale}})} || (2) $$

![Figure 1: Analytical Plummer softening comparison: (a) force magnitude (log scale) and (b) potential profile for eps in {0, 0.05, 0.15, 0.30}.](figures/fig01_plummer_softening.png)

In the CR3BP rotating barycentric frame ($\mu = m_2/(m_1+m_2)$), the Jacobi constant $C_J = 2\Omega(x,y,z) - (\dot{x}^2 + \dot{y}^2 + \dot{z}^2)$ is conserved only when primaries orbit circularly and $m_3 \ll m_1 + m_2$; otherwise the UI labels `JACOBI C_J (EST.)`. Linear stability of $L_4, L_5$ requires $\mu < \mu_{\mathrm{Routh}} = \frac{1}{2}(1 - \sqrt{23/27}) \approx 0.03852$. SpaceGrid visualizes bounded scalar Newtonian potential relief (not GR curvature), and Web Audio is procedural telemetry sonification (not gravitational waves).

![Figure 2: CR3BP effective potential contours Omega(x, y) at mu = 0.20 with primaries m1, m2, exact L4/L5, and Newton-solved L1-L3.](figures/fig04_cr3bp_potential.png)

## 3. Numerical Integration & Variational Equations

All six integrators in `src/physics/integrators.js` are pure functions: Forward Euler (1), Velocity Verlet (2, symplectic), Classical RK4 (4), Yoshida4 (4, symplectic with $w_1 = (2 - 2^{1/3})^{-1} \approx 1.3512$, $w_0 = -2^{1/3}w_1 \approx -1.7024$), adaptive RK4 step-doubling, and Dormand–Prince 5(4) (`stepDOPRI45`). Fixed-step symplecticity is audited via $\|D\Phi_h^\top \mathbf{J} D\Phi_h - \mathbf{J}\|_F$. Adaptive stepping accepts when $\mathrm{err}_w < 1$ but generically breaks symplecticity.

$$ D\mathbf{f}(\mathbf{q}) = \left(q^2 + \varepsilon^2\right)^{-3/2}\mathbf{I}_3 - 3\left(q^2 + \varepsilon^2\right)^{-5/2}\mathbf{q}\mathbf{q}^\top, \qquad \lambda_{\mathrm{FT}}(T) = \frac{1}{T}\sum_{k=1}^{K} \ln\!\left(\frac{d_k}{d_0}\right) || (3) $$

![Figure 3: (a) Chenciner-Montgomery Figure-Eight choreography (T approx 6.3259) integrated via Yoshida4 (dt = 0.005). (b) Bounded relative energy error.](figures/fig02_figure_eight.png)

![Figure 4: Unrenormalized twin-trajectory divergence (d0 = 1e-8) comparing Figure-Eight vs. a perturbed equal-mass triple.](figures/fig10_chaos_divergence.png)

## 4. Verification, Convergence & Work–Precision Results

Convergence order $p$ is computed across $h, h/2, h/4, h/8$ on the circular Kepler two-body orbit ($T = 0.8$):

$$ p \approx \log_2\!\left(\frac{|Q(h) - Q(h/2)|}{|Q(h/2) - Q(h/4)|}\right) || (4) $$

| Check / Integrator | Expected / Tolerance | Measured Result (`1a7caff`) | Status |
|---|---|---|---|
| Euler / Verlet / RK4 / Yoshida4 | $p = 1, 2, 4, 4$ | `0.964 / 2.000 / 4.025 / 4.000` | Verified |
| Symplectic defect (V, Y4 vs RK4) | Near machine / small | `~1e-11` vs `1.4e-5` | Verified |
| Unit scaling (`AU/Msun/yr` vs `G=1`) | Short-interval match | `3.00e-15 AU` (50 steps) | Verified |
| Variational Jacobian vs central FD | `< 1e-8` | `< 1e-8` | Verified |
| Poincaré cubic Hermite refinement | $O(\Delta t^4)$ | `1.60e-3 (0.08) -> 1.00e-4 (0.02)` | Verified |
| Close-encounter DOPRI45 vs RK4 | Lower `max ΔE` | `6.64e-6` vs `4.41e-2` (~6,600x) | Verified |
| **REBOUND cross-validation** | External C/Python | Not installed in runtime | **Gap** |

![Figure 5: Circular Kepler verification: (a) log-log convergence order (T = 0.8) and (b) relative energy error over approx 9.5 orbits (dt = 0.05).](figures/fig03_convergence_and_energy.png)

![Figure 6: Work-precision diagram comparing global position error vs. effective RHS force evaluations on 1 circular Kepler orbit (T = 2 pi).](figures/fig09_work_precision.png)

The `solarSystemJPL` preset (`Sun–Jupiter–Mars`) initializes from a NASA/JPL DE441 snapshot at `J2000.0` (Park et al., 2021) and represents only a **three-body subset**, not a full Solar System ephemeris.

## 5. Architecture, Datasets & Exploratory Modules

Public routes (`/`, `/learn/*`, `/science`, `/guide`) remain free of `three`, `katex`, and `.glb` preloads; `App.jsx` is lazy-loaded on `/app`, and Web Workers isolate physics, dataset generation, and optional Kokoro-82M TTS. Server-side `api/chat.js` keeps `GROQ_API_KEY` out of client bundles.

![Figure 7: System architecture and governance boundaries at commit 1a7caff.](figures/fig08_architecture_diagram.png)

**ML Baselines (`tbd-sample-reference-v1`, SHA-256 `23d27dc5...1672b`):** On 8 deterministic trajectories (`4` train, `1` val, `1` test, `1` OOD, `1` preserved singularity fixture), neither pure-NumPy model beats `constant-velocity-v1` or `classical-rk4-ref` on held-out/OOD position RMSE, and the heuristic adaptive-step seeder records `speedupMeasured: false`.

| Model ID | Params | Test Pos RMSE | OOD Pos RMSE | Test Max ΔE | OOD Max ΔE |
|---|---:|---:|---:|---:|---:|
| `classical-rk4-ref` | 0 | `1.451e-11` | `4.683e-05` | `4.519e-14` | `4.408e-02` |
| `constant-velocity-v1` | 0 | `1.666e-03` | `3.301e-02` | `4.978e-03` | `8.307e+00` |
| `windowed-seq-mlp-v1` | 3,442 | `3.690e-02` | `8.722e-02` | `4.250e-01` | `3.924e+00` |
| `ridge-transition-v1` | 360 | `5.848e-02` | `2.243e+00` | `8.222e-01` | `1.133e+04` |

![Figure 8: Phase 2 pure-NumPy ML baselines vs. classical reference solvers (log-scale position RMSE).](figures/fig05_ml_baselines.png)

**Classical Quantum Demo (`src/features/quantum-lab/`):** Noise-free CPU statevector simulator (1–4 qubits) implementing a 2–3 qubit QAOA-inspired demo ($U_C(\gamma) = e^{-i\gamma C}$ compiled to `{RZ, CNOT}`): 2q optimal `'10'` prob `0.445` (`25` evals vs. `4` classical exhaustive); 3q `'101'` prob `0.086` (`25` evals vs. `8`). Flags `hardwareExecuted: false` and `quantumAdvantageClaimed: false`.

![Figure 9: Classical CPU QAOA-inspired toy demo vs. uniform random and exact classical exhaustive search.](figures/fig06_quantum_qaoa.png)

## 6. Project JARVIS & Master Prompt XIX Optimization

Project JARVIS (`src/features/agent-control/`) governs **70 allowlisted in-app tools** and **6 workflows** (not OS control). Master Prompt XIX (`1a7caff`) fixed TTS playback completion races (`D-1`), added `voiceEpoch` guards (`D-2`), single-flight/FIFO/timeout hardening in `ttsWorker.js` (`D-3`), and lazy-loaded four research tools (`D-5`):

| Metric | Phase 0 (`c6f8b6a`) | Post-MP XIX (`1a7caff`) | Delta |
|---|---:|---:|---|
| `npm test` / `pytest` / Playwright E2E | `21/21` / `15/15` / — | `22/22` / `15/15` / `12/12` (`26 s`) | Clean |
| Synthetic fast-path dispatch (600 calls) | `0.3244 ms/cmd` | `0.2771 ms/cmd` | `-0.0473 ms/cmd` |
| Entry `/` (`index-*.js`) / Lazy `ChatPanel` | `57.69 kB` / `465.42 kB` | `57.69 kB` / `424.62 kB` | **`-40.80 kB` raw** |
| Vite production build duration | `25.98 s` | `15.44 s` | `-10.54 s` |

![Figure 10: Master Prompt XIX optimization results: (a) entry / isolation vs. -40.80 kB lazy ChatPanel reduction; (b) synthetic dispatch latency and build time.](figures/fig07_bundle_and_jarvis.png)

*Caveat:* Browser `SpeechRecognition` may use vendor cloud services. `0.2771 ms/cmd` and `p50=0.21 ms / p95=0.7 ms` measure synthetic/mock dispatch — not live microphone acoustics, Indian-English STT WER, or Kokoro-82M WASM download time (`21.6 MB`).

## 7. Limitations, Availability & Conclusion

**Limitations:** Newtonian gravity only (no GR, tides, radiation, or mergers); REBOUND cross-validation unexecuted; small 8-trajectory ML fixture; classical 1–4 qubit quantum demo with zero advantage; unmeasured real-mic audio hardware; no `LICENSE` file present at `1a7caff`; and pending `AGENTS.md` §3 vs. `vercel.json` `'wasm-unsafe-eval'` CSP review.

**Conclusion & Future Work:** At commit `1a7caff`, *Three-Body Dynamics* provides a verified, reproducible browser-based three-body laboratory with explicit invariants and honest exploratory baselines. Next steps are offline REBOUND cross-validation, expanding `tbd-sample-reference-v1`, real-microphone STT/TTS benchmarking, licensing/CSP decisions, and completing [AUTHOR_METADATA_TO_CONFIRM.md](AUTHOR_METADATA_TO_CONFIRM.md).

**Availability & AI Disclosure:** Snapshot `1a7caff` at `https://github.com/StrangerLooter/three-body-dynamics` (demo: `https://three-body-dynamics.vercel.app/`). Companion `.tex`, BibTeX, figures, and CSV/JSON matrices reside under `publication/`. AI assistants helped audit files, script plots, and format text under human direction; AI is not listed as an author.

## References

1. Benettin, G., et al. (1980). *Meccanica*, 15, 9–30. 2. Chenciner, A., & Montgomery, R. (2000). *Ann. Math.*, 152(3), 881–901. 3. Dormand, J. R., & Prince, P. J. (1980). *J. Comput. Appl. Math.*, 6(1), 19–26. 4. Farhi, E., et al. (2014). *arXiv:1411.4028*. 5. Hairer, E., Lubich, C., & Wanner, G. (2006). *Geometric Numerical Integration*. Springer. 6. Harris, C. R., et al. (2020). *Nature*, 585, 357–362. 7. Hunter, J. D. (2007). *Comput. Sci. Eng.*, 9(3), 90–95. 8. Murray, C. D., & Dermott, S. F. (1999). *Solar System Dynamics*. Cambridge. 9. Park, R. S., et al. (2021). *AJ*, 161(3), 105. 10. Plummer, H. C. (1911). *MNRAS*, 71, 460–470. 11. Poincaré, H. (1890). *Acta Math.*, 13, 1–270. 12. Rein, H., & Liu, S.-F. (2012). *A&A*, 537, A128. 13. Valtonen, M., & Karttunen, H. (2006). *The Three-Body Problem*. Cambridge. 14. Verlet, L. (1967). *Phys. Rev.*, 159(1), 98–103. 15. Yoshida, H. (1990). *Phys. Lett. A*, 150(5–7), 262–268.
