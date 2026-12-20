# Scientific Paper Audit Report (Master Prompt XXII)

**Repository:** `https://github.com/StrangerLooter/three-body-dynamics`  
**Inspected Commit:** `2236fb0f66c5b2e5b704ef352f2d93e42d93794d` (`main`)  
**Audit Date:** 2026-12-20  
**Audited PDFs:**
- `publication/typst/Three_Body_Dynamics_Summary_Paper_Typst.pdf` (5 pp., `SHA-256: bdb7d8b8b9eceb42...`)
- `publication/typst/Three_Body_Dynamics_Research_Monograph_Typst.pdf` (10 pp., `SHA-256: 99475a515bee449c...`)

---

## 1. Page-by-Page Scientific Audit Table

| ID | PDF / Page | Existing Statement or Issue | Category | Severity | Evidence Needed | Correction Applied in Revised Paper |
|---|---|---|---|---|---|---|
| **A-01** | Summary p.1 / Abstract | Literal straight quotes around `"AU"` (`3.00 × 10^-15 "AU"`) | Typography | Low | Visual inspection | Replaced with clean upright `AU` outside quotes |
| **A-02** | Summary p.2–3 / Monograph p.6–7 | **No independent external solver cross-validation** (only REBOUND absence noted) | Validation | **High** | Independent ODE solver run | Executed **`scipy.integrate.solve_ivp` (`DOP853`, `rtol=1e-13, atol=1e-14`)** on eccentric Kepler, Figure-Eight & Lagrange |
| **A-03** | Summary p.3 / Monograph p.7 | **Eccentric Kepler ($e=0.5$, $M = E - e\sin E$)** missing from quantitative results | Verification | **High** | Analytical Kepler propagation | Ran full $N=100,200,400,800$ refinement showing exact $O(\Delta t^2), O(\Delta t^4)$ & machine-precision $L$ |
| **A-04** | Summary p.2 / Monograph p.5 | Did not distinguish **equal-mass Gascheau criterion ($K=1/3 > 1/27$, linearly unstable)** from restricted Trojan Routh threshold ($\mu < 0.03852$) | Physics | **High** | Analytical stability criterion | Added explicit Gascheau vs. Routh subsection and table |
| **A-05** | Summary p.2 / Monograph p.4 | Plummer softening explained qualitatively, **missing quantitative physical-model shift** | Physics | **Medium** | Softening convergence run | Quantified $\varepsilon \in \{0.001, 0.01, 0.05, 0.15\}$ Figure-Eight shifts (`3.22e-5` to `0.714`) |
| **A-06** | Summary p.1 / Monograph p.1 | **CPU physics integration vs. WebGL rendering** not stated explicitly in one sentence | Accuracy | **Medium** | `src/workers/physicsWorker.js` | Stated explicitly: all integration executes on **CPU (JS/Web Worker)**; Three.js WebGL is rendering only |
| **A-07** | Summary p.5 / Monograph p.10 | Bibliography lacked DOIs and exact volume/page checks | Citations | **Medium** | Primary DOI check | Added verified DOI/reference table in `REFERENCES_AUDIT.md` and updated bibliography |
| **A-08** | Monograph p.1 | Listed commit `1a7caff + XXI` instead of exact immutable SHA `2236fb0` | Reproducibility | Low | `git rev-parse HEAD` | Updated to exact commit `2236fb0` |

---

## 2. Claim-to-Code Traceability Matrix

| Manuscript Claim | Authoritative Source File | Actual Implementation | Status |
|---|---|---|---|
| Softened Newtonian gravity (`softeningSq = ε²`) | `src/physics/gravity.js` | Pure CPU pairwise sum; throws `PhysicsSingularityError` at `ε²=0` | Implemented & tested |
| Conservation diagnostics match force law | `src/physics/conservation.js` | Uses identical `softeningSq` + guarded `computeRelativeEnergyError` | Implemented & tested |
| 6 integrators (Euler, Verlet, RK4, Yoshida4, SD, DOPRI45) | `src/physics/integrators.js` | Pure functions returning new state objects; CPU only | Implemented & tested |
| Web Worker physics offload | `src/workers/physicsWorker.js` | Active dedicated ES worker on `/app` | Implemented & tested |
| Three.js WebGL rendering only (no GPU physics) | `src/hooks/useThreeSimulation.js` | Renders bodies, trails, SpaceGrid; does not integrate ODEs | Implemented & tested |
| CR3BP Jacobi & `L1–L5` with `EST.` guard | `src/physics/jacobi.js`, `lagrange.js` | Exact `L4/L5`, Newton `L1–L3`, warns outside valid CR3BP | Implemented & tested |
| Variational tangent-linear FTLE | `src/physics/variational.js` | Exact Jacobian matched to central FD (`< 1e-8`); finite-time only | Implemented & tested |
| SpaceGrid = scalar Newtonian potential relief | `src/physics/potentialField.js` | Bounded `tanh`-mapped Newtonian potential; **not** GR curvature | Implemented & tested |
| JPL DE441 J2000.0 preset = 3-body subset | `src/constants/`, `docs/EPHEMERIS_PROVENANCE.md` | Sun–Jupiter–Mars snapshot; omits other planets & GR | Implemented & labeled |
| Pure-NumPy ML baselines (negative result) | `scientific/`, `docs/benchmarks/phase2-neural-baseline.json` | 8-trajectory fixture; loses to `constant-velocity-v1` & RK4 | Experimental baseline |
| Quantum lab = classical 1–4 qubit statevector | `src/features/quantum-lab/` | `hardwareExecuted: false`, `quantumAdvantageClaimed: false` | Educational demo |
| Standalone Project JARVIS (70 tools, zero chat writes) | `StandaloneJarvisDock.jsx`, `hinglishNormalizer.js` | Persistent sibling in `App.jsx`; no IndexedDB; `browser-uncertain` STT | Implemented & tested |
| General Relativity / physical merger physics | Not present in `src/physics/` | **Not implemented** on `main` at `2236fb0` | Excluded from claims |
| REBOUND external cross-validation | Not installed | Replaced partially by `scipy.integrate.solve_ivp` (`DOP853`) | Gap documented |
