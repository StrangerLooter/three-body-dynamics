# Paper Improvement Audit & v2 Implementation Plan

**Project:** Three-Body Dynamics (`main` @ `1a7caff`)  
**Date:** December 20, 2026  
**Scope:** Peer-review-style audit of v1 Monograph (25 pp.) & v1 10-Page Summary Paper (10 pp.), grounded in JOSS, arXiv (`physics.comp-ph`), SSRN, and ResearchGate computational-physics software-paper best practices.

---

## 1. Critical Audit of v1 Papers (Concrete Gaps Found)

| ID | Category | Weakness Identified in v1 | Severity | v2 Fix |
|---|---|---|---|---|
| **G-01** | Math Typesetting | Display equations used plain ASCII/Courier (`a_i = G * sum_{j != i} ...`) instead of real typeset mathematical notation (fractions, summations, bold vectors, Jacobians, matrices). | **High** | Render all display equations in **Computer Modern (`cm`) LaTeX mathtext** at 350 DPI via `matplotlib` inside styled equation boxes, **plus** deliver native `.tex` (`amsmath`/`amssymb`/`bm`) sources. |
| **G-02** | Missing Core Derivations | Missing explicit equations for: Hamiltonian $H(\mathbf{q},\mathbf{p})$, analytical force Jacobian $D\mathbf{f}(\mathbf{q})$, canonical symplectic matrix $\mathbf{J}$ & defect, CR3BP rotating-frame Coriolis equations & $\mu_{\text{Routh}}$, Benettin $\lambda_{\text{FT}}$, monodromy $R_T$, DOPRI45 step-size controller, and QAOA cost unitary $e^{-i\gamma C}$. | **High** | Add complete, code-faithful equations across both the Monograph and 10-Page Summary Paper, cross-checked against `src/physics/*.js`. |
| **G-03** | State of the Field | No explicit comparison table positioning *Three-Body Dynamics* against established tools (REBOUND, SciPy `solve_ivp`, Astropy, typical WebGL demos) as expected by JOSS / *Computer Physics Communications* reviewers. | **Medium** | Add a realistic, non-boastful **Related Software Comparison** table covering install model, integrators, softening, invariants, AI/voice, and limitations. |
| **G-04** | Work–Precision & Chaos Plots | Missing a **work–precision diagram** (global error vs. RHS force evaluations) and a **twin-trajectory finite-time Lyapunov divergence plot** computed directly from the ODEs. | **Medium** | Generate `fig09_work_precision.png` and `fig10_chaos_divergence.png` in `generate_figures.py` from real Python numerical runs. |
| **G-05** | Missing Software Citations | References cited physics literature (14 papers/books) but omitted software dependencies (React, Three.js, Vite, KaTeX, Kokoro-js, NumPy, Matplotlib) as recommended by JOSS. | **Medium** | Add a dedicated **Software Dependencies & Citations** table and bibliography entries. |
| **G-06** | Source Portability | v1 provided only Markdown + ReportLab PDF. Authors submitting to arXiv, Overleaf, or journals need true **LaTeX `.tex`** sources (and a quick **KaTeX HTML** viewer). | **Medium** | Export `publication/latex/*.tex` (with `references.bib`) and a crisp KaTeX-ready HTML document `publication/html/Three_Body_Dynamics_10Page_Summary_Paper.html`. |
| **G-07** | V&V Traceability Matrix | Verification (*solving equations right*) and validation (*physical regime limits*) were described in prose; reviewers strongly prefer a concise **V&V Summary Table** listing test script, property, tolerance, and pass/gap status. | **Low–Med** | Add a compact V&V Matrix table explicitly flagging `REBOUND` and live-mic STT/TTS as unexecuted gaps. |

---

## 2. Research Summary: Scholarly Standards Applied in v2

1. **Verification vs. Validation Separation:** Clearly distinguish numerical verification (Kepler order $p$, symplectic defect, FD Jacobian match, unit equivalence) from physical validation (model scope, omitted GR/planets, REBOUND gap).
2. **Work–Precision over Single Plots:** Computational-physics reviewers evaluate integrators by **error achieved per RHS force evaluation**, not only fixed-$\Delta t$ plots.
3. **Standard AMS-LaTeX Conventions:** Use `amsmath`/`amssymb`/`bm`, italic scalar variables, upright functions (`\sin`, `\ln`, `\max`), bold vectors (`\mathbf{r}_i`), and equation punctuation consistent with surrounding prose.
4. **Honest Preprint Metadata:** Avoid claiming peer review, journal acceptance, OSI open-source licensing (no `LICENSE` file at `1a7caff`), or quantum/ML advantage. Always pair PDFs with **embedded scalable fonts**, **searchable text**, and **< 5 MB file size** for Google Scholar/SSRN compatibility.
5. **Reproducibility First:** Every figure is regenerated deterministically by `publication/supplementary/scripts/generate_figures.py` directly from ODEs or verbatim repo JSON artifacts.

---

## 3. Prioritized v2 Implementation Plan

- **Phase 1 — Documentation & Standards:** Create `publication/docs/` (`PAPER_IMPROVEMENT_AUDIT_AND_PLAN.md`, `LATEX_AND_KATEX_MATH_GUIDE.md`, `PREPRINT_SUBMISSION_CHECKLIST.md`). *(Complete in this step.)*
- **Phase 2 — Additional Real Numerical Figures:** Extend `generate_figures.py` to generate:
  - `fig09_work_precision.png` — Log–log global position error vs. total RHS force evaluations (Euler, Verlet, RK4, Yoshida4) on circular Kepler ($T = 2\pi$, 1 full orbit).
  - `fig10_chaos_divergence.png` — Real twin-trajectory phase-space divergence $\log_{10}(d(t)/d_0)$ comparing the symmetric Figure-Eight orbit vs. a perturbed three-body chaotic configuration ($d_0 = 10^{-8}$).
- **Phase 3 — Computer Modern LaTeX Equation Engine:** Add a cached `render_latex_eq()` helper inside `build_pdfs_v2.py` using `matplotlib.mathtext` with `mathtext.fontset = 'cm'` at 350 DPI so every display equation in both PDFs renders with authentic textbook LaTeX typography (fractions, sums, matrices, partials, bold vectors, Greek letters).
- **Phase 4 — Upgrade Research Monograph (v2):** Add full Hamiltonian, Jacobian, monodromy, CR3BP Coriolis, Routh threshold, Benettin FTLE, DOPRI45 controller, QAOA unitary, Related Software table, V&V matrix, software citations, and Figures 9–10. Rebuild `Three_Body_Dynamics_Research_Monograph.pdf`.
- **Phase 5 — Upgrade 10-Page Summary Paper (v2):** Apply the same rigorous upgrades while keeping the PDF **tightly calibrated to ~10–12 crisp pages** (targeting exactly **10 pages** with generous whitespace and readable figures). Rebuild `Three_Body_Dynamics_10Page_Summary_Paper.pdf`.
- **Phase 6 — Native LaTeX `.tex` & KaTeX HTML Exports:** Generate Overleaf/arXiv-ready `.tex` files (`publication/latex/`) and a styled KaTeX HTML edition (`publication/html/`) for browser viewing.
- **Phase 7 — Visual QA & Integrity Check:** Render key pages of BOTH v2 PDFs (cover, equation-heavy pages, new figures, final page) using `pymupdf` and inspect them visually to confirm zero overlapping labels, zero missing glyphs, zero raw TeX leaks, and zero blank pages.
