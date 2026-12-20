<div align="center">

# Three-Body Dynamics

**An interactive 3D computational laboratory for Newtonian three-body simulation, numerical validation, and chaos analysis.**

[Launch Simulator](https://three-body-dynamics.vercel.app/app) · [Landing Page](https://three-body-dynamics.vercel.app/) · [SSRN Preprint](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7846078) · [Zenodo Archive](https://zenodo.org/records/25444044) · [Research Paper (PDF)](research-paper-revision/THREE_BODY_DYNAMICS_FINAL_RESEARCH_PAPER.pdf) · [Documentation](docs/)

![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.160-000000?logo=three.js&logoColor=white)
![Tests](https://img.shields.io/badge/Node_Tests-25%2F25_passing-10B981)
![Python](https://img.shields.io/badge/pytest-15%2F15_passing-10B981)
[![SSRN](https://img.shields.io/badge/SSRN-7846078-0B69A3)](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7846078)
[![Zenodo](https://img.shields.io/badge/Zenodo-25444044-0F4C81)](https://zenodo.org/records/25444044)

</div>

---

Created & developed by **Ram Vishwakarma** (B.Sc. Physics Student, IEHE Bhopal)  
Academic supervision: **Dr. Benoy Kumar Sinha** (Professor, Department of Physics & Electronics, IEHE Bhopal)  
*Institute for Excellence in Higher Education (IEHE), Bhopal — Major Project in Physics*

> **Scope note:** *Three-Body Dynamics* is an interactive Newtonian point-mass simulation and numerical validation environment—not a general analytical solution to the three-body problem, not a General Relativity solver, and not a full Solar System ephemeris. All ODE integration executes on the **CPU** inside a Web Worker; Three.js WebGL handles **3D rendering only**.

---

## Visual Verification Gallery

| Figure-Eight Choreography (`Yoshida4`, $T \approx 6.3259$) | Eccentric Kepler Cross-Validation (`SciPy DOP853`) |
| :---: | :---: |
| ![Chenciner-Montgomery Figure-Eight orbit and bounded Yoshida4 relative energy error](publication/figures/fig02_figure_eight.png) | ![Analytical vs numerical eccentric Kepler orbit e=0.5 and SciPy DOP853 error](research-paper-revision/FIGURES/fig_kepler_eccentric.png) |
| **CR3BP Effective Potential & Lagrange Points ($\mu = 0.20$)** | **Work–Precision Diagram (Circular Kepler, $T = 2\pi$)** |
| ![CR3BP rotating-frame effective potential contours with L1-L5](publication/figures/fig04_cr3bp_potential.png) | ![Log-log global position error vs effective RHS force evaluations](publication/figures/fig09_work_precision.png) |

---

## Key Capabilities

| Area | Status | What It Does |
| :--- | :---: | :--- |
| **Newtonian Physics Core** | Available | Pairwise symmetric gravity with optional Plummer softening (`softeningSq = ε²`, explicitly distinct from `ε`); exact overlap at `ε² = 0` raises `PhysicsSingularityError`. |
| **Six Pure-Function Integrators** | Available | Forward Euler (1), Velocity Verlet (2, symplectic), Classical RK4 (4), Yoshida4 (4, symplectic), Adaptive RK4 Step-Doubling, and Dormand–Prince 5(4) (`DOPRI45`). |
| **Diagnostics & Replay** | Available | Unified `computeSystemDiagnostics()` snapshot (KE, PE, total E, guarded $\delta E$, $\mathbf{P}$, $\mathbf{L}$, COM position/velocity, close-approach warnings labeled non-collision) and `buildReplayConfig()`. |
| **3D Visualization** | Available | Three.js/WebGL viewport, trajectory trails, velocity vectors, `L1–L5` markers, and **SpaceGrid** bounded scalar Newtonian potential relief (*not* spacetime curvature). |
| **CR3BP & Chaos Analysis** | Available | Rotating-frame Jacobi constant (explicitly labeled `EST.` outside circular primary assumptions), analytical variational Jacobian ($< 10^{-8}$ vs. central FD), Poincaré cubic Hermite refinement, and finite-time Lyapunov estimates ($\lambda_{\text{FT}}$). |
| **Orbit Presets** | Available | Figure-Eight, Lagrange Equilateral Triangle, Sun–Earth–Jupiter (`Msun/AU/yr`), Solar System (`JPL J2000.0` DE441 3-body subset), Hierarchical Triple, Equal-Mass Chaos, and Restricted 3-Body. |
| **Standalone Project JARVIS** | Available | Persistent left-side voice/command dock **independent of Copilot chat** (zero chat history writes, zero IndexedDB). 70 allowlisted tools, English/Hindi (Devanagari)/Hinglish normalization, and `fuse.js@7.5.0` fuzzy matching. |
| **AI Physics Copilot** | Available (optional) | Lazy-loaded Groq-backed chat with KaTeX math and Markdown tables via server-side `api/chat.js` (API keys never bundled in client code). |
| **Dataset & ML Baselines** | Experimental | Deterministic v1.0.0 schema (`tbd-sample-reference-v1`, SHA-256 verified) with leak-free grouped splits and pure-NumPy Ridge/MLP baselines (honestly reported: neither beats `constant-velocity-v1` or `classical-rk4-ref`). |
| **Quantum Lab** | Educational | Exact noise-free **classical CPU** 1–4 qubit statevector simulator + QAOA-inspired toy demo (`hardwareExecuted: false`, `quantumAdvantageClaimed: false`). |

*Also included:* Procedural Web Audio telemetry sonification (**not** gravitational-wave signals).

---

## Numerical Model & Integrators

Accelerations follow Newtonian gravity with optional Plummer softening (`src/physics/gravity.js`):

$$\ddot{\mathbf{r}}_i = G \sum_{j \ne i} m_j \frac{\mathbf{r}_j - \mathbf{r}_i}{\left(|\mathbf{r}_j - \mathbf{r}_i|^2 + \epsilon^2\right)^{3/2}}$$

| Integrator | Formal Order | Fixed-Step Symplectic? | Observed Kepler Order (`T = 0.8`) | Notes |
| :--- | :---: | :---: | :---: | :--- |
| Forward Euler (`stepEuler`) | 1 | No | `0.964` | Educational baseline; rapid secular energy growth |
| Velocity Verlet (`stepVelocityVerlet`) | 2 | Yes | `2.000` | Time-reversible; symplectic defect `~1e-11` |
| Classical RK4 (`stepRK4`) | 4 | No | `4.025` | High short-term accuracy; defect `1.4e-5` |
| Yoshida4 (`stepYoshida4`) | 4 | Yes | `4.000` | Symmetric composition; negative substep $w_0 < 0$ |
| Adaptive Step-Doubling (`stepDoubling`) | 4 (5 ctrl) | No | — | 6N RMS error control; breaks symplecticity |
| Dormand–Prince (`stepDOPRI45`) | 5 (4 ctrl) | No | — | 7-stage FSAL with cubic Hermite dense output |

**Independent Cross-Validation (`SciPy DOP853`, `rtol=1e-13, atol=1e-14`):**  
- **Eccentric Kepler ($e=0.5$, $M = E - e\sin E$):** `DOP853` matches exact analytical orbit to **`4.51e-12`**; Verlet and Yoshida4 conserve angular momentum to **`< 9e-16`**.
- **Figure-Eight ($T = 6.32591398$, $N=1200$):** `RK4` matches `DOP853` to **`7.32e-9`**, `Yoshida4` to **`3.11e-8`**.
- **Lagrange Equal-Mass Triangle:** Rigid rotation closes to **`3.19e-13`**, yet is **linearly unstable** under Gascheau's criterion ($K = 1/3 > 1/27$, distinct from restricted Trojan $\mu_{\text{Routh}} \approx 0.03852$).

See [research-paper-revision/THREE_BODY_DYNAMICS_FINAL_RESEARCH_PAPER.pdf](research-paper-revision/THREE_BODY_DYNAMICS_FINAL_RESEARCH_PAPER.pdf) ([SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7846078) · [Zenodo](https://zenodo.org/records/25444044)) and [EXPERIMENT_RESULTS/results_xxii.json](research-paper-revision/EXPERIMENT_RESULTS/results_xxii.json) for full data.

---

## Architecture

```mermaid
flowchart LR
  Public["Public SEO Routes\n/ , /learn , /science\n(No Three.js / KaTeX)"] --> App["Lazy /app Workspace\nReact 18 + Three.js WebGL"]
  App --> Worker["Physics Web Worker\nCPU ODEs + Diagnostics"]
  App --> Jarvis["Standalone JARVIS Dock\n70 Tools + Hinglish + Fuse.js\n(In-RAM, Zero Chat Writes)"]
  App --> Copilot["Lazy Physics Copilot\nKaTeX + IndexedDB History"]
  Copilot --> API["Serverless api/chat.js\nServer-side GROQ_API_KEY"]
```

---

## Quick Start

**Prerequisites:** Node.js 20+ (verified on `v24.19.0`) and npm. Python 3.11+ is optional (for `scientific/` ML tests and Typst/figure scripts).

```bash
git clone https://github.com/StrangerLooter/three-body-dynamics.git
cd three-body-dynamics
npm install
npm run dev          # Local dev server (http://localhost:5173/app)
```

### Verification & Build Commands

```bash
npm test                                      # 25 automated Node verification suites
npm run build                                 # Vite production build + 10 SEO HTML shells
node scripts/generate-sample-dataset.mjs --check  # Deterministic SHA-256 fixture check
cd scientific && python -m pytest -q          # 15 pure-NumPy ML baseline tests (optional)
python research-paper-revision/run_experiments.py # SciPy DOP853 cross-validation (optional)
```

### Optional Server-Side AI Configuration

The simulator runs completely without an API key. For the optional AI Copilot, configure `GROQ_API_KEY` **server-side** in your Vercel environment (or `.env.local` for local serverless testing)—never expose API keys in client bundles.

---

## Documentation Hub

| Topic | Link |
| :--- | :--- |
| Research Paper (Typst Vector PDF) | [THREE_BODY_DYNAMICS_FINAL_RESEARCH_PAPER.pdf](research-paper-revision/THREE_BODY_DYNAMICS_FINAL_RESEARCH_PAPER.pdf) · [SSRN Preprint](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7846078) · [Zenodo Record](https://zenodo.org/records/25444044) |
| Research Monograph & Multi-Format Exports | [publication/](publication/) |
| Scientific Validation & Accuracy Reports | [docs/SCIENTIFIC_VALIDATION_REPORT.md](docs/SCIENTIFIC_VALIDATION_REPORT.md) · [docs/INTEGRATOR_ACCURACY_REPORT.md](docs/INTEGRATOR_ACCURACY_REPORT.md) |
| Conservation, CR3BP & Ephemeris Provenance | [docs/CONSERVATION_LAWS.md](docs/CONSERVATION_LAWS.md) · [docs/CR3BP_MODEL_AND_ASSUMPTIONS.md](docs/CR3BP_MODEL_AND_ASSUMPTIONS.md) · [docs/EPHEMERIS_PROVENANCE.md](docs/EPHEMERIS_PROVENANCE.md) |
| Project JARVIS Architecture & Privacy | [docs/JARVIS_TARGET_ARCHITECTURE.md](docs/JARVIS_TARGET_ARCHITECTURE.md) · [docs/JARVIS_PRIVACY_AND_STORAGE_XXI.md](docs/JARVIS_PRIVACY_AND_STORAGE_XXI.md) |
| Open-Source Audit & Upgrade Roadmap | [docs/JARVIS_OPEN_SOURCE_INTEGRATION_AUDIT.md](docs/JARVIS_OPEN_SOURCE_INTEGRATION_AUDIT.md) · [docs/PROJECT_UPGRADE_ROADMAP.md](docs/PROJECT_UPGRADE_ROADMAP.md) |
| Dataset Specification & Model Cards | [docs/SCIENTIFIC_DATASET_SPECIFICATION.md](docs/SCIENTIFIC_DATASET_SPECIFICATION.md) · [docs/NEURAL_LAB_MODEL_CARDS.md](docs/NEURAL_LAB_MODEL_CARDS.md) |
| README Audit & 22-Repo Research Notes | [docs/README_AUDIT.md](docs/README_AUDIT.md) · [docs/README_RESEARCH_NOTES.md](docs/README_RESEARCH_NOTES.md) |

---

## Known Limitations & Roadmap

- **Physical scope:** Point-mass Newtonian gravity only (no General Relativity, tides, radiation pressure, or physical mergers).
- **External solver gap:** `REBOUND` is not installed in the current environment; independent cross-checks use `SciPy DOP853` and analytical Kepler solutions.
- **Voice privacy & hardware:** Browser `SpeechRecognition` is labeled `browser-uncertain` (may use browser/OS cloud services); real-microphone Hindi/Hinglish WER and Kokoro-82M cold-start latency remain unmeasured.
- **Planned next releases:** Extended integrator comparison UI (Release B), Chaos Lab sweep UI (Release C), Experiment Lab comparison dashboard (Release D), pairwise force decomposition vectors (Release E), and optional local-first Whisper/WebLLM adapters.

---

## License, Citation & Contact

- **License:** No formal `LICENSE` file is currently present in the repository root. All rights reserved by the owner unless otherwise specified; do not redistribute as OSI open source without an explicit license.
- **Suggested citation:**
  ```text
  Vishwakarma, R. (2026). An Interactive Computational Framework for Numerical Simulation,
  Independent Verification, and Analysis of Newtonian Three-Body Dynamics.
  SSRN: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7846078
  Zenodo: https://zenodo.org/records/25444044
  ORCID: https://orcid.org/0009-0002-8666-0722
  B.Sc. Physics Major Project (Academic Supervision: Dr. Benoy Kumar Sinha), IEHE Bhopal.
  GitHub: https://github.com/StrangerLooter/three-body-dynamics
  ```
- **Issues & feedback:** [GitHub Issues](https://github.com/StrangerLooter/three-body-dynamics/issues)
