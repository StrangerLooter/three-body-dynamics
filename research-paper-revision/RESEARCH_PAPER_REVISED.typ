// Three-Body Dynamics — Revised Authoritative Research Paper (Master Prompt XXII)
// Native Typst 0.15 Vector Edition | Commit: 2236fb0f66c5b2e5b704ef352f2d93e42d93794d (main)

#set document(
  title: "An Interactive Computational Framework for Numerical Simulation, Verification, and Analysis of Newtonian Three-Body Dynamics",
  author: "Ram Vishwakarma",
)

#set page(
  paper: "a4",
  margin: (x: 1.8cm, y: 1.8cm),
  header: context {
    let p = counter(page).get().first()
    if p > 1 [
      #set text(size: 7.8pt, style: "italic", fill: rgb("#486581"))
      #grid(
        columns: (1fr, 1fr),
        align(left)[Three-Body Dynamics — Revised Research Paper (XXII)],
        align(right)[Commit `2236fb0` | Draft for Author Review],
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

#set text(font: ("Liberation Serif", "Times New Roman", "DejaVu Serif"), size: 9.2pt, fill: rgb("#102a43"))
#set par(justify: true, leading: 0.56em)
#set heading(numbering: "1.1")
#set math.equation(numbering: "(1)")

#show heading.where(level: 1): it => {
  v(7pt)
  text(size: 11.4pt, weight: "bold", fill: rgb("#102a43"))[#it]
  v(-4pt)
  line(length: 100%, stroke: 0.75pt + rgb("#0b69a3"))
  v(2pt)
}
#show heading.where(level: 2): it => {
  v(5pt)
  text(size: 9.7pt, weight: "bold", fill: rgb("#0b69a3"))[#it]
  v(1pt)
}

#let callout(title, body) = block(
  fill: rgb("#ebf8ff"),
  stroke: (left: 2.6pt + rgb("#0b69a3"), rest: 0.4pt + rgb("#bcccdc")),
  inset: 7pt,
  radius: 2pt,
  width: 100%,
)[
  #text(weight: "bold", fill: rgb("#0b4f6c"), size: 8.6pt)[#title] #h(4pt)
  #text(size: 8.4pt, style: "italic")[#body]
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
  #text(size: 7.9pt, weight: "bold", tracking: 1.2pt, fill: rgb("#0b69a3"))[COMPUTATIONAL PHYSICS RESEARCH PAPER — REVISED EDITION (MASTER PROMPT XXII)]
  #v(5pt)
  #text(size: 14.8pt, weight: "bold", fill: rgb("#102a43"))[
    An Interactive Computational Framework for Numerical Simulation, \
    Independent Verification, and Analysis of Newtonian Three-Body Dynamics
  ]
  #v(6pt)
  #text(size: 9.1pt)[
    *Ram Vishwakarma* (Project Creator & Lead Developer) \
    B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal, Madhya Pradesh, India \
    #text(size: 8.1pt, fill: rgb("#0b69a3"))[
      ORCID: #link("https://orcid.org/0009-0002-8666-0722")[`https://orcid.org/0009-0002-8666-0722`] \
      Correspondence: #link("mailto:rv324102@gmail.com")[rv324102\@gmail.com] #h(6pt) | #h(6pt) #link("mailto:ramv324527@gmail.com")[ramv324527\@gmail.com]
    ] \
    #text(style: "italic", size: 8.2pt, fill: rgb("#486581"))[
      Academic Supervision: Dr. Benoy Kumar Sinha, Professor, Department of Physics & Electronics, IEHE Bhopal (acknowledgement vs. co-authorship pending confirmation)
    ] \
    #text(size: 7.9pt, fill: rgb("#334e68"))[
      Repository: `https://github.com/StrangerLooter/three-body-dynamics` \@ `2236fb0` (`main`) | December 20, 2026 | Not Peer-Reviewed
    ]
  ]
]

#v(4pt)
#callout("Abstract.")[
  *Three-Body Dynamics* is a browser-based computational framework for simulating, visualizing, verifying, and analyzing classical Newtonian three-body gravitation with optional Plummer softening (`softeningSq` $= epsilon^2$). All numerical integration executes on the *CPU* inside a dedicated JavaScript Web Worker using six pure-function schemes (Forward Euler, Velocity Verlet, Classical RK4, Yoshida fourth-order composition, adaptive RK4 step-doubling, and Dormand--Prince 5(4)), while Three.js WebGL handles 3D visualization only. This revised paper cross-validates the core algorithms independently using *SciPy `solve_ivp` (`DOP853`, `rtol` $= 10^(-13)$, `atol` $= 10^(-14)$)* and the exact analytical Kepler equation $M = E - e sin E$ ($e = 0.5$). On eccentric Kepler refinement ($N = 100$--$800$), observed convergence orders match theory (`2.002` Verlet, `4.133` RK4, `3.997` Yoshida4), and Verlet/Yoshida4 conserve angular momentum to machine precision ($< 9 times 10^(-16)$). On the Chenciner--Montgomery Figure-Eight choreography ($T = 6.32591398$), Yoshida4 ($N = 1200$) matches SciPy `DOP853` to $3.11 times 10^(-8)$ with one-period recurrence $6.76 times 10^(-8)$, while Plummer softening $epsilon = 0.05$ shifts the physical trajectory by $0.0801$. Equal-mass Lagrange rigid rotation closes to $3.19 times 10^(-13)$ yet is linearly unstable under Gascheau's criterion ($K = 1\/3 > 1\/27$). Exploratory ML baselines, a classical 1--4 qubit quantum demo, and standalone governed voice control (Project JARVIS) are reported with explicit limitations. No General Relativity, REBOUND run, or quantum advantage is claimed.
]

#text(size: 8.3pt)[*Keywords:* three-body problem; Newtonian gravity; symplectic integration; SciPy cross-validation; Kepler equation; Gascheau stability; Plummer softening; reproducible scientific software.]

= Introduction, Framing & Related Software

The general classical three-body problem admits no closed-form elementary solution and exhibits sensitive dependence on initial conditions and close-encounter singularities (Poincaré, 1890; Valtonen & Karttunen, 2006). Rather than claiming any novel analytical solution, this project provides *an interactive computational framework for numerical simulation, visualization, validation, and analysis of Newtonian three-body dynamics* with explicit model boundaries.

#table(
  columns: (1.2fr, 0.85fr, 1.4fr, 1.95fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 4.2pt,
  text(fill: white, weight: "bold", size: 7.9pt)[Software],
  text(fill: white, weight: "bold", size: 7.9pt)[Execution],
  text(fill: white, weight: "bold", size: 7.9pt)[Integrators],
  text(fill: white, weight: "bold", size: 7.9pt)[Positioning & Trade-Off],
  [*REBOUND* (Rein & Liu, 2012)], [C / Python (CPU)], [IAS15, WHFast, Mercurius], [Research gold standard; requires local install],
  [*SciPy `solve_ivp`* (Virtanen, 2020)], [Python (CPU)], [DOP853, RK45, Radau], [Used here as independent reference cross-check],
  [*Typical WebGL Demos*], [Browser], [Euler / unverified RK4], [Visual focus; often hide `dt` & invariants],
  [*Three-Body Dynamics*], [Browser CPU Worker + WebGL UI], [Euler, Verlet, RK4, Yoshida4, SD, DOPRI45], [Zero-install education & validation lab; *not* a replacement for REBOUND or DE441],
)

*Execution clarification:* All ODE integration runs on the *CPU* inside `src/workers/physicsWorker.js` (`src/physics/*.js`). Three.js WebGL is used strictly for 3D rendering, *not* GPU-accelerated numerical integration.

= Mathematical Model, Softening & Stability Criteria

For bodies $i in {1, 2, 3}$ with positions $bold(r)_i$, velocities $bold(v)_i$, masses $m_i$, and squared Plummer softening parameter `softeningSq` $= epsilon^2$ (Plummer, 1911):

#eqbox[
  $ accent(bold(r), diaer)_i = G sum_(j != i) m_j (bold(r)_j - bold(r)_i) / (norm(bold(r)_j - bold(r)_i)^2 + epsilon^2)^(3\/2), quad H(bold(q), bold(p)) = sum_(i=1)^3 norm(bold(p)_i)^2 / (2 m_i) - G sum_(1 <= i < j <= 3) (m_i m_j) / sqrt(norm(bold(q)_j - bold(q)_i)^2 + epsilon^2) $ <eq:model>
]

Total energy $E = H$, linear momentum $bold(P) = sum_i m_i bold(v)_i$, angular momentum $bold(L) = sum_i bold(r)_i times m_i bold(v)_i$, and guarded relative energy error $delta_E (t) = abs(E(t) - E(0)) \/ max(abs(E(0)), E_"scale")$ are computed using the identical `softeningSq` parameter in `src/physics/conservation.js`. At $epsilon^2 = 0$, exact overlap raises `PhysicsSingularityError`.

== Softening Changes the Physical Model

Softening is *not* a harmless numerical parameter: it modifies the force law at separations $r lt.tilde epsilon$. Table 1 and Figure 1 quantify the 1-period Figure-Eight trajectory shift $norm(bold(r)_epsilon - bold(r)_0)_2$ computed with `SciPy DOP853` (`rtol` $= 10^(-13)$, `atol` $= 10^(-14)$).

#grid(
  columns: (1fr, 0.92fr),
  gutter: 10pt,
  figure(image("../publication/figures/fig01_plummer_softening.png", width: 100%), caption: [Plummer force & potential profiles ($epsilon in {0, 0.05, 0.15, 0.30}$).]),
  figure(image("FIGURES/fig_softening_sensitivity.png", width: 100%), caption: [Figure-Eight physical trajectory shift vs. unsoftened ($epsilon = 0$).]),
)

#table(
  columns: (1fr, 1fr, 1.2fr, 1.2fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 3.8pt,
  text(fill: white, weight: "bold", size: 7.9pt)[Softening $epsilon$],
  text(fill: white, weight: "bold", size: 7.9pt)[`softeningSq` ($epsilon^2$)],
  text(fill: white, weight: "bold", size: 7.9pt)[Max Shift $norm(bold(r)_epsilon - bold(r)_0)_2$],
  text(fill: white, weight: "bold", size: 7.9pt)[Final Shift ($t = T$)],
  [`0.001`], [`1.0e-6`], [`3.224e-05`], [`2.175e-05`],
  [`0.010`], [`1.0e-4`], [`3.223e-03`], [`2.168e-03`],
  [`0.050`], [`2.5e-3`], [`8.007e-02`], [`5.021e-02`],
  [`0.150`], [`2.25e-2`], [`7.142e-01`], [`2.499e-01`],
)

== Lagrange Equilibria: Equal-Mass Gascheau vs. CR3BP Routh Stability

It is essential *not* to conflate the equal-mass equilateral triangle with the restricted Trojan regime:
- *General equal-mass equilateral triangle* ($m_1 = m_2 = m_3 = 1, s = 1, omega = sqrt(3), T = 2 pi \/ sqrt(3) approx 3.6276$): rigid rotation closes to $3.19 times 10^(-13)$ under `SciPy DOP853`, confirming it is an *exact* periodic solution. However, Gascheau's parameter is $K = (m_1 m_2 + m_2 m_3 + m_3 m_1) \/ (m_1 + m_2 + m_3)^2 = 1\/3 approx 0.3333 > 1\/27 approx 0.0370$, so the equal-mass configuration is *linearly unstable*.
- *CR3BP restricted Trojan regime* ($m_3 << m_1 + m_2$, circular primaries, $mu = m_2 \/ (m_1 + m_2)$): linear stability of $L_4, L_5$ requires Routh's criterion $mu < mu_"Routh" = 1/2 (1 - sqrt(23\/27)) approx 0.03852$, and the Jacobi constant $C_J = 2 Omega(x, y, z) - (dot(x)^2 + dot(y)^2 + dot(z)^2)$ is valid only when circular primary assumptions hold (otherwise labeled `JACOBI C_J (EST.)`).

*Visualization disclaimers:* SpaceGrid renders bounded scalar Newtonian potential relief (not Einsteinian spacetime curvature). Procedural Web Audio is telemetry sonification (not gravitational-wave detection).

= Independent Verification & Cross-Validation (`SciPy DOP853`)

Because `REBOUND` is not installed in this environment, independent cross-validation uses `scipy.integrate.solve_ivp` (`method="DOP853"`, `rtol` $= 10^(-13)$, `atol` $= 10^(-14)$, SciPy `1.18.1`, Python `3.13.15`, NumPy `2.5.3`) saved with SHA-256 `66b646a1ded4d051` in `research-paper-revision/EXPERIMENT_RESULTS/results_xxii.json`.

== Analytical Eccentric Kepler Verification ($e = 0.5$)

For the equal-mass two-body eccentric orbit ($m_1 = m_2 = 0.5, G = 1, a = 1, e = 0.5, T = 2 pi$), the exact reference solves Kepler's equation $M = E - e sin E$ via Newton--Raphson to tolerance $10^(-14)$. `SciPy DOP853` matches the analytical solution to *`4.508e-12`* over 1 full orbit (`nfev = 1307`). Observed order is computed as $p_"obs" = ln(e(h) \/ e(h\/2)) \/ ln 2$.

#grid(
  columns: (1fr, 0.88fr),
  gutter: 10pt,
  figure(image("FIGURES/fig_kepler_eccentric.png", width: 100%), caption: [Analytical vs. numerical eccentric Kepler ($e = 0.5$) & SciPy error.]),
  figure(image("FIGURES/fig_convergence_eccentric.png", width: 100%), caption: [Log--log timestep refinement ($N = 100, 200, 400, 800$).]),
)

#table(
  columns: (1fr, 0.6fr, 1.0fr, 1.0fr, 1.0fr, 0.8fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 3.8pt,
  text(fill: white, weight: "bold", size: 7.8pt)[Method],
  text(fill: white, weight: "bold", size: 7.8pt)[Exp. $p$],
  text(fill: white, weight: "bold", size: 7.8pt)[Pos. Err ($N=800$)],
  text(fill: white, weight: "bold", size: 7.8pt)[Max $delta_E$ ($N=800$)],
  text(fill: white, weight: "bold", size: 7.8pt)[Max $norm(Delta bold(L))$ ($N=800$)],
  text(fill: white, weight: "bold", size: 7.8pt)[Last $p_"obs"$],
  [Forward Euler], [1], [`1.399e+00`], [`1.156e-01`], [`9.581e-03`], [`0.642`\*],
  [Velocity Verlet], [2], [`2.765e-03`], [`1.677e-04`], [`3.886e-16`], [`2.002`],
  [Classical RK4], [4], [`7.850e-08`], [`4.841e-09`], [`3.035e-11`], [`4.133`],
  [Yoshida4], [4], [`6.394e-07`], [`3.648e-08`], [`8.882e-16`], [`3.997`],
)
#text(size: 7.6pt, style: "italic", fill: rgb("#486581"))[\*Euler at $e=0.5$ is still pre-asymptotic at $N=800$ due to strong periapsis curvature; Verlet and Yoshida4 preserve angular momentum to machine precision.]

== Figure-Eight Cross-Validation vs. `SciPy DOP853` ($N = 1200$ steps)

Using the published Chenciner--Montgomery (2000) initial conditions ($m_i = 1, G = 1, T = 6.32591398, E_0 = -1.28714199, norm(bold(L)_0) = 0, norm(bold(P)_0) = 0$), `SciPy DOP853` (`nfev = 2951`) achieves one-period recurrence `5.025e-08` and max $delta_E$ `1.406e-12`.

#grid(
  columns: (1fr, 1.05fr),
  gutter: 10pt,
  figure(image("FIGURES/fig_scipy_crossval.png", width: 100%), caption: [Figure-Eight position discrepancy vs. `SciPy DOP853` ($N=1200$).]),
  figure(image("../publication/figures/fig10_chaos_divergence.png", width: 100%), caption: [Unrenormalized twin divergence ($d_0 = 10^(-8)$): Figure-Eight vs. perturbed triple.]),
)

#table(
  columns: (1fr, 1.15fr, 1.15fr, 1.15fr, 1fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 3.8pt,
  text(fill: white, weight: "bold", size: 7.8pt)[Integrator ($Delta t = T\/1200$)],
  text(fill: white, weight: "bold", size: 7.8pt)[Max Diff vs DOP853],
  text(fill: white, weight: "bold", size: 7.8pt)[Final Diff ($t=T$)],
  text(fill: white, weight: "bold", size: 7.8pt)[1-Period Recurrence],
  text(fill: white, weight: "bold", size: 7.8pt)[Max Rel. $delta_E$],
  [Velocity Verlet], [`2.524e-04`], [`7.820e-05`], [`7.825e-05`], [`1.638e-05`],
  [Classical RK4], [`7.317e-09`], [`4.340e-09`], [`4.615e-08`], [`1.083e-10`],
  [Yoshida4], [`3.109e-08`], [`1.769e-08`], [`6.755e-08`], [`1.503e-09`],
)

*Repository benchmarks at `2236fb0`:* Unit-scaling equivalence (`Msun`, `AU`, `yr` vs $G = 1$, 50 Yoshida4 steps) matches to `3.00e-15` AU; analytical variational Jacobian $D bold(f)(bold(q)) = (q^2 + epsilon^2)^(-3\/2) bold(I)_3 - 3(q^2 + epsilon^2)^(-5\/2) bold(q) bold(q)^top$ matches central finite differences to $< 10^(-8)$; Poincaré cubic Hermite refinement scales as $O(Delta t^4)$ (`1.60e-3` at `0.08` $arrow.r$ `1.00e-4` at `0.02`); and adaptive `DOPRI45` reduces close-encounter `chaos` max $|Delta E|$ from `4.41e-2` (fixed RK4) to `6.64e-6` ($approx 6600 times$). All reported Lyapunov exponents are *finite-time estimates ($lambda_"FT"$)*, not converged asymptotic MLEs.

= Exploratory Modules, Standalone JARVIS & Limitations

- *Dataset & ML Baselines (`tbd-sample-reference-v1`, SHA-256 `23d27dc5...1672b`):* 8 deterministic trajectories (`4` train, `1` val, `1` test, `1` OOD, `1` preserved singularity fixture). Pure-NumPy Ridge (`360` params, OOD RMSE `2.243`) and Windowed MLP (`3,442` params, OOD RMSE `0.0872`) do *not* beat `constant-velocity-v1` (`0.0330`) or `classical-rk4-ref` (`4.68e-5`). Heuristic adaptive-step seeding reports `speedupMeasured: false`.
- *Classical Quantum Demo (`src/features/quantum-lab/`):* Exact noise-free CPU 1--4 qubit statevector simulator implementing a 2--3 qubit QAOA-inspired demo ($U_C(gamma) = e^(-i gamma C)$). Both `hardwareExecuted` and `quantumAdvantageClaimed` are strictly `false`.
- *Standalone Project JARVIS (`b114437`):* Persistent `StandaloneJarvisDock.jsx` sibling outside `ChatPanel.jsx` with *70 allowlisted in-app tools*, zero Copilot chat writes, zero IndexedDB storage, and Hindi/Hinglish/Devanagari normalization (`hinglishNormalizer.js`). Browser STT is labeled `browser-uncertain` (may use cloud services); live microphone WER and cold-start Kokoro-82M WASM download (`21.6 MB`) remain unmeasured.
- *Verification Totals (`2236fb0`):* `23/23` Node suites, `15/15` Python `pytest` checks, and `12/12` headless Playwright E2E tests passed. Entry `/` stays `57.69 kB` (`17.79 kB` gzip); lazy `ChatPanel` dropped to `294.82 kB` (`88.09 kB` gzip).

*Limitations & Code Availability:* Point-mass Newtonian gravity only (no GR, tides, radiation, or mergers); `REBOUND` not installed; JPL DE441 preset is a 3-body Sun--Jupiter--Mars subset at `J2000.0`; no `LICENSE` file is present at commit `2236fb0`; and `vercel.json`'s `'wasm-unsafe-eval'` CSP directive awaits owner sign-off against `AGENTS.md` §3.

*AI-Tool Assistance Disclosure:* AI coding/drafting tools assisted with auditing, experiment scripting, plotting, and Typst typesetting under human direction. All quantitative results trace to saved repository artifacts; AI is not listed as an author.

= References

#set text(size: 7.9pt)
1. Aarseth, S. J. (2003). _Gravitational N-Body Simulations_. Cambridge University Press. \
2. Benettin, G., Galgani, L., Giorgilli, A., & Strelcyn, J.-M. (1980). _Meccanica_, 15, 9--30. DOI: `10.1007/BF02128236`. \
3. Chenciner, A., & Montgomery, R. (2000). _Annals of Mathematics_, 152(3), 881--901. \
4. Dormand, J. R., & Prince, P. J. (1980). _J. Comput. Appl. Math._, 6(1), 19--26. DOI: `10.1016/0771-050X(80)90013-3`. \
5. Farhi, E., Goldstone, J., & Gutmann, S. (2014). _arXiv:1411.4028_. \
6. Hairer, E., Lubich, C., & Wanner, G. (2006). _Geometric Numerical Integration_ (2nd ed.). Springer. \
7. Harris, C. R., et al. (2020). Array programming with NumPy. _Nature_, 585, 357--362. \
8. Hunter, J. D. (2007). Matplotlib: A 2D graphics environment. _Comput. Sci. Eng._, 9(3), 90--95. \
9. Murray, C. D., & Dermott, S. F. (1999). _Solar System Dynamics_. Cambridge University Press. \
10. Park, R. S., et al. (2021). JPL DE440 and DE441. _Astronomical Journal_, 161(3), 105. \
11. Plummer, H. C. (1911). _MNRAS_, 71, 460--470. \
12. Poincaré, H. (1890). _Acta Mathematica_, 13, 1--270. \
13. Rein, H., & Liu, S.-F. (2012). REBOUND. _A&A_, 537, A128. \
14. Valtonen, M., & Karttunen, H. (2006). _The Three-Body Problem_. Cambridge University Press. \
15. Verlet, L. (1967). _Physical Review_, 159(1), 98--103. \
16. Virtanen, P., et al. (2020). SciPy 1.0. _Nature Methods_, 17, 261--272. \
17. Yoshida, H. (1990). _Physics Letters A_, 150(5--7), 262--268. DOI: `10.1016/0375-9601(90)90092-3`.

= Appendix A: Reproducibility & Initial-Condition Provenance

#table(
  columns: (1.25fr, 2.75fr),
  fill: (x, y) => if y == 0 { rgb("#102a43") } else if calc.odd(y) { rgb("#f0f4f8") } else { white },
  stroke: 0.35pt + rgb("#bcccdc"),
  inset: 4.5pt,
  text(fill: white, weight: "bold", size: 7.9pt)[Item],
  text(fill: white, weight: "bold", size: 7.9pt)[Exact Value / Command],
  [Git Commit], [`2236fb0f66c5b2e5b704ef352f2d93e42d93794d` (`main`, Dec 20, 2026)],
  [Independent Solver], [`scipy.integrate.solve_ivp` (`DOP853`, `rtol=1e-13`, `atol=1e-14`)],
  [Runtime Environment], [Python `3.13.15`, NumPy `2.5.3`, SciPy `1.18.1`, Windows 11],
  [Results Artifact], [`research-paper-revision/EXPERIMENT_RESULTS/results_xxii.json` (`SHA-256: 66b646a1ded4d051...`)],
  [Sample Dataset Fixture], [`tbd-sample-reference-v1` (`SHA-256: 23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b`)],
  [Figure-Eight ICs], [$m_1=m_2=m_3=1, G=1, bold(r)_1=(0.97000436, -0.24308753, 0), bold(r)_2=-bold(r)_1, bold(r)_3=0, bold(v)_3=(-0.93240737, -0.86473146, 0), bold(v)_1=bold(v)_2=-0.5 bold(v)_3$],
  [Eccentric Kepler ICs], [$m_1=m_2=0.5, G=1, a=1, e=0.5, T=2 pi$, relative orbit solved via $M=E-e sin E$ (`tol=1e-14`)],
  [Lagrange Triangle ICs], [$m_1=m_2=m_3=1, G=1, s=1, R=1\/sqrt(3), omega=sqrt(3), T=2 pi\/sqrt(3)$],
  [Reproduce Experiments], [`python research-paper-revision/run_experiments.py`],
  [Reproduce App Tests], [`npm test` (`23/23` suites), `npm run build`, `cd scientific && python -m pytest -q` (`15/15`)],
)

#grid(
  columns: (1fr, 1fr),
  gutter: 10pt,
  figure(image("../publication/figures/fig08_architecture_diagram.png", width: 100%), caption: [System architecture & governance boundaries (`2236fb0`).]),
  figure(image("../publication/figures/fig09_work_precision.png", width: 100%), caption: [Work--precision diagram ($T = 2 pi$, circular Kepler).]),
)

#text(size: 8pt, style: "italic", fill: rgb("#486581"))[
  *Companion Revision Records:* `PAPER_AUDIT_REPORT.md`, `EXPERIMENT_PROTOCOLS.md`, `REFERENCES_AUDIT.md`, `REPRODUCIBILITY_CHECKLIST.md`, `CHANGELOG_RESEARCH_PAPER.md`, and `PUBLICATION_READINESS_ASSESSMENT.md` inside `research-paper-revision/`.
]
