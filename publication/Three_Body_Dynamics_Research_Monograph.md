# Front Matter

## Abstract

Three-Body Dynamics is a browser-based computational-physics laboratory developed as an academic project at the Institute for Excellence in Higher Education (IEHE), Bhopal. The platform simulates classical Newtonian point-mass three-body gravitational dynamics with optional Plummer softening (`softeningSq = eps^2`), integrates the equations of motion inside a dedicated Web Worker using six numerical schemes (Forward Euler, Velocity Verlet, Classical RK4, Yoshida fourth-order composition, adaptive RK4 step-doubling, and embedded Dormand–Prince RK45 with cubic Hermite dense output), and visualizes trajectories alongside bounded scalar potential relief, phase-space projections, Poincaré sections, and real-time conservation diagnostics. This second-edition monograph (v2) upgrades all mathematical derivations to true Computer Modern LaTeX typesetting, adds a related-software comparison, a verification-and-validation (V&V) traceability matrix, work–precision and twin-trajectory divergence analyses, and software citations at repository snapshot commit `1a7caff` (`main`).

On analytical two-body circular Kepler refinement (`T = 0.8`), observed convergence orders match theory: `0.964` (Euler), `2.000` (Velocity Verlet), `4.025` (RK4), and `4.000` (Yoshida4), with fixed-step symplectic defects near `1e-11` for Verlet and Yoshida4 compared to `1.4e-5` for RK4. Nondimensional (`G = 1`) and astronomical (`Msun, AU, yr`) propagations of Sun–Earth–Jupiter agree to `3.00e-15 AU` over 50 Yoshida4 steps. Across the full automated pipeline at commit `1a7caff`, `22/22` Node test suites, `15/15` Python `pytest` checks, and `12/12` headless Playwright end-to-end tests passed, and the production Vite bundle built in `15.44 s` while keeping the entry landing chunk at `57.69 kB` (`17.79 kB` gzip).

Exploratory modules are strictly scoped and honestly benchmarked: a deterministic 8-trajectory dataset (`tbd-sample-reference-v1`, SHA-256 `23d27dc5...1672b`) supports pure-NumPy ML baselines (Ridge and Windowed MLP) that do not beat `constant-velocity-v1` or `classical-rk4-ref` on held-out/OOD position RMSE; a heuristic adaptive-step seeder records `speedupMeasured: false`; a classical 1–4 qubit statevector module demonstrates QAOA-inspired mechanics with zero quantum hardware and zero quantum advantage; and Project JARVIS exposes 70 allowlisted in-app tools (`0.2771 ms/cmd` synthetic fast-path dispatch), noting that live microphone acoustics and Indian-English STT accuracy remain unmeasured. Principal limitations include the absence of General Relativity, unexecuted external REBOUND cross-validation, a missing `LICENSE` file, and a pending CSP policy review for local Kokoro-82M WebAssembly TTS.

**Keywords:** three-body problem; Newtonian gravitation; symplectic integration; numerical validation; chaotic dynamics; reproducible scientific software; Web Worker simulation; AI-assisted scientific interaction.

---

## Document Control & Attribution

| Field | Value |
|---|---|
| Edition | Second Edition (v2) — Computer Modern LaTeX Equations + Expanded V&V & Work–Precision |
| Author | **Ram Vishwakarma**, B.Sc. Physics Student, IEHE Bhopal (`src/config/creatorProfile.js`) |
| Academic Supervision | **Dr. Benoy Kumar Sinha**, Professor, Department of Physics & Electronics, IEHE Bhopal |
| Repository Snapshot | `https://github.com/StrangerLooter/three-body-dynamics` @ `1a7caff` (`main`) |
| Snapshot Date | December 20, 2026 |
| Live URL | `https://three-body-dynamics.vercel.app/` (interactive simulator at `/app`) |
| License Status | No `LICENSE` file present at commit `1a7caff` (do not claim OSI open-source status) |
| Document Status | Draft Technical Monograph — Prepared for Human Author Review (Not Peer-Reviewed) |

> **AI-Tool Assistance Disclosure:** AI coding and drafting assistants were used under human direction to audit repository files, script reproducible Matplotlib plots, and format this manuscript and its companion LaTeX/KaTeX/PDF editions. All physical equations, numerical results, source citations, and claims remain strictly bounded by repository evidence at commit `1a7caff` and require final human verification and sign-off before scholarly dissemination. No AI system is listed as an author.

---

## State of the Field & Related Software

Following computational-physics software-paper conventions (e.g., JOSS), Table FM-1 compares *Three-Body Dynamics* realistically against established tools without claiming superiority over research-grade C/Python engines.

| Software | Runtime & Install | Core Focus | Integrators | Strengths & Explicit Trade-Off |
|---|---|---|---|---|
| **REBOUND** (Rein & Liu, 2012) | C / Python (`pip`) | Research N-body & collisional dynamics | IAS15, WHFast, Mercurius, Leapfrog | Gold-standard speed/accuracy; requires local Python/C setup, not zero-install WebGL |
| **SciPy `solve_ivp`** | Python (`pip`) | General-purpose ODEs | RK45, DOP853, Radau, BDF | Mature adaptive solvers; no built-in 3D N-body UI or symplectic composition |
| **Astropy / JPL Horizons** | Python / Web API | Astronomical coordinates & ephemerides | Ephemeris lookup (not ODE engine) | Authoritative observational frames; not an interactive three-body integrator |
| **Typical WebGL Orbit Demos** | Browser | Visual storytelling | Euler or unverified RK4 | Attractive visuals; often hide `dt`, omit invariants, or conflate GR curvature |
| **Three-Body Dynamics (this work)** | Browser (zero install) + Node/Python tests | Educational & reproducible 3-body lab | Euler, Verlet, RK4, Yoshida4, step-doubling, DOPRI45 | Transparent softening, live invariants, Validation Lab, Web Worker, governed AI/voice; **not** a replacement for REBOUND or DE441 |

\pagebreak

# Chapter 1 — Introduction and Research Objectives

The classical gravitational three-body problem asks for the time evolution of three point masses interacting mutually via Newton's law of universal gravitation. Unlike the two-body Kepler problem, which is completely integrable and admits closed-form conic-section trajectories, the general three-body problem exhibits sensitive dependence on initial conditions, close-encounter singularities, mixed regular and chaotic phase-space structures, and no general closed-form elementary solution for arbitrary initial data (Valtonen & Karttunen, 2006; Poincaré, 1890).

The concrete engineering and scientific objectives of *Three-Body Dynamics* are:

1. **Physical transparency:** Implement Newtonian point-mass gravity with explicit, consistently threaded Plummer softening (`softeningSq` $= \varepsilon^2$) across forces, potentials, energy diagnostics, and variational equations.
2. **Numerical rigor:** Provide fixed-step non-symplectic, fixed-step symplectic, and adaptive error-controlled integrators verified via timestep refinement, work–precision analysis, reversibility, and symplectic-defect tests.
3. **Model validity boundaries:** Treat the Circular Restricted Three-Body Problem (CR3BP), the JPL DE441 3-body subset, finite-time Lyapunov estimates, and exploratory ML/quantum modules with explicit applicability labels.
4. **Reproducible workflows:** Offload integration to a Web Worker, expose a versioned experiment dataset schema with SHA-256 checksums, and maintain automated regression tests across Node.js, Python, and headless Chromium.
5. **Governed interactive control:** Pair the simulator with an allowlisted, policy-checked AI/voice layer (Project JARVIS) that cannot bypass numerical invariants or safety confirmations.

**Explicit Exclusions:** This work does **not** implement General Relativity (post-Newtonian corrections, Einstein field equations, gravitational waves), tidal deformation, radiation pressure, physical merger/fragmentation physics, full Solar System ephemeris propagation, cloud-scale neural surrogate training, or physical quantum hardware execution.

# Chapter 2 — Historical and Literature Context

The mathematical foundations span three centuries. Euler (1767) and Lagrange (1772) discovered the collinear ($L_1, L_2, L_3$) and equilateral ($L_4, L_5$) relative equilibria; in the CR3BP, Murray and Dermott (1999) document the Routh linear stability threshold for $L_4, L_5$. Poincaré (1890) proved the non-existence of additional uniform integrals and introduced Poincaré surface-of-section maps. Chenciner and Montgomery (2000) proved the existence of the equal-mass Figure-Eight choreography ($T \approx 6.3259$).

For numerical integration, Verlet (1967) established the second-order symplectic leapfrog scheme, Yoshida (1990) derived fourth-order symmetric symplectic compositions, Hairer, Lubich, and Wanner (2006) formalized backward error analysis for modified Hamiltonians, and Dormand and Prince (1980) introduced the embedded 5(4) adaptive pair (DOPRI45). Plummer (1911) introduced softened gravitational potentials (Aarseth, 2003), Benettin et al. (1980) established tangent-space renormalization for Lyapunov estimation, Park et al. (2021) documented JPL DE440/DE441, Rein and Liu (2012) built REBOUND, and Farhi et al. (2014) proposed QAOA.

\pagebreak

# Chapter 3 — Physical and Mathematical Model

## 3.1 Newtonian Equations, Hamiltonian, and Plummer Softening

The authoritative physics core resides in `src/physics/gravity.js` and `src/physics/conservation.js`. For three bodies $i \in \{1, 2, 3\}$ with positions $\mathbf{r}_i$, velocities $\mathbf{v}_i$, masses $m_i$, and squared Plummer softening parameter $\varepsilon^2$ (`softeningSq`), the equations of motion are:

$$ \ddot{\mathbf{r}}_i = G \sum_{j \neq i} m_j \frac{\mathbf{r}_j - \mathbf{r}_i}{\left(|\mathbf{r}_j - \mathbf{r}_i|^2 + \varepsilon^2\right)^{3/2}} || (3.1) $$

Letting $\mathbf{q}_i = \mathbf{r}_i$ and canonical momenta $\mathbf{p}_i = m_i \mathbf{v}_i$, the system is generated by the softened Hamiltonian:

$$ H(\mathbf{q}, \mathbf{p}) = \sum_{i=1}^{3} \frac{|\mathbf{p}_i|^2}{2m_i} - G \sum_{1 \le i < j \le 3} \frac{m_i m_j}{\sqrt{|\mathbf{q}_j - \mathbf{q}_i|^2 + \varepsilon^2}} || (3.2) $$

Hamilton's canonical equations yield $\dot{\mathbf{q}}_i = \partial H / \partial \mathbf{p}_i$ and $\dot{\mathbf{p}}_i = -\partial H / \partial \mathbf{q}_i$. A critical invariant distinguishes the softening length $\varepsilon$ from `softeningSq` $= \varepsilon^2$. Every force, potential, energy, and variational routine receives `softeningSq` explicitly; when $\varepsilon^2 = 0$, exact overlap triggers `PhysicsSingularityError`.

![Figure 1: Analytical Plummer softening comparison showing (a) force magnitude on a logarithmic scale and (b) potential energy profile for eps in {0, 0.05, 0.15, 0.30}.](figures/fig01_plummer_softening.png)

## 3.2 Conserved Quantities and Guarded Error Diagnostics

In an isolated system with constant $\varepsilon^2$, total linear momentum, angular momentum, and center-of-mass velocity are conserved analytically alongside $E = H$:

$$ \mathbf{P} = \sum_{i=1}^{3} m_i \mathbf{v}_i, \qquad \mathbf{L} = \sum_{i=1}^{3} \mathbf{r}_i \times m_i \mathbf{v}_i, \qquad \mathbf{R}_{\mathrm{CM}} = \frac{\sum_{i=1}^{3} m_i \mathbf{r}_i}{\sum_{i=1}^{3} m_i} || (3.3) $$

To prevent division by near-zero initial energy, relative energy error is computed with a guarded scale $E_{\mathrm{scale}}$:

$$ \delta E(t) = \frac{|E(t) - E(0)|}{\max(|E(0)|,\, E_{\mathrm{scale}})} || (3.4) $$

## 3.3 Units and Nondimensionalization

`src/physics/units.js` supports **normalized** ($G = 1$) and **astronomical** ($M_{\mathrm{sun}}, \mathrm{AU}, \mathrm{yr}$, $G = 4\pi^2$) systems. Given characteristic mass $M_*$ and length $L_*$ inferred from actual pairwise distances:

$$ T_* = \sqrt{\frac{L_*^3}{G M_*}}, \qquad V_* = \frac{L_*}{T_*}, \qquad E_* = \frac{G M_*^2}{L_*} || (3.5) $$

## 3.4 Circular Restricted Three-Body Problem (CR3BP)

In the uniformly rotating barycentric frame ($\mu = m_2/(m_1+m_2)$), the normalized effective potential and Coriolis-coupled equations of motion are:

$$ \Omega(x,y,z) = \frac{1}{2}(x^2 + y^2) + \frac{1-\mu}{r_1} + \frac{\mu}{r_2} || (3.6) $$

$$ \ddot{x} - 2\dot{y} = \frac{\partial \Omega}{\partial x}, \qquad \ddot{y} + 2\dot{x} = \frac{\partial \Omega}{\partial y}, \qquad \ddot{z} = \frac{\partial \Omega}{\partial z} || (3.7) $$

The Jacobi constant is strictly conserved only under circular primary motion and negligible test-particle mass ($m_3 \ll m_1 + m_2$):

$$ C_J = 2\Omega(x,y,z) - \left(\dot{x}^2 + \dot{y}^2 + \dot{z}^2\right) || (3.8) $$

Linear stability of the exact equilateral equilibria $L_4, L_5$ requires Routh's criterion:

$$ \mu < \mu_{\mathrm{Routh}} = \frac{1}{2}\left(1 - \sqrt{\frac{23}{27}}\right) \approx 0.03852 || (3.9) $$

![Figure 2: CR3BP effective potential contours Omega(x, y) at mu = 0.20 showing primaries m1 and m2, exact triangular equilibria L4/L5, and Newton-solved collinear equilibria L1-L3.](figures/fig04_cr3bp_potential.png)

\pagebreak

# Chapter 4 — Numerical Integration Methods

All integrators in `src/physics/integrators.js` are pure functions that never mutate input state arrays.

| Method | Function | Order | Fixed-Step Symplectic? | Key Characteristics & Trade-Off |
|---|---|---:|---|---|
| Forward Euler | `stepEuler` | 1 | No | Educational baseline; rapid secular energy drift |
| Velocity Verlet | `stepVelocityVerlet` | 2 | Yes | Time-reversible drift–kick–drift; bounded energy oscillation |
| Classical RK4 | `stepRK4` | 4 | No | High short-term accuracy; slow secular energy drift |
| Yoshida 4 | `stepYoshida4` | 4 | Yes | Symmetric Verlet composition; negative substep $w_0 < 0$ |
| Adaptive Step-Doubling | `stepDoubling` | 4 (5 ctrl) | No | COM-relative 6N RMS error norm; breaks symplecticity |
| Dormand–Prince 5(4) | `stepDOPRI45` | 5 (4 ctrl) | No | 7-stage FSAL embedded pair; $C^1$ cubic Hermite dense output |

## 4.1 Yoshida Fourth-Order Composition & Symplectic Defect

Yoshida (1990) achieves fourth-order symplecticity by composing three Velocity Verlet substeps with weights:

$$ w_1 = \frac{1}{2 - 2^{1/3}} \approx 1.35120719, \qquad w_0 = -2^{1/3} w_1 \approx -1.70241438 || (4.1) $$

Discrete symplecticity of a fixed-step flow map $\Phi_h$ is audited using the canonical symplectic matrix $\mathbf{J}$ via the Frobenius defect:

$$ \mathcal{D}_{\mathrm{symp}} = \left\| D\Phi_h^\top \mathbf{J} D\Phi_h - \mathbf{J} \right\|_F || (4.2) $$

## 4.2 Adaptive Step Control & Error Estimate

For `stepDoubling` and `stepDOPRI45`, step acceptance uses the weighted 6N RMS error norm ($\mathrm{err}_w < 1$ accepts):

$$ \mathrm{err}_w = \sqrt{\frac{1}{18} \sum_{k=1}^{18} \left(\frac{|\Delta z_k|}{\mathrm{atol}_k + \mathrm{rtol}\,|z_k|}\right)^2} || (4.3) $$

$$ h_{\mathrm{next}} = \mathrm{clamp}\!\left(0.9\, h\, \mathrm{err}_w^{-1/(p+1)},\; h_{\min},\; h_{\max}\right) || (4.4) $$

While adaptive control improves energy fidelity during close encounters, variable-step integration **generically breaks symplecticity**.

![Figure 3: (a) Chenciner-Montgomery Figure-Eight choreography (T approx 6.3259) integrated with Yoshida4 at dt = 0.005. (b) Bounded relative energy error across one period.](figures/fig02_figure_eight.png)

\pagebreak

# Chapter 5 — Variational Equations, Chaos, and Periodic Orbits

## 5.1 Analytical Force Jacobian & Tangent-Linear MLE

To avoid saturation of naive unrenormalized twin divergence, `src/physics/variational.js` integrates the exact analytical Jacobian of the softened kernel $\mathbf{f}(\mathbf{q}) = \mathbf{q}/(q^2 + \varepsilon^2)^{3/2}$ alongside the 18D state:

$$ D\mathbf{f}(\mathbf{q}) = \left(q^2 + \varepsilon^2\right)^{-3/2}\mathbf{I}_3 - 3\left(q^2 + \varepsilon^2\right)^{-5/2}\mathbf{q}\mathbf{q}^\top || (5.1) $$

Using the nondimensional phase-space separation $d = \sqrt{|\Delta\mathbf{r}|^2 + (|\Delta\mathbf{v}|\,T_*)^2}$ with periodic renormalization after $K$ segments spanning total time $T$, the finite-time Lyapunov estimate (Benettin et al., 1980) is:

$$ \lambda_{\mathrm{FT}}(T) = \frac{1}{T} \sum_{k=1}^{K} \ln\!\left(\frac{d_k}{d_0}\right) || (5.2) $$

Because real simulations run for finite $T$, outputs are explicitly labeled **finite-time estimates ($\lambda_{\mathrm{FT}}$)**, never mathematically proven infinite-time asymptotic MLEs.

![Figure 4: Unrenormalized twin-trajectory divergence (d0 = 1e-8, Yoshida4, dt = 0.005) comparing the Figure-Eight choreography against a perturbed equal-mass triple: (a) log10(d/d0) and (b) finite-time growth rate ln(d/d0)/t.](figures/fig10_chaos_divergence.png)

## 5.2 Periodic-Orbit Recurrence & Monodromy Matrix

For a periodic orbit $\mathbf{z}_0$ with period $T$, `src/physics/periodicOrbits.js` measures the recurrence residual and computes the $18\times 18$ monodromy matrix via variational integration:

$$ R_T = \left\|\Phi_T(\mathbf{z}_0) - \mathbf{z}_0\right\|, \qquad \mathbf{M} = D\Phi_T(\mathbf{z}_0) || (5.3) $$

Recurrence alone does **not** prove linear stability; Floquet multipliers (eigenvalues of $\mathbf{M}$) must be interpreted alongside expected neutral conservation directions.

\pagebreak

# Chapter 6 — Software Architecture, Visualization, and Interaction

The application uses **React 18**, **Vite 5**, **Tailwind CSS 3**, **Three.js 0.160**, **KaTeX 0.19**, and **kokoro-js 1.2**. Public routes (`/`, `/learn/*`, `/science`, `/guide`) never import `three`, `katex`, or preload `.glb` models; `App.jsx` is lazy-loaded on `/app`, and `scripts/prerender-seo-routes.mjs` emits 10 static SEO HTML shells alongside `dist/index.html`. Dedicated Web Workers isolate physics (`physicsWorker.js`), deterministic dataset generation (`datasetWorker.js`), and optional Kokoro-82M TTS (`ttsWorker.js`).

![Figure 5: System architecture and governance boundaries at commit 1a7caff showing route isolation, Web Workers, reproducible dataset pipeline, Project JARVIS runtime, lazy research modules, and server-side Groq API proxy.](figures/fig08_architecture_diagram.png)

**Visualization Disclaimers:** (i) **SpaceGrid** renders a bounded scalar Newtonian potential relief via `tanh` scaling — **not** Einsteinian spacetime curvature; (ii) procedural Web Audio sonifies live kinetic/distance telemetry — **not** gravitational waves.

# Chapter 7 — Verification and Validation Methodology

Table 7.1 summarizes the V&V traceability matrix executed at commit `1a7caff`.

| Check | Script / Module | Property & Tolerance | Measured Result | Status |
|---|---|---|---|---|
| Force symmetry & softening | `test-physics-integrity.js` | Newton's 3rd law; `softeningSq` match; $\varepsilon^2=0$ trap | `22/22` passed | Verified |
| SpaceGrid potential | `test-spacegrid-potential.js` | Bounded scalar Newtonian mapping | `6/6` passed | Verified |
| Kepler convergence | `test-scientific-validation.js` | Order $p \approx 1,2,4,4$ on $T=0.8$ | `0.964, 2.000, 4.025, 4.000` | Verified |
| Symplectic defect | `test-scientific-validation.js` | Discrete Frobenius defect | `~1e-11` (V/Y4) vs `1.4e-5` (RK4) | Verified |
| Unit scaling equivalence | `test-scientific-validation.js` | AU/$M_{\mathrm{sun}}$/yr vs $G=1$ (50 Yoshida4 steps) | `3.00e-15 AU` diff | Verified |
| Variational Jacobian | `variational.js` | Analytic vs central FD | `< 1e-8` | Verified |
| Poincaré refinement | `poincare.js` | Cubic Hermite root error (`dt=0.08 -> 0.02`) | `1.60e-3 -> 1.00e-4` | Verified |
| Dataset determinism | `generate-sample-dataset.mjs` | Canonical SHA-256 round-trip | `23d27dc5...1672b` | Verified |
| Python ML suite | `scientific/` `pytest` | Grouped split, baselines, schema | `15/15` passed | Verified |
| JARVIS E2E & lifecycle | `test-jarvis-e2e.mjs` / `xix` | Tool parity, confirm gates, races | `12/12` E2E + `5/5` mock | Verified |
| **REBOUND cross-validation** | External C/Python | Independent solver comparison | Not installed | **Gap** |
| **Live-mic STT/TTS WER** | Manual hardware | Real acoustics & cold-start TTFB | Not measured | **Gap** |

\pagebreak

# Chapter 8 — Results, Convergence, and Work–Precision Analysis

Convergence order is estimated from timestep refinement $h, h/2, h/4, h/8$:

$$ p \approx \log_2\!\left(\frac{|Q(h) - Q(h/2)|}{|Q(h/2) - Q(h/4)|}\right) || (8.1) $$

![Figure 6: Circular two-body Kepler verification: (a) log-log convergence order study (T = 0.8) and (b) relative energy error over approx 9.5 orbits (dt = 0.05).](figures/fig03_convergence_and_energy.png)

To evaluate computational efficiency rather than timestep alone, Figure 7 plots the **work–precision diagram** (global position error versus effective RHS force evaluations over 1 full circular Kepler orbit, $T = 2\pi$). Fourth-order Yoshida4 and Classical RK4 reach far lower error per force evaluation than second-order Verlet or first-order Euler.

![Figure 7: Work-precision diagram comparing global position error vs. effective RHS force evaluations over one full circular Kepler orbit (T = 2 pi).](figures/fig09_work_precision.png)

**Close-Encounter & Ephemeris Notes:** On the `chaos` initial condition ($d_{\min} \approx 0.085$, `duration = 1.0`, `rtol = atol = 1e-7`), adaptive `stepDOPRI45` achieves `max|dE| = 6.64e-6` vs. `4.41e-2` for fixed RK4 (~`6,600x` improvement). The `solarSystemJPL` preset (`Sun–Jupiter–Mars`) initializes from a NASA/JPL DE441 snapshot at `J2000.0` (Park et al., 2021) and represents only a **three-body subset**, not a full Solar System ephemeris.

\pagebreak

# Chapter 9 — Deterministic Dataset, ML Baselines & Adaptive Assist

Phase 1 established `tbd-sample-reference-v1` (`schemaVersion: 1.0.0`, 8 trajectories, 122 samples, SHA-256 `23d27dc5...1672b`) with explicit `softeningConvention: "plummer_epsilon_squared"`, a 10 MB UTF-8 cap, prototype-pollution key rejection, preserved singularity failure (`singularity_demo_s999`), and leak-free grouped disjoint splits.

| Model ID | Method Label | Params | Test Pos RMSE | OOD Pos RMSE | Test Max ΔE | OOD Max ΔE |
|---|---|---:|---:|---:|---:|---:|
| `classical-rk4-ref` | `reference-numerical` | 0 | `1.451e-11` | `4.683e-05` | `4.519e-14` | `4.408e-02` |
| `constant-velocity-v1` | `reference-numerical` | 0 | `1.666e-03` | `3.301e-02` | `4.978e-03` | `8.307e+00` |
| `persistence-v1` | `reference-numerical` | 0 | `4.386e-02` | `9.647e-02` | `1.110e-15*` | `5.000e-06*` |
| `windowed-seq-mlp-v1` | `ml-prediction` | 3,442 | `3.690e-02` | `8.722e-02` | `4.250e-01` | `3.924e+00` |
| `ridge-transition-v1` | `ml-prediction` | 360 | `5.848e-02` | `2.243e+00` | `8.222e-01` | `1.133e+04` |

*\*Trivial identity baseline; does not model gravity.* Neither ML model beats `constant-velocity-v1` or `classical-rk4-ref` on held-out/OOD splits, and the heuristic adaptive-step seeder (`src/features/adaptive-assist/`) reports `speedupMeasured: false` (`154` vs. `154` evals on `figureEight`; `497` vs. `490` on `chaos`).

![Figure 8: Phase 2 pure-NumPy ML baselines vs. classical reference solvers (log-scale nondimensional position RMSE), read verbatim from docs/benchmarks/phase2-neural-baseline.json.](figures/fig05_ml_baselines.png)

# Chapter 10 — Educational Quantum Statevector Module

`src/features/quantum-lab/` implements an exact, noise-free, **classical CPU statevector simulator** capped at **1–4 qubits** ($2^n \le 16$ amplitudes) using `{H, X, Y, Z, RX, RY, RZ, CNOT}` with unitarity checks ($|\|\psi\| - 1| \le 10^{-10}$). A 2–3 qubit orbital QAOA-inspired demo (Farhi et al., 2014) compiles the diagonal energy-residual cost unitary into `{RZ, CNOT}` gates:

$$ U_C(\gamma) = e^{-i \gamma C}, \qquad C|x\rangle = c(x)|x\rangle, \qquad |\psi(\gamma, \beta)\rangle = \prod_{\ell=1}^{p} U_M(\beta_\ell)\, U_C(\gamma_\ell)\, |+\rangle^{\otimes n} || (10.1) $$

- **2 qubits (4 states):** `classical-exhaustive` finds `'10'` in `4` evals; `quantum-simulation` samples `'10'` with probability `0.445` (`25` evals, `normError = 4.44e-16`).
- **3 qubits (8 states):** `classical-exhaustive` finds `'101'` in `8` evals; `quantum-simulation` samples `'101'` with probability `0.086` (`25` evals, `normError = 1.11e-16`).

![Figure 9: Classical CPU QAOA-inspired toy demo comparing (a) optimal probability vs. uniform random and (b) objective evaluations vs. classical exhaustive search.](figures/fig06_quantum_qaoa.png)

Every output flags `methodLabel: 'quantum-simulation'`, `hardwareExecuted: false`, and `quantumAdvantageClaimed: false`.

\pagebreak

# Chapter 11 — Project JARVIS, Optimization & Deployment

Project JARVIS (`src/features/agent-control/`) provides governed in-app voice and natural-language control through **70 allowlisted tools** and **6 workflows** (it does **not** control the user's OS). Master Prompt XIX (`1a7caff`) fixed TTS playback lifecycle races (`D-1`), added `voiceEpoch` and `suppressSpeechRestart` guards (`D-2`), added single-flight loading / FIFO cancel eviction / `1500 ms` WebGPU timeout in `ttsWorker.js` (`D-3`), and lazy-loaded four research tools in `toolRegistry.js` (`D-5`).

| Metric | Phase 0 (`c6f8b6a`) | Post-MP XIX (`1a7caff`) | Delta |
|---|---:|---:|---|
| `npm test` suites passing | `21/21` | `22/22` | `+1 suite` |
| Synthetic fast-path dispatch (600 calls) | `0.3244 ms/cmd` | `0.2771 ms/cmd` | `-0.0473 ms/cmd` |
| Entry `/` bundle (`index-*.js`) | `57.69 kB` (`17.80 kB` gz) | `57.69 kB` (`17.79 kB` gz) | Isolated (`~0 B`) |
| Lazy `ChatPanel-*.js` bundle | `465.42 kB` (`137.26 kB` gz) | `424.62 kB` (`123.14 kB` gz) | **`-40.80 kB` raw** |
| Vite production build time | `25.98 s` | `15.44 s` | `-10.54 s` |
| Playwright E2E (`test-jarvis-e2e.mjs`) | Not re-run in P0 | `12/12 PASSED` (`26 s`) | Clean |

![Figure 10: Master Prompt XIX optimization results: (a) entry / isolation vs. -40.80 kB lazy ChatPanel reduction; (b) synthetic dispatch latency and Vite build time.](figures/fig07_bundle_and_jarvis.png)

**Privacy & Latency Caveat:** Browser `SpeechRecognition` may use vendor cloud services. `0.2771 ms/cmd` and `p50=0.21 ms / p95=0.7 ms` measure synthetic/mock dispatch — **not** real microphone capture, Indian-English STT WER, or live Kokoro-82M WASM download time (`21.6 MB` lazy asset).

# Chapter 12 — Limitations, Conclusion & Future Work

**Principal Limitations:** (1) Point-mass Newtonian gravity only (no GR/tides/radiation/mergers); (2) REBOUND cross-validation unexecuted; (3) `tbd-sample-reference-v1` (8 trajectories) is too small for general ML claims; (4) `quantum-lab` is strictly a classical 1–4 qubit demo with zero quantum advantage; (5) live audio/STT hardware unbenchmarked; (6) no `LICENSE` file exists at commit `1a7caff`; and (7) `vercel.json`'s `'wasm-unsafe-eval'` CSP directive awaits sign-off against `AGENTS.md` §3.

**Future Work:** Execute offline REBOUND cross-validation; expand the dataset to hundreds of multi-regime trajectories before training equivariant/Hamiltonian neural surrogates; benchmark local WebGPU STT and real acoustic barge-in; resolve licensing/CSP policy; and confirm author metadata (`publication/AUTHOR_METADATA_TO_CONFIRM.md`).

---

# References (Physics & Software Citations)

1. Aarseth, S. J. (2003). *Gravitational N-Body Simulations*. Cambridge University Press.
2. Benettin, G., Galgani, L., Giorgilli, A., & Strelcyn, J.-M. (1980). Lyapunov characteristic exponents for smooth dynamical systems. *Meccanica*, 15, 9–30.
3. Chenciner, A., & Montgomery, R. (2000). A remarkable periodic solution of the three-body problem in the case of equal masses. *Annals of Mathematics*, 152(3), 881–901.
4. Dormand, J. R., & Prince, P. J. (1980). A family of embedded Runge-Kutta formulae. *J. Comput. Appl. Math.*, 6(1), 19–26.
5. Farhi, E., Goldstone, J., & Gutmann, S. (2014). A Quantum Approximate Optimization Algorithm. *arXiv:1411.4028*.
6. Hairer, E., Lubich, C., & Wanner, G. (2006). *Geometric Numerical Integration* (2nd ed.). Springer.
7. Harris, C. R., et al. (2020). Array programming with NumPy. *Nature*, 585, 357–362.
8. Hunter, J. D. (2007). Matplotlib: A 2D graphics environment. *Computing in Science & Engineering*, 9(3), 90–95.
9. Murray, C. D., & Dermott, S. F. (1999). *Solar System Dynamics*. Cambridge University Press.
10. Park, R. S., et al. (2021). The JPL Planetary and Lunar Ephemerides DE440 and DE441. *Astronomical Journal*, 161(3), 105.
11. Plummer, H. C. (1911). On the problem of distribution in globular star clusters. *MNRAS*, 71, 460–470.
12. Poincaré, H. (1890). Sur le problème des trois corps et les équations de la dynamique. *Acta Mathematica*, 13, 1–270.
13. Rein, H., & Liu, S.-F. (2012). REBOUND: an open-source multi-purpose N-body code. *A&A*, 537, A128.
14. Valtonen, M., & Karttunen, H. (2006). *The Three-Body Problem*. Cambridge University Press.
15. Verlet, L. (1967). Computer "Experiments" on Classical Fluids. I. *Physical Review*, 159(1), 98–103.
16. Yoshida, H. (1990). Construction of higher order symplectic integrators. *Physics Letters A*, 150(5–7), 262–268.
17. Software dependencies documented in `package.json`: React `18.3.1`, Three.js `0.160.0`, Vite `5.4.0`, KaTeX `0.19.1`, Kokoro-js `1.2.1`, Tailwind CSS `3.4.19`, Playwright `1.66.1`.
