# Changelog — Research Paper Revision (Master Prompt XXII)

- **Baseline:** `publication/typst/Three_Body_Dynamics_Summary_Paper_Typst.pdf` (5 pp., commit `1a7caff` + XXI)
- **Revised Authoritative Edition:** `research-paper-revision/RESEARCH_PAPER_REVISED.pdf` (native Typst 0.15 vector PDF, commit `2236fb0`)
- **Key Scientific Enhancements:**
  1. Added **independent `scipy.integrate.solve_ivp` (`DOP853`, `rtol=1e-13, atol=1e-14`) cross-validation** on eccentric Kepler ($e=0.5$), Figure-Eight choreography, and equal-mass Lagrange equilateral triangle.
  2. Added **exact analytical Kepler's equation ($M = E - e\sin E$)** verification and log–log timestep refinement plot (`fig_kepler_eccentric.png`, `fig_convergence_eccentric.png`).
  3. Added **Figure-Eight vs. `SciPy DOP853` discrepancy plot** (`fig_scipy_crossval.png`).
  4. Added **Plummer softening physical-model shift experiment** (`fig_softening_sensitivity.png`).
  5. Explicitly separated **Gascheau equal-mass linear instability ($K=1/3 > 1/27$)** from restricted Trojan Routh stability ($\mu < 0.03852$).
  6. Explicitly stated **CPU physics integration vs. WebGL rendering** and corrected literal `"AU"` quote artifact.
  7. Added **verified DOI/software citation table** including SciPy (`Virtanen et al., 2020`).
