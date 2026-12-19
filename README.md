# Three-Body Dynamics 🌌

**An interactive 3D numerical simulation & chaos laboratory for the classical Three-Body Problem**

Created & Developed by **Ram Vishwakarma** (B.Sc. Physics Student, IEHE Bhopal)  
Academic Supervision: **Dr. Benoy Kumar Sinha** (Professor, Department of Physics & Electronics, IEHE Bhopal)  
*Institute for Excellence in Higher Education (IEHE), Bhopal — Major Physics Project*

🌐 **Landing Page:** [https://three-body-dynamics.vercel.app/](https://three-body-dynamics.vercel.app/)  
🚀 **3D Simulator:** [https://three-body-dynamics.vercel.app/app](https://three-body-dynamics.vercel.app/app)  
📁 **GitHub Repository:** [https://github.com/StrangerLooter/three-body-dynamics](https://github.com/StrangerLooter/three-body-dynamics)

---

## 🌌 Overview

**Three-Body Dynamics** is a real-time, interactive 3D numerical simulator and astrophysics laboratory exploring Henri Poincaré's celebrated non-linear three-body problem. Powered by Three.js/WebGL for 3D rendering and JavaScript CPU numerical integration (Runge-Kutta 4th Order, Symplectic Velocity Verlet, and Euler), the simulator combines celestial visualization, Newtonian scalar-potential relief (SpaceGrid), Lagrange CR3BP estimates ($L_1–L_5$), live Benettin finite-time chaos divergence estimation, Web Audio telemetry sonification, and an optional BYOK Groq-powered AI physics tutor.

Designed for physics students, educators, and astronomy enthusiasts, the simulation enables deep mathematical exploration of orbital resonances, deterministic chaos, and conservation laws in an intuitive, observatory-grade interface.

---

## 🚀 Key Features

| Domain | Detailed Description |
|---|---|
| **Illustrative 3D Models** | Optimized 3D GLB celestial skins (**Sun**, **Jupiter**, **Mars**) with Fresnel atmospheric glow shaders and a deep-space starfield (visual scale only, not physical radii). |
| **High-Contrast Celestial Models** | Swapped dark-space planetary bodies with a radiant, banded gas giant (**Jupiter** at $R = 0.17$), ensuring vibrant visibility against the deep cosmos without lighting occlusion. |
| **Trajectory Trails** | Real-time continuous 3D historical path tracking with independent color coding (Sun: Solar Amber `#ffbe40`, Jupiter: Banded Ochre `#e2b078`, Mars: Coral-Red `#ff5733`), smooth tail-to-head gradient, and zero-jump memory management. |
| **Ultra-Fast 3D Asset Loading** | All GLB models compressed by **~94%** down to a total payload of **~2.18 MB** across all bodies, loaded via parallel browser preloading and cached permanently with immutable HTTP headers. |
| **Close-Approach HUD** | Real-time close-approach alerts with screen-space occlusion avoidance and draggable positioning (point-mass pass-through; no physical collision model). |
| **Physics Engine** | 4th-Order Runge-Kutta (RK4), symplectic Velocity Verlet, and Euler integrators with step-doubling adaptive time-stepping, pairwise symmetric force evaluation, and Plummer singularity softening. |
| **Lagrange Equilibrium** | Instantaneous CR3BP rotating-frame solver using bracketed bisection for $L_1, L_2, L_3$ and Gascheau mass-ratio stability classification for $L_4, L_5$. |
| **Potential Relief (SpaceGrid)** | Indexed triangulated mesh mapping Newtonian scalar potential $\Phi_\epsilon(\vec{r})$ via a bounded $\tanh$ relief scale (not literal spacetime curvature). |
| **Chaos Lab** | Real-time twin system perturbation ($A/B$) with synchronized integration steps and live Benettin finite-time Lyapunov divergence estimation. |
| **Gravitational Field** | RK4-integrated field lines, softened vector fields, marching-squares potential contours, and RK4-integrated massless test particles. |
| **Orbital Sonification** | Procedural Web Audio API telemetry sonification on close approach and ambient cosmic drone. |
| **Phase Space Analysis** | 2D $(x, v_x)$ state-space trajectories, energy/momentum conservation charts, CSV export, and versioned reproducible experiment JSON export/import. |
| **AI Physics Tutor & Copilot** | Optional BYOK Groq-powered assistant featuring **KaTeX LaTeX math typesetting**, Markdown tables, simulation control via chat, and physics quizzes. |
| **Orbit Presets & Ephemeris** | Includes **Solar System (JPL J2000.0)** (DE441 Sun–Jupiter–Mars snapshot), **Normalized Planetary Analogue**, **Figure-8**, **Lagrange Equilateral Triangle**, Hierarchical Triple, Equal-Mass Chaos, and Restricted 3-Body regimes. |
| **Camera & Control** | 9 camera modes (Free Orbit, Follow Body 1–3, Follow COM, Orthographic Top/Front/Side, Auto Orbit), full hotkey suite. |

---

## 🔬 Mathematical & Physical Foundations

### 1. Newton's Law of Mutual Gravitation (Pairwise Symmetric)
The gravitational acceleration experienced by body $i$ due to all bodies $j \neq i$:
$$\vec{a}_i = G \sum_{j \neq i} \frac{m_j (\vec{r}_j - \vec{r}_i)}{(|\vec{r}_j - \vec{r}_i|^2 + \epsilon^2)^{3/2}}$$

To optimize computational throughput, the simulation implements Newton's Third Law ($\vec{F}_{ij} = -\vec{F}_{ji}$), reducing pairwise distance calculations from $N(N-1)$ to $\frac{N(N-1)}{2}$ (3 pairs instead of 6 evaluations per step).

*Where $\epsilon = 0.01$ ($\epsilon^2 = 10^{-4}$) is the Plummer softening length preventing numerical singularities during close encounters in general presets; idealized mathematical reference presets (`Figure-8`, `Lagrange Triangle`) run with $\epsilon^2 = 0$.*

### 2. Numerical Integration Schemes

#### A. 4th-Order Runge-Kutta (RK4)
RK4 computes four intermediate slopes per time step to deliver a local truncation error of $\mathcal{O}(\Delta t^5)$ and global error of $\mathcal{O}(\Delta t^4)$:
$$\begin{aligned}
\vec{k}_1 &= f(t_n, \vec{y}_n) \\
\vec{k}_2 &= f\left(t_n + \frac{\Delta t}{2}, \vec{y}_n + \frac{\Delta t}{2}\vec{k}_1\right) \\
\vec{k}_3 &= f\left(t_n + \frac{\Delta t}{2}, \vec{y}_n + \frac{\Delta t}{2}\vec{k}_2\right) \\
\vec{k}_4 &= f(t_n + \Delta t, \vec{y}_n + \Delta t\,\vec{k}_3) \\
\vec{y}_{n+1} &= \vec{y}_n + \frac{\Delta t}{6} (\vec{k}_1 + 2\vec{k}_2 + 2\vec{k}_3 + \vec{k}_4)
\end{aligned}$$

#### B. Symplectic Velocity Verlet
Essential for long-term orbital simulations because it is time-reversible and preserves phase-space volume (symplectic property):
$$\begin{aligned}
\vec{r}_{n+1} &= \vec{r}_n + \vec{v}_n \Delta t + \frac{1}{2} \vec{a}_n \Delta t^2 \\
\vec{a}_{n+1} &= \vec{a}(\vec{r}_{n+1}) \\
\vec{v}_{n+1} &= \vec{v}_n + \frac{1}{2} (\vec{a}_n + \vec{a}_{n+1}) \Delta t
\end{aligned}$$

### 3. Conservation Laws (Monitored in Real Time)
- **Total Mechanical Energy:**
  $$E = K + U = \frac{1}{2}\sum_{i=1}^3 m_i |\vec{v}_i|^2 - G \sum_{1 \le i < j \le 3} \frac{m_i m_j}{\sqrt{|\vec{r}_j - \vec{r}_i|^2 + \epsilon^2}}$$
- **Linear Momentum:**
  $$\vec{P} = \sum_{i=1}^3 m_i \vec{v}_i = \text{const}$$
- **Total Angular Momentum:**
  $$\vec{L} = \sum_{i=1}^3 (\vec{r}_i \times m_i \vec{v}_i) = \text{const}$$

### 4. Deterministic Chaos & Finite-Time Divergence Rate ($\lambda_{\text{FT}}$)
In the Chaos Lab, a perturbed twin system $B$ is evolved synchronously with identical integrator and timestep decisions from initial separation $\delta_0 = 10^{-6}$:
$$\lambda_{\text{FT}} \approx \frac{1}{t - t_0} \ln\left( \frac{\|\Delta \vec{r}(t)\|}{\|\Delta \vec{r}(0)\|} \right)$$
Because the twin trajectories are not periodically renormalized in the live overlay, $\lambda_{\text{FT}}$ is a finite-time positional divergence rate rather than an infinite-time Benettin maximum Lyapunov exponent (`chaos.js` also provides 6N phase-space separation and Benettin renormalization helpers).

### 5. Stable Periodic Choreographies

#### A. Chenciner–Montgomery Figure-Eight Orbit (2000)
A celebrated zero-angular-momentum ($\mathbf{L} = \mathbf{0}$) choreography where three equal masses trace a single planar figure-8 path.
- *Literature Context (Simó, 2002):* Numerical Poincaré-map studies in the literature report linear stability for the unperturbed choreography; this application provides a monodromy matrix integrator (`computeMonodromyMatrix`) and one-period recurrence checks rather than a formal KAM tori proof.

#### B. Lagrange's Equilateral Triangle Choreography (1772)
Three equal masses placed at the vertices of an equilateral triangle rotating uniformly around their barycenter with speed $v = \sqrt{1/\sqrt{3}} \approx 0.75984$ (for $G=1, R=1, m_i=1$) form an **exact rotating central-configuration solution**.
- **Gascheau Linear Stability Condition:** In the rotating frame, triangular equilibria are linearly stable only when:
  $$\frac{m_1 m_2 + m_2 m_3 + m_3 m_1}{(m_1 + m_2 + m_3)^2} < \frac{1}{27} \approx 0.037037$$
  For three equal masses, this ratio is $1/3 > 1/27$, so the equal-mass triangle is an exact periodic orbit that is **not linearly stable** under perturbations (unlike restricted Trojan systems).

---

## 🤖 Next-Gen Physics Copilot Architecture

The integrated AI Copilot workstation features:
* **Minimalist UI & Zero Clutter:** Clean, distraction-free conversational experience with secondary tools, live telemetry, and 10 specialized physics modes tucked into a collapsible bottom accessory drawer.
* **KaTeX LaTeX & Markdown Tables:** Native KaTeX formula typesetting ($...$ and $$...$$) and responsive, sticky-header Markdown tables for all coordinates, masses, and velocities.
* **Background Simulation Control via Chat:** Type natural language commands such as `"set triangle and run"`, `"run"`, `"pause"`, `"reset"`, or click embedded interactive action chips (`[🔺 Set Triangle & Run]`, `[🌀 Set Figure-8 & Run]`) to manipulate the 3D physics engine instantly.
* **Performance & Reliability:** In-memory exact-query LRU caching (0ms response time for repeated normalized queries), compact telemetry snapshots (~90 tokens), `Retry-After` & exponential backoff with `AbortSignal` cancellation, `React.memo` component memoization, and user-aware smart autoscroll.
* **BYOK Security Model:** Users supply their own Groq API key in the in-app Settings modal (stored locally in browser `localStorage`); no shared server secret is embedded in the client bundle.

---

## ⚡ Performance & Asset Architecture

### 1. 3D GLB Optimization Pipeline
The celestial 3D models were converted and packed with 4-byte binary chunk alignments:
* **Sun (`sun.glb`)**: 566 KB (73% size reduction) with solar emissive maps.
* **Jupiter (`realistic_jupiter.glb`)**: 867 KB, high-contrast PBR banded atmospheric textures that remain brightly visible in pitch-black space.
* **Mars (`mars.glb`)**: 749 KB (94.5% size reduction) with 1K optimized normal, roughness, and specular maps.
* **Total Combined 3D Payload**: **2.18 MB** (down from initial ~34 MB).

### 2. Network Delivery & Browser Caching
* **Parallel Preload Hints**: `<link rel="preload" as="fetch" crossorigin="anonymous">` in `index.html` initiates parallel background asset downloads before script execution.
* **Immutable Caching**: Vercel configuration serves models with `Cache-Control: public, max-age=31536000, immutable`, enabling 0ms subsequent loads from disk cache.
* **In-Memory Promise Cache**: `getCachedGLTF()` ensures subsequent preset switches or resets resolve instantly without repeated parsing.

### 3. Deep-Space Pure White Starfield
* Replaced irregular colored and orange particle clusters with a layered 4-tier astronomical starfield ($N = 5,700$ stars) rendered in pure crisp white (`0xffffff`) with natural depth attenuation.
* Replaced distracting colored nebula particles with subtle, faint silver cosmic stardust (`size: 0.9, opacity: 0.12`).

### 4. Zero-Allocation Numerical Routines
* `computeAccelerations` utilizes scalar loop variables without intermediate object allocations.
* `computeSeparation` directly computes Euclidean coordinate distances without array allocations, eliminating garbage collector pauses during 60–144 FPS simulations.

---

## 🛠️ Project Structure

```
three-body-dynamics/
├── index.html                # Application entry HTML with GLB preload hints & fonts
├── package.json              # Dependencies and build scripts
├── vercel.json               # Vercel deployment with immutable Cache-Control headers
├── vite.config.js            # Vite build configuration with chunk splitting
├── scripts/
│   ├── optimize-models.py    # Python GLB texture compression & repacking utility
│   └── test-physics-integrity.js  # Automated physics unit test suite
├── public/
│   ├── images/               # Textures and landing page imagery
│   └── models/               # Optimized 3D GLB files (sun.glb, realistic_jupiter.glb, mars.glb)
└── src/
    ├── App.jsx               # Master orchestrator component and simulation lifecycle
    ├── main.jsx              # React root mount
    ├── index.css             # Theme tokens, custom dark scrollbars, and glows
    ├── physics/              # Pure mathematical and physics algorithms
    │   ├── vectorMath.js     # 3D vector arithmetic (pure math, 0 dependencies)
    │   ├── gravity.js        # Newtonian mutual gravity, potential, and fields
    │   ├── integrators.js    # Euler, Velocity Verlet, RK4, step-doubling adaptive
    │   ├── conservation.js   # Energy, momentum, COM, and distance metrics
    │   ├── chaos.js          # Phase-space divergence and Lyapunov calculation
    │   ├── presets.js        # Figure-8, Solar System, Chaos, Lagrange configurations
    │   ├── lagrange.js       # Real-time L1-L5 Lagrange equilibrium point solver
    │   └── index.js          # Barrel export
    ├── constants/            # Physical constants and configuration
    │   ├── bodies.js         # Textures, models, colors, radius, spin rates, trail buffers
    │   ├── cameraModes.js    # 9 camera tracking modes
    │   ├── exportKeys.js     # Telemetry CSV/JSON headers
    │   ├── shortcuts.js      # Hotkey definitions
    │   └── index.js          # Barrel export
    ├── services/             # External integration and export services
    │   ├── aiService.js      # Groq API client with state snapshotting & NLP control
    │   ├── speechService.js  # Web Speech API text-to-speech synthesis
    │   ├── audioService.js   # Procedural Web Audio gravitational wave sonification
    │   └── exportService.js  # CSV/JSON file generation and canvas screenshots
    ├── hooks/                # Custom React hooks
    │   ├── useThreeSimulation.js   # Three.js scene, renderer, particle loop, controls
    │   └── useKeyboardShortcuts.js # Global hotkey listeners
    └── components/           # UI component layer
        ├── common/           # Buttons, numeric inputs, section layouts, toggles
        ├── hud/              # WarningCard, WarningNotificationManager
        ├── overlay/          # Welcome screen, shortcuts modal, WebGL error fallback
        ├── panels/           # Top status bar, bottom transport bar, control panels
        ├── analysis/         # Telemetry drawer & scalable SVG MultiLineChart
        └── chat/             # Groq AI tutor panel & API key configuration modal
```

---

## 🧪 Testing & Validation

The repository includes automated test suites for physics invariants, AI command parsing, and data exports, plus a GitHub Actions CI workflow (`.github/workflows/ci.yml`):

```bash
npm test          # Runs physics, AI service, and export test suites
npm run build     # Verifies production Vite + Tailwind CSS bundle
```

### Verified Test Suites:
1. **Physics & Mathematical Integrity (`scripts/test-physics-integrity.js`)**:
   - Vector arithmetic, zero-allocation potential equivalence, and softening consistency (`SOFTENING_SQ = 1e-4`, finite-difference potential-gradient check).
   - Pair-force symmetry (Newton's 3rd law), linear momentum, and angular momentum conservation.
   - RK4 (4th-order) and Euler (1st-order) convergence rates, Velocity Verlet time reversibility, and adaptive RK4 step-doubling normalized error + bounded step controller.
   - Figure-8 planarity ($z = 0, v_z = 0$) and one-period recurrence ($T \approx 6.3259$, unsoftened).
   - Lagrange CR3BP collinear root residuals ($< 10^{-10}$) and Gascheau stability classification.
   - Chaos twin 6N phase-space separation and Benettin renormalization.
2. **AI Service & Command Parser (`scripts/test-ai-service.js`)**:
   - `<think>` tag stripping, system prompts, telemetry snapshots, natural-language simulation commands, and truthful BYOK configuration status.
3. **Export Service (`scripts/test-export-service.js`)**:
   - Empty history export, CSV header/row alignment, JSON parseability, and non-finite (`NaN`) handling.

---

## ⚡ Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/StrangerLooter/three-body-dynamics.git
cd three-body-dynamics
```

### 2. Install dependencies
```bash
npm install
```

### 3. Setup environment variables (Optional)
```bash
cp .env.example .env
```
Add your free Groq API key in `.env` or configure it directly in the in-app settings (⚙):
```env
VITE_GROQ_API_KEY=your_groq_api_key_here
```

### 4. Start local development server
```bash
npm run dev
```

### 5. Build for production
```bash
npm run build
```

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|---|---|
| `SPACE` | Play / Pause simulation |
| `R` | Reset to initial conditions |
| `F` | Focus camera on selected body |
| `C` | Cycle through 9 camera modes |
| `T` | Toggle Trajectory Trails |
| `V` | Toggle velocity vector arrows |
| `L` | Toggle Lagrange equilibrium points ($L_1–L_5$) |
| `M` | Toggle audio sonification & cosmic drone |
| `A` | Toggle analysis telemetry drawer |
| `?` | Toggle keyboard shortcuts overlay |
| `ESC` | Close active modals / drawers |

---

## 👤 Creator & Academic Supervision

- **Creator & Lead Developer:** **Ram Vishwakarma** — B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal ([GitHub](https://github.com/StrangerLooter))
- **Academic Supervisor:** **Dr. Benoy Kumar Sinha** — Professor, Department of Physics & Electronics, Institute for Excellence in Higher Education (IEHE), Bhopal

*Department of Physics & Electronics, Institute for Excellence in Higher Education (IEHE), Bhopal — 2026*
