// Three-Body Dynamics — Summary Paper (Native Typst 0.15 Vector Edition)
// Snapshot commit: 1a7caff (main) | Author: Ram Vishwakarma (IEHE Bhopal)

#set document(
  title: "A Reproducible Web-Based Three-Body Dynamics Laboratory: Newtonian Simulation, Numerical Validation, and Governed AI-Assisted Interaction",
  author: "Ram Vishwakarma",
)

#set page(
  paper: "a4",
  margin: (x: 1.75cm, y: 1.75cm),
  header: context {
    let p = counter(page).get().first()
    if p > 1 [
      #set text(size: 7.8pt, style: "italic", fill: rgb("#486581"))
      #grid(
        columns: (1fr, 1fr),
        align(left)[Three-Body Dynamics — Summary Paper (Typst Edition)],
        align(right)[Commit `1a7caff` | Draft for Author Review],
      )
      #v(-4pt)
      #line(length: 100%, stroke: 0.4pt + rgb("#bcccdc"))
    ]
  },
  footer: context {
    set text(size: 8pt, fill: rgb("#486581"))
    line(length: 100%, stroke: 0.4pt + rgb("#bcccdc"))
    v(2pt)
    align(center)[Page #counter(page).display("1 of 1", both: true)]
  },
)

#set text(
  font: ("Liberation Serif", "Times New Roman", "DejaVu Serif"),
  size: 9.2pt,
  fill: rgb("#102a43"),
)
#set par(justify: true, leading: 0.56em)
#set heading(numbering: "1.1")
#set math.equation(numbering: "(1)")

#show heading.where(level: 1): it => {
  v(7pt)
  text(size: 11.2pt, weight: "bold", fill: rgb("#102a43"))[#it]
  v(-4pt)
  line(length: 100%, stroke: 0.7pt + rgb("#0b69a3"))
  v(2pt)
}
#show heading.where(level: 2): it => {
  v(5pt)
  text(size: 9.8pt, weight: "bold", fill: rgb("#0b69a3"))[#it]
  v(1pt)
}

#let callout(title, body) = block(
  fill: rgb("#ebf8ff"),
  stroke: (left: 2.5pt + rgb("#0b69a3"), rest: 0.4pt + rgb("#bcccdc")),
  inset: 7pt,
  radius: 2pt,
  width: 100%,
)[
  #text(weight: "bold", fill: rgb("#0b4f6c"), size: 8.6pt)[#title] #h(4pt)
  #text(size: 8.5pt, style: "italic")[#body]
]

#let eqbox(body) = block(
  fill: rgb("#f8fafc"),
  stroke: 0.4pt + rgb("#bcccdc"),
  inset: (x: 8pt, y: 5pt),
  radius: 2pt,
  width: 100%,
)[#body]

// Title Block
#align(center)[
  #text(size: 8pt, weight: "bold", tracking: 1.2pt, fill: rgb("#0b69a3"))[COMPUTATIONAL PHYSICS PREPRINT DRAFT — TYPST VECTOR EDITION]
  #v(5pt)
  #text(size: 15pt, weight: "bold", fill: rgb("#102a43"))[
    A Reproducible Web-Based Three-Body Dynamics Laboratory: \
    Newtonian Simulation, Numerical Validation, and Governed AI-Assisted Interaction
  ]
  #v(6pt)
  #text(size: 9.2pt)[
    *Ram Vishwakarma* (Project Creator & Lead Developer) \
    B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal, Madhya Pradesh, India \
    #text(style: "italic", size: 8.4pt, fill: rgb("#486581"))[
      Academic Supervision: Dr. Benoy Kumar Sinha, Professor, Dept. of Physics & Electronics, IEHE Bhopal (acknowledgement vs. co-authorship pending confirmation)
    ] \
    #text(size: 8pt, fill: rgb("#334e68"))[
      Snapshot: `https://github.com/StrangerLooter/three-body-dynamics` \@ `1a7caff` (`main`) | December 20, 2026 | Not Peer-Reviewed
    ]
  ]
]

#v(4pt)
#callout("Abstract.")[
  *Three-Body Dynamics* is a browser-based computational-physics laboratory that simulates classical Newtonian three-body gravitation with optional Plummer softening (`softeningSq` $= epsilon^2$), integrates motion inside a dedicated Web Worker using six pure-function numerical schemes (Forward Euler, Velocity Verlet, Classical RK4, Yoshida fourth-order composition, adaptive RK4 step-doubling, and Dormand--Prince RK45), and pairs interactive 3D visualization with real-time conservation diagnostics, CR3BP/Lagrange equilibrium analysis, variational Lyapunov estimation, deterministic SHA-256 datasets, and a governed 70-tool AI/voice layer (Project JARVIS). On analytical circular Kepler refinement ($T = 0.8$), observed convergence orders match theory (`0.964` Euler, `2.000` Verlet, `4.025` RK4, `4.000` Yoshida4), with fixed-step symplectic defects near $10^(-11)$ for Verlet/Yoshida4 vs. $1.4 times 10^(-5)$ for RK4. Equivalent dimensional (`Msun`, `AU`, `yr`) and nondimensional ($G = 1$) Sun--Earth--Jupiter propagations agree to $3.00 times 10^(-15)$ `"AU"` over 50 Yoshida4 steps. At commit `1a7caff`, `22/22` Node suites (plus Master Prompt XXI standalone JARVIS tests bringing the workspace total to `23/23`), `15/15` Python `pytest` checks, and `12/12` Playwright E2E tests passed. Exploratory extensions are reported honestly: pure-NumPy ML baselines fail to beat `constant-velocity-v1` or `classical-rk4-ref`; the heuristic adaptive-step seeder records `speedupMeasured: false`; the classical 1--4 qubit quantum demo claims zero quantum advantage; and JARVIS synthetic dispatch (`0.2771 ms/cmd`) does not measure spoken microphone latency.
]

#text(size: 8.4pt)[*Keywords:* three-body problem; Newtonian gravity; symplectic integrators; numerical validation; work--precision; chaos diagnostics; Typst; reproducible scientific software.]

= Introduction & Related Software

The classical gravitational three-body problem asks for the motion of three point masses interacting mutually via Newton's law of gravitation. Unlike the integrable two-body Kepler problem, the general three-body problem exhibits sensitive dependence on initial conditions, close-encounter singularities, and no general closed-form elementary solution. Analytical tractability is restricted to special solutions such as Euler and Lagrange relative equilibria and periodic choreographies such as the equal-mass Figure-Eight orbit.

#table(
  columns: (1.2fr, 0.9fr, 1.4fr, 1.9fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 4.5pt,
  text(fill: white, weight: "bold", size: 8pt)[Software],
  text(fill: white, weight: "bold", size: 8pt)[Runtime],
  text(fill: white, weight: "bold", size: 8pt)[Integrators],
  text(fill: white, weight: "bold", size: 8pt)[Strengths & Honest Trade-Off],
  [*REBOUND*], [C / Python], [IAS15, WHFast, Mercurius], [Research gold standard; requires local setup],
  [*SciPy `solve_ivp`*], [Python], [RK45, DOP853, Radau], [Mature ODEs; no 3D N-body UI or symplectic composition],
  [*Typical WebGL Demos*], [Browser], [Euler / unverified RK4], [Visual polish; often hide `dt`, invariants & scope],
  [*Three-Body Dynamics*], [Browser + tests], [Euler, Verlet, RK4, Yoshida4, SD, DOPRI45], [Zero-install UI, invariants, Validation Lab, JARVIS; *not* a REBOUND replacement],
)

= Physical Model, Hamiltonian & CR3BP Validity

The physics core (`src/physics/gravity.js`, `conservation.js`) models three point masses with optional Plummer softening, strictly distinguishing the softening length $epsilon$ from the stored squared parameter `softeningSq` $= epsilon^2$. Exact overlap at $epsilon^2 = 0$ raises `PhysicsSingularityError`.

#eqbox[
  $ accent(bold(r), diaer)_i = G sum_(j != i) m_j (bold(r)_j - bold(r)_i) / (norm(bold(r)_j - bold(r)_i)^2 + epsilon^2)^(3\/2) $ <eq:newton>
]

Letting $bold(q)_i = bold(r)_i$ and canonical momenta $bold(p)_i = m_i bold(v)_i$, the softened Hamiltonian and guarded relative energy error are:

#eqbox[
  $ H(bold(q), bold(p)) = sum_(i=1)^3 norm(bold(p)_i)^2 / (2 m_i) - G sum_(1 <= i < j <= 3) (m_i m_j) / sqrt(norm(bold(q)_j - bold(q)_i)^2 + epsilon^2), quad delta E(t) = abs(E(t) - E(0)) / max(abs(E(0)), E_"scale") $ <eq:ham>
]

#grid(
  columns: (1fr, 0.72fr),
  gutter: 10pt,
  figure(
    image("../figures/fig01_plummer_softening.png", width: 100%),
    caption: [Plummer softening force & potential for $epsilon in {0, 0.05, 0.15, 0.30}$.],
  ),
  figure(
    image("../figures/fig04_cr3bp_potential.png", width: 100%),
    caption: [CR3BP effective potential $Omega(x, y)$ at $mu = 0.20$.],
  ),
)

In the Circular Restricted Three-Body Problem (CR3BP) rotating barycentric frame ($mu = m_2 / (m_1 + m_2)$), the normalized effective potential and Jacobi constant are:

#eqbox[
  $ Omega(x, y, z) = 1/2 (x^2 + y^2) + (1 - mu) / r_1 + mu / r_2, quad C_J = 2 Omega(x, y, z) - (dot(x)^2 + dot(y)^2 + dot(z)^2) $ <eq:cr3bp>
]

Linear stability of the equilateral equilibria $L_4, L_5$ requires Routh's criterion:

#eqbox[
  $ mu < mu_"Routh" = 1/2 (1 - sqrt(23 / 27)) approx 0.03852 $ <eq:routh>
]

When circular primary motion or $m_3 << m_1 + m_2$ fails, the UI explicitly labels `JACOBI C_J (EST.)`. *Physical disclaimers:* Newtonian point-mass gravity omits General Relativity, tides, radiation pressure, and mergers. SpaceGrid renders bounded scalar Newtonian potential relief (not Einsteinian curvature), and Web Audio is procedural telemetry sonification (not gravitational waves).

= Numerical Integration & Variational Equations

All six integrators in `src/physics/integrators.js` are pure functions: Forward Euler (order 1), Velocity Verlet (order 2, symplectic), Classical RK4 (order 4), Yoshida4 (order 4, symplectic with weights $w_1 = (2 - 2^(1\/3))^(-1) approx 1.3512$ and $w_0 = -2^(1\/3) w_1 approx -1.7024$), adaptive RK4 step-doubling, and Dormand--Prince 5(4) (`stepDOPRI45`). Discrete symplecticity is audited via $cal(D)_"symp" = norm(D Phi_h^top bold(J) D Phi_h - bold(J))_F$. Adaptive stepping accepts when weighted 6N RMS error $"err"_w < 1$, which generically breaks symplecticity.

To prevent saturation of unrenormalized twin divergence, `src/physics/variational.js` integrates the exact analytical Jacobian of $bold(f)(bold(q)) = bold(q) / (q^2 + epsilon^2)^(3\/2)$ alongside the finite-time Lyapunov estimate (FTLE):

#eqbox[
  $ D bold(f)(bold(q)) = (q^2 + epsilon^2)^(-3\/2) bold(I)_3 - 3 (q^2 + epsilon^2)^(-5\/2) bold(q) bold(q)^top, quad lambda_"FT" (T) = 1 / T sum_(k=1)^K ln(d_k / d_0) $ <eq:jac>
]

#grid(
  columns: (1fr, 1fr),
  gutter: 10pt,
  figure(
    image("../figures/fig02_figure_eight.png", width: 100%),
    caption: [Figure-Eight choreography ($T approx 6.3259$) & Yoshida4 energy error.],
  ),
  figure(
    image("../figures/fig10_chaos_divergence.png", width: 100%),
    caption: [Twin divergence ($d_0 = 10^(-8)$): Figure-Eight vs. perturbed triple.],
  ),
)

= Verification, Convergence & Work--Precision Results

Convergence order $p$ is measured via timestep refinement across $h, h\/2, h\/4, h\/8$ on the analytical circular two-body Kepler problem ($T = 0.8$):

#eqbox[
  $ p approx log_2 (abs(Q(h) - Q(h \/ 2)) / abs(Q(h \/ 2) - Q(h \/ 4))) $ <eq:order>
]

#table(
  columns: (1.5fr, 1.1fr, 1.5fr, 0.7fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 4pt,
  text(fill: white, weight: "bold", size: 8pt)[Check / Integrator],
  text(fill: white, weight: "bold", size: 8pt)[Expected / Tol.],
  text(fill: white, weight: "bold", size: 8pt)[Measured Result (`1a7caff`)],
  text(fill: white, weight: "bold", size: 8pt)[Status],
  [Euler / Verlet / RK4 / Yoshida4], [$p = 1, 2, 4, 4$], [`0.964 / 2.000 / 4.025 / 4.000`], [Verified],
  [Symplectic defect (V, Y4 vs RK4)], [Small / near zero], [$approx 10^(-11)$ vs. $1.4 times 10^(-5)$], [Verified],
  [Unit scaling (`AU/Msun/yr` vs $G=1$)], [Short-interval match], [$3.00 times 10^(-15)$ `"AU"` (50 steps)], [Verified],
  [Variational Jacobian vs central FD], [$< 10^(-8)$], [$< 10^(-8)$], [Verified],
  [Poincaré cubic Hermite refinement], [$O(Delta t^4)$], [`1.60e-3` (`0.08`) $arrow.r$ `1.00e-4` (`0.02`)], [Verified],
  [Close-encounter DOPRI45 vs RK4], [Lower max $|Delta E|$], [`6.64e-6` vs. `4.41e-2` ($approx 6600 times$)], [Verified],
  [*REBOUND cross-validation*], [External C/Python], [Not installed in runtime], [*Gap*],
)

#grid(
  columns: (1fr, 0.9fr),
  gutter: 10pt,
  figure(
    image("../figures/fig03_convergence_and_energy.png", width: 100%),
    caption: [Kepler convergence order & 9.5-orbit energy drift ($Delta t = 0.05$).],
  ),
  figure(
    image("../figures/fig09_work_precision.png", width: 100%),
    caption: [Work--precision diagram ($T = 2 pi$, effective RHS evals).],
  ),
)

The `solarSystemJPL` preset (`Sun--Jupiter--Mars`) initializes from a NASA/JPL DE441 snapshot at `J2000.0` and represents only a *three-body subset*, not a full Solar System ephemeris.

= Architecture, Datasets & Exploratory Modules

Public routes (`/`, `/learn/*`, `/science`, `/guide`) remain free of `three`, `katex`, and `.glb` preloads; `App.jsx` is lazy-loaded on `/app`, and Web Workers isolate physics, dataset generation, and optional Kokoro-82M TTS. Server-side `api/chat.js` keeps `GROQ_API_KEY` out of client bundles.

#figure(
  image("../figures/fig08_architecture_diagram.png", width: 88%),
  caption: [System architecture and governance boundaries at commit `1a7caff`.],
)

*ML Baselines (`tbd-sample-reference-v1`, SHA-256 `23d27dc5...1672b`):* On 8 deterministic trajectories (`4` train, `1` val, `1` test, `1` OOD, `1` preserved singularity fixture), neither pure-NumPy model beats `constant-velocity-v1` or `classical-rk4-ref` on held-out/OOD position RMSE, and the heuristic adaptive-step seeder reports `speedupMeasured: false`.

#table(
  columns: (1.5fr, 0.6fr, 0.8fr, 0.8fr, 0.8fr, 0.8fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 4pt,
  text(fill: white, weight: "bold", size: 8pt)[Model ID],
  text(fill: white, weight: "bold", size: 8pt)[Params],
  text(fill: white, weight: "bold", size: 8pt)[Test RMSE],
  text(fill: white, weight: "bold", size: 8pt)[OOD RMSE],
  text(fill: white, weight: "bold", size: 8pt)[Test max $|Delta E|$],
  text(fill: white, weight: "bold", size: 8pt)[OOD max $|Delta E|$],
  [`classical-rk4-ref`], [0], [`1.451e-11`], [`4.683e-05`], [`4.519e-14`], [`4.408e-02`],
  [`constant-velocity-v1`], [0], [`1.666e-03`], [`3.301e-02`], [`4.978e-03`], [`8.307e+00`],
  [`windowed-seq-mlp-v1`], [3,442], [`3.690e-02`], [`8.722e-02`], [`4.250e-01`], [`3.924e+00`],
  [`ridge-transition-v1`], [360], [`5.848e-02`], [`2.243e+00`], [`8.222e-01`], [`1.133e+04`],
)

*Classical Quantum Demo (`src/features/quantum-lab/`):* Exact noise-free CPU statevector simulator (1--4 qubits) implementing a 2--3 qubit QAOA-inspired demo ($U_C(gamma) = e^(-i gamma C)$ compiled to `{RZ, CNOT}`). Both `hardwareExecuted` and `quantumAdvantageClaimed` are strictly `false`.

#grid(
  columns: (1fr, 1fr),
  gutter: 10pt,
  figure(
    image("../figures/fig05_ml_baselines.png", width: 100%),
    caption: [Phase 2 ML baselines vs. classical reference solvers.],
  ),
  figure(
    image("../figures/fig06_quantum_qaoa.png", width: 100%),
    caption: [Classical CPU QAOA-inspired toy demo (zero advantage).],
  ),
)

= Project JARVIS, Standalone Upgrade & Performance

Project JARVIS (`src/features/agent-control/`) governs *70 allowlisted in-app tools* and *6 workflows* (not OS control). Master Prompt XIX (`1a7caff`) fixed TTS playback completion races (`D-1`), added `voiceEpoch` guards (`D-2`), hardened `ttsWorker.js` (`D-3`), and lazy-loaded four research tools (`D-5`). Master Prompt XXI then lifted JARVIS out of `ChatPanel.jsx` into a persistent `StandaloneJarvisDock.jsx` sibling in `App.jsx` with zero Copilot transcript writes, zero IndexedDB storage, and Hindi/Hinglish/Devanagari normalization (`hinglishNormalizer.js`), shrinking lazy `ChatPanel` further from `424.62 kB` to **`294.82 kB`**.

#figure(
  image("../figures/fig07_bundle_and_jarvis.png", width: 82%),
  caption: [Master Prompt XIX bundle & synthetic dispatch benchmarks (not spoken audio latency).],
)

*Privacy & Hardware Caveat:* Browser `SpeechRecognition` may use vendor cloud services. `0.2771 ms/cmd` and `p50=0.21 ms / p95=0.7 ms` measure synthetic/mock dispatch --- *not* real microphone acoustics, Indian-English STT WER, or Kokoro-82M WASM download time (`21.6 MB`).

= Limitations, Availability & Conclusion

*Limitations:* Point-mass Newtonian gravity only (no GR, tides, radiation, or mergers); REBOUND cross-validation unexecuted; small 8-trajectory ML fixture; classical 1--4 qubit quantum demo with zero advantage; unmeasured real-mic audio hardware; no `LICENSE` file at commit `1a7caff`; and pending `AGENTS.md` §3 vs. `vercel.json` `'wasm-unsafe-eval'` CSP review.

*Conclusion & Future Work:* *Three-Body Dynamics* demonstrates a reproducible browser-native three-body laboratory with explicit invariants, honest exploratory baselines, and a standalone governed voice-control layer. Next steps are offline REBOUND cross-validation, expanding `tbd-sample-reference-v1`, real-microphone STT/TTS benchmarking, licensing/CSP decisions, and confirming author metadata in `publication/AUTHOR_METADATA_TO_CONFIRM.md`.

*AI-Tool Assistance Disclosure:* AI assistants helped audit files, script figures, and typeset manuscripts under human direction. All quantitative claims trace to repository artifacts; AI is not listed as an author.

= References

#set text(size: 8.1pt)
#par(hanging-indent: 1.2em, first-line-indent: 0em)[
1. Aarseth, S. J. (2003). _Gravitational N-Body Simulations_. Cambridge University Press. \
2. Benettin, G., Galgani, L., Giorgilli, A., & Strelcyn, J.-M. (1980). Lyapunov characteristic exponents for smooth dynamical systems. _Meccanica_, 15, 9--30. \
3. Chenciner, A., & Montgomery, R. (2000). A remarkable periodic solution of the three-body problem in the case of equal masses. _Annals of Mathematics_, 152(3), 881--901. \
4. Dormand, J. R., & Prince, P. J. (1980). A family of embedded Runge-Kutta formulae. _J. Comput. Appl. Math._, 6(1), 19--26. \
5. Farhi, E., Goldstone, J., & Gutmann, S. (2014). A Quantum Approximate Optimization Algorithm. _arXiv:1411.4028_. \
6. Hairer, E., Lubich, C., & Wanner, G. (2006). _Geometric Numerical Integration_ (2nd ed.). Springer. \
7. Harris, C. R., et al. (2020). Array programming with NumPy. _Nature_, 585, 357--362. \
8. Hunter, J. D. (2007). Matplotlib: A 2D graphics environment. _Comput. Sci. Eng._, 9(3), 90--95. \
9. Murray, C. D., & Dermott, S. F. (1999). _Solar System Dynamics_. Cambridge University Press. \
10. Park, R. S., et al. (2021). The JPL Planetary and Lunar Ephemerides DE440 and DE441. _Astronomical Journal_, 161(3), 105. \
11. Plummer, H. C. (1911). On the problem of distribution in globular star clusters. _MNRAS_, 71, 460--470. \
12. Poincaré, H. (1890). Sur le problème des trois corps et les équations de la dynamique. _Acta Mathematica_, 13, 1--270. \
13. Rein, H., & Liu, S.-F. (2012). REBOUND: an open-source multi-purpose N-body code. _A&A_, 537, A128. \
14. Valtonen, M., & Karttunen, H. (2006). _The Three-Body Problem_. Cambridge University Press. \
15. Verlet, L. (1967). Computer "Experiments" on Classical Fluids. I. _Physical Review_, 159(1), 98--103. \
16. Yoshida, H. (1990). Construction of higher order symplectic integrators. _Physics Letters A_, 150(5--7), 262--268.
]
