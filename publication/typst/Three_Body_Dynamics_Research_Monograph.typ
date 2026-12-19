// Three-Body Dynamics — Technical Research Monograph (Native Typst 0.15 Vector Edition)
// Snapshot commit: 1a7caff (main) + Master Prompt XXI standalone JARVIS update

#set document(
  title: "A Reproducible Web-Based Three-Body Dynamics Laboratory: Technical Research Monograph (Typst Edition)",
  author: "Ram Vishwakarma",
)

#set page(
  paper: "a4",
  margin: (x: 2cm, y: 2cm),
  header: context {
    let p = counter(page).get().first()
    if p > 1 [
      #set text(size: 8pt, style: "italic", fill: rgb("#486581"))
      #if calc.odd(p) [
        #grid(columns: (1fr, 1fr), align(left)[#p], align(right)[Three-Body Dynamics — Research Monograph])
      ] else [
        #grid(columns: (1fr, 1fr), align(left)[Technical Research Monograph (Typst v0.15)], align(right)[#p])
      ]
      #v(-4pt)
      #line(length: 100%, stroke: 0.4pt + rgb("#bcccdc"))
    ]
  },
  footer: context {
    let p = counter(page).get().first()
    if p > 1 [
      #set text(size: 8pt, fill: rgb("#486581"))
      #line(length: 100%, stroke: 0.4pt + rgb("#bcccdc"))
      #v(2pt)
      #align(center)[Page #counter(page).display("1 of 1", both: true) | Commit `1a7caff` + XXI]
    ]
  },
)

#set text(font: ("Liberation Serif", "Times New Roman", "DejaVu Serif"), size: 10pt, fill: rgb("#102a43"))
#set par(justify: true, leading: 0.62em)
#set heading(numbering: "1.1")
#set math.equation(numbering: "(1.1)")

#show heading.where(level: 1): it => {
  pagebreak(weak: true)
  v(4pt)
  text(size: 14pt, weight: "bold", fill: rgb("#102a43"))[#it]
  v(-3pt)
  line(length: 100%, stroke: 0.9pt + rgb("#0b69a3"))
  v(4pt)
}
#show heading.where(level: 2): it => {
  v(8pt)
  text(size: 11pt, weight: "bold", fill: rgb("#0b69a3"))[#it]
  v(2pt)
}

#let eqbox(body) = block(
  fill: rgb("#f8fafc"),
  stroke: 0.45pt + rgb("#bcccdc"),
  inset: (x: 10pt, y: 7pt),
  radius: 2pt,
  width: 100%,
)[#body]

#let keybox(title, body) = block(
  fill: rgb("#ebf8ff"),
  stroke: (left: 3pt + rgb("#0b69a3"), rest: 0.4pt + rgb("#bcccdc")),
  inset: 9pt,
  radius: 2pt,
  width: 100%,
)[
  #text(weight: "bold", fill: rgb("#0b4f6c"))[#title]
  #v(3pt)
  #body
]

// Cover Page
#v(2.6cm)
#align(center)[
  #text(size: 9.5pt, weight: "bold", tracking: 1.5pt, fill: rgb("#0b69a3"))[TECHNICAL RESEARCH MONOGRAPH — NATIVE TYPST 0.15 VECTOR EDITION]
  #v(0.5cm)
  #line(length: 62%, stroke: 1.4pt + rgb("#0b69a3"))
  #v(0.6cm)
  #text(size: 20pt, weight: "bold", fill: rgb("#102a43"))[
    A Reproducible Web-Based \
    Three-Body Dynamics Laboratory
  ]
  #v(0.35cm)
  #text(size: 12.5pt, style: "italic", fill: rgb("#334e68"))[
    Newtonian Simulation, Numerical Validation, Chaos Analysis, \
    and Governed Standalone AI/Voice Interaction
  ]
  #v(0.6cm)
  #line(length: 62%, stroke: 0.9pt + rgb("#bcccdc"))
  #v(1.2cm)
  #text(size: 11.5pt, weight: "bold")[Ram Vishwakarma] \
  Project Creator & Lead Developer \
  B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal \
  #text(style: "italic", size: 9pt, fill: rgb("#486581"))[Email / ORCID: To be confirmed in `AUTHOR_METADATA_TO_CONFIRM.md`]
  #v(0.8cm)
  #text(size: 10.5pt, weight: "bold")[Academic Supervision] \
  Dr. Benoy Kumar Sinha, Professor, Department of Physics & Electronics \
  Institute for Excellence in Higher Education (IEHE), Bhopal, Madhya Pradesh, India \
  #text(style: "italic", size: 9pt, fill: rgb("#486581"))[(Supervisor acknowledgement vs. co-authorship pending explicit confirmation)]
  #v(1.6cm)
  #text(size: 9pt, fill: rgb("#334e68"))[
    Repository: `https://github.com/StrangerLooter/three-body-dynamics` \
    Live URL: `https://three-body-dynamics.vercel.app/` \
    Snapshot Commit: `1a7caff` (`main`) + Master Prompt XXI Standalone JARVIS | December 20, 2026
  ]
]
#v(1.2cm)
#keybox("Integrity Notice")[
  This monograph documents only implemented code, verified mathematical formulations, and executed benchmark outputs. It does *not* claim peer review, novel solutions to the classical three-body problem, General Relativity, gravitational waves, full Solar System ephemeris fidelity, quantum hardware execution, quantum advantage, or unmeasured live-microphone audio latency.
]

#pagebreak()
#outline(title: "Table of Contents", indent: auto)

= Introduction & Research Objectives

The classical gravitational three-body problem asks for the time evolution of three point masses interacting mutually under Newton's law of universal gravitation. Unlike the integrable two-body Kepler problem, arbitrary initial data produce chaotic scattering, close encounters, and mixed regular/chaotic phase spaces without a general closed-form elementary solution.

This project provides a zero-install, browser-based computational-physics laboratory grounded in five objectives: (1) transparent Plummer-softened Newtonian gravity (`softeningSq` $= epsilon^2$); (2) six pure-function integrators verified by convergence order, work--precision, and symplectic defect; (3) explicit model-validity labels (CR3BP, JPL 3-body subset, finite-time Lyapunov estimates); (4) reproducible SHA-256 dataset generation with leak-free grouped splits; and (5) a standalone, governed AI/voice control layer (Project JARVIS) strictly separated from Copilot chat.

= Physical & Mathematical Model

== Newtonian Equations, Softened Hamiltonian & Invariants

For bodies $i in {1, 2, 3}$ with positions $bold(r)_i$, velocities $bold(v)_i$, masses $m_i$, and squared Plummer softening `softeningSq` $= epsilon^2$:

#eqbox[
  $ accent(bold(r), diaer)_i = G sum_(j != i) m_j (bold(r)_j - bold(r)_i) / (norm(bold(r)_j - bold(r)_i)^2 + epsilon^2)^(3\/2) $
]

With canonical momenta $bold(p)_i = m_i bold(v)_i$ and coordinates $bold(q)_i = bold(r)_i$, the system Hamiltonian is:

#eqbox[
  $ H(bold(q), bold(p)) = sum_(i=1)^3 norm(bold(p)_i)^2 / (2 m_i) - G sum_(1 <= i < j <= 3) (m_i m_j) / sqrt(norm(bold(q)_j - bold(q)_i)^2 + epsilon^2) $
]

Linear momentum, angular momentum, center of mass, and guarded relative energy error are computed using the identical softened potential:

#eqbox[
  $ bold(P) = sum_(i=1)^3 m_i bold(v)_i, quad bold(L) = sum_(i=1)^3 bold(r)_i times m_i bold(v)_i, quad bold(R)_"CM" = (sum_(i=1)^3 m_i bold(r)_i) / (sum_(i=1)^3 m_i) $
]

#eqbox[
  $ delta E(t) = abs(E(t) - E(0)) / max(abs(E(0)), E_"scale") $
]

#figure(
  image("../figures/fig01_plummer_softening.png", width: 92%),
  caption: [Analytical Plummer softening comparison: force magnitude (log scale) and potential profile for $epsilon in {0, 0.05, 0.15, 0.30}$.],
)

== Nondimensionalization & CR3BP Equilibria

`src/physics/units.js` supports normalized ($G = 1$) and astronomical (`Msun`, `AU`, `yr`, $G = 4 pi^2$) units via characteristic scales inferred from actual pairwise distances:

#eqbox[
  $ T_* = sqrt(L_*^3 / (G M_*)), quad V_* = L_* / T_*, quad E_* = (G M_*^2) / L_* $
]

In the Circular Restricted Three-Body Problem (CR3BP) rotating barycentric frame ($mu = m_2 / (m_1 + m_2)$):

#eqbox[
  $ Omega(x, y, z) = 1/2 (x^2 + y^2) + (1 - mu) / r_1 + mu / r_2, quad C_J = 2 Omega(x, y, z) - (dot(x)^2 + dot(y)^2 + dot(z)^2) $
]

#eqbox[
  $ mu < mu_"Routh" = 1/2 (1 - sqrt(23 / 27)) approx 0.03852 $
]

#figure(
  image("../figures/fig04_cr3bp_potential.png", width: 72%),
  caption: [CR3BP effective potential contours $Omega(x, y)$ at $mu = 0.20$ showing primaries, exact $L_4, L_5$, and Newton-solved $L_1$--$L_3$.],
)

= Numerical Methods, Variational Equations & Chaos

All integrators in `src/physics/integrators.js` are pure functions never mutating state arrays. Yoshida fourth-order composition uses symmetric Velocity Verlet substeps with:

#eqbox[
  $ w_1 = 1 / (2 - 2^(1\/3)) approx 1.35120719, quad w_0 = -2^(1\/3) w_1 approx -1.70241438 $
]

Discrete symplecticity, weighted adaptive error norm, analytical force Jacobian, Benettin finite-time Lyapunov estimate, and periodic-orbit monodromy residual are defined by:

#eqbox[
  $ cal(D)_"symp" = norm(D Phi_h^top bold(J) D Phi_h - bold(J))_F, quad "err"_w = sqrt(1 / 18 sum_(k=1)^18 (abs(Delta z_k) / ("atol"_k + "rtol" abs(z_k)))^2) $
]

#eqbox[
  $ D bold(f)(bold(q)) = (q^2 + epsilon^2)^(-3\/2) bold(I)_3 - 3 (q^2 + epsilon^2)^(-5\/2) bold(q) bold(q)^top $
]

#eqbox[
  $ lambda_"FT" (T) = 1 / T sum_(k=1)^K ln(d_k / d_0), quad R_T = norm(Phi_T (bold(z)_0) - bold(z)_0), quad bold(M) = D Phi_T (bold(z)_0) $
]

#grid(
  columns: (1fr, 1fr),
  gutter: 10pt,
  figure(image("../figures/fig02_figure_eight.png", width: 100%), caption: [Figure-Eight orbit ($T approx 6.3259$) & energy error.]),
  figure(image("../figures/fig10_chaos_divergence.png", width: 100%), caption: [Twin divergence: Figure-Eight vs. perturbed triple.]),
)

= Verification, Validation & Work--Precision Results

#eqbox[
  $ p approx log_2 (abs(Q(h) - Q(h \/ 2)) / abs(Q(h \/ 2) - Q(h \/ 4))) $
]

#table(
  columns: (1.4fr, 1.1fr, 1.5fr, 0.7fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 5pt,
  text(fill: white, weight: "bold")[Check],
  text(fill: white, weight: "bold")[Expected / Tol.],
  text(fill: white, weight: "bold")[Measured Result],
  text(fill: white, weight: "bold")[Status],
  [Physics integrity suite], [3rd law, softening, traps], [`22/22` passed], [Verified],
  [Kepler convergence ($T=0.8$)], [$p = 1, 2, 4, 4$], [`0.964, 2.000, 4.025, 4.000`], [Verified],
  [Symplectic defect], [Small for V/Y4], [$approx 10^(-11)$ vs. $1.4 times 10^(-5)$ (RK4)], [Verified],
  [Unit scaling equivalence], [50 Yoshida4 steps], [`3.00e-15 AU` diff], [Verified],
  [Variational Jacobian], [Analytic vs central FD], [$< 10^(-8)$], [Verified],
  [Poincaré Hermite refinement], [$O(Delta t^4)$], [`1.60e-3` $arrow.r$ `1.00e-4`], [Verified],
  [Dataset determinism], [Canonical SHA-256], [`23d27dc5...1672b`], [Verified],
  [Python ML suite], [Grouped split & baselines], [`15/15` passed], [Verified],
  [Standalone JARVIS (XXI)], [Chat separation & Hinglish], [`8/8` passed (`23/23` total)], [Verified],
  [*REBOUND cross-validation*], [External C/Python], [Not installed], [*Gap*],
  [*Live-mic STT/TTS WER*], [Hardware audio testbed], [Not measured], [*Gap*],
)

#grid(
  columns: (1fr, 0.92fr),
  gutter: 10pt,
  figure(image("../figures/fig03_convergence_and_energy.png", width: 100%), caption: [Kepler convergence & 9.5-orbit drift.]),
  figure(image("../figures/fig09_work_precision.png", width: 100%), caption: [Work--precision diagram ($T = 2 pi$).]),
)

= Architecture, Datasets, ML & Classical Quantum Demo

Public routes (`/`, `/learn/*`, `/science`, `/guide`) remain free of `three`, `katex`, and `.glb` preloads. `App.jsx` is lazy-loaded on `/app`, with dedicated Web Workers for physics, deterministic dataset generation, and optional Kokoro-82M TTS. Server-side `api/chat.js` keeps `GROQ_API_KEY` out of client bundles.

#figure(image("../figures/fig08_architecture_diagram.png", width: 92%), caption: [System architecture & governance boundaries at commit `1a7caff`.])

*ML Baselines (`tbd-sample-reference-v1`):* Pure-NumPy Ridge (`360` params) and Windowed MLP (`3,442` params) do *not* beat `constant-velocity-v1` or `classical-rk4-ref` on held-out/OOD position RMSE. *Classical Quantum Demo:* Noise-free CPU 1--4 qubit statevector simulator implementing $U_C(gamma) = e^(-i gamma C)$ compiled to `{RZ, CNOT}` (`hardwareExecuted: false`, `quantumAdvantageClaimed: false`).

#grid(
  columns: (1fr, 1fr),
  gutter: 10pt,
  figure(image("../figures/fig05_ml_baselines.png", width: 100%), caption: [Phase 2 ML baselines vs. physics reference.]),
  figure(image("../figures/fig06_quantum_qaoa.png", width: 100%), caption: [Classical QAOA-inspired demo (zero advantage).]),
)

= Standalone Project JARVIS (Master Prompt XIX & XXI)

Master Prompt XXI decoupled Project JARVIS from `ChatPanel.jsx` into a persistent `StandaloneJarvisDock.jsx` sibling in `App.jsx`, guaranteeing: (1) closing Copilot never stops or unmounts JARVIS; (2) zero JARVIS transcripts enter Copilot messages or IndexedDB; (3) dedicated left-side floating orb with distinct `Hide` vs `Stop` controls; (4) `hinglishNormalizer.js` supporting English, Devanagari Hindi, Romanised Hindi, and Hinglish while preserving technical identifiers (`yoshida`, `rk4`, `poincare`, `figureEight`); and (5) `providerRegistry.js` labeling browser STT honestly as `browser-uncertain`.

#figure(image("../figures/fig07_bundle_and_jarvis.png", width: 86%), caption: [Master Prompt XIX optimization results (synthetic dispatch, not live audio latency).])

After Master Prompt XXI, lazy `ChatPanel` dropped further from `424.62 kB` to *`294.82 kB`* (`88.09 kB` gzip), entry `/` stayed *`57.69 kB`* (`17.79 kB` gzip), and all *`23/23` Node test suites* passed in `12 s`.

= Limitations, Future Work & References

*Limitations:* Point-mass Newtonian gravity only (no GR, tides, radiation, or mergers); REBOUND unexecuted; 8-trajectory ML fixture too small for surrogate claims; classical 1--4 qubit quantum demo with zero advantage; live-mic audio/WER unmeasured; no `LICENSE` file at commit `1a7caff`; and pending `AGENTS.md` §3 vs. `vercel.json` `'wasm-unsafe-eval'` CSP review.

*AI-Tool Assistance Disclosure:* AI tools assisted with code auditing, plotting scripts, and Typst typesetting under human direction. AI is not listed as an author.

#set text(size: 8.6pt)
1. Aarseth, S. J. (2003). _Gravitational N-Body Simulations_. Cambridge University Press. \
2. Benettin, G., et al. (1980). _Meccanica_, 15, 9--30. \
3. Chenciner, A., & Montgomery, R. (2000). _Annals of Mathematics_, 152(3), 881--901. \
4. Dormand, J. R., & Prince, P. J. (1980). _J. Comput. Appl. Math._, 6(1), 19--26. \
5. Farhi, E., Goldstone, J., & Gutmann, S. (2014). _arXiv:1411.4028_. \
6. Hairer, E., Lubich, C., & Wanner, G. (2006). _Geometric Numerical Integration_. Springer. \
7. Harris, C. R., et al. (2020). _Nature_, 585, 357--362. \
8. Hunter, J. D. (2007). _Comput. Sci. Eng._, 9(3), 90--95. \
9. Murray, C. D., & Dermott, S. F. (1999). _Solar System Dynamics_. Cambridge University Press. \
10. Park, R. S., et al. (2021). _Astronomical Journal_, 161(3), 105. \
11. Plummer, H. C. (1911). _MNRAS_, 71, 460--470. \
12. Poincaré, H. (1890). _Acta Mathematica_, 13, 1--270. \
13. Rein, H., & Liu, S.-F. (2012). _A&A_, 537, A128. \
14. Valtonen, M., & Karttunen, H. (2006). _The Three-Body Problem_. Cambridge University Press. \
15. Verlet, L. (1967). _Physical Review_, 159(1), 98--103. \
16. Yoshida, H. (1990). _Physics Letters A_, 150(5--7), 262--268.
