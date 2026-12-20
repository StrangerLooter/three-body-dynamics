# Experiment Protocols (Master Prompt XXII)

All new independent verification experiments execute deterministically via:

```bash
python research-paper-revision/run_experiments.py
```

- **Environment:** Python `3.13.15`, NumPy `2.5.3`, SciPy `1.18.1`, Windows 11 (`Windows-11-10.0.26300-SP0`).
- **Independent Reference Solver:** `scipy.integrate.solve_ivp(..., method="DOP853", rtol=1e-13, atol=1e-14)`.
- **Output Artifact:** `research-paper-revision/EXPERIMENT_RESULTS/results_xxii.json` (SHA-256 recorded in `results_xxii.sha256`).
- **Experiments Executed:**
  1. **EXP-XXII-01 (`eccentricKepler`):** Equal-mass two-body eccentric Kepler orbit (`m1=m2=0.5, G=1, a=1, e=0.5, T=2π`), comparing `SciPy DOP853` against exact Kepler's equation $M = E - e\sin E$ (Newton–Raphson to $10^{-14}$) and timestep refinement ($N \in \{100, 200, 400, 800\}$) for Euler, Verlet, RK4, and Yoshida4.
  2. **EXP-XXII-02 (`figureEightCrossValidation`):** Chenciner–Montgomery Figure-Eight choreography ($m_i=1, G=1, T=6.32591398$), comparing `Verlet`, `RK4`, and `Yoshida4` ($N=1200$) against `SciPy DOP853`.
  3. **EXP-XXII-03 (`lagrangeAndSoftening`):** Equal-mass equilateral triangle rigid rotation ($s=1, \omega=\sqrt{3}, T=2\pi/\sqrt{3}$), Gascheau linear stability check ($K = 1/3 > 1/27$), and Plummer softening sensitivity on Figure-Eight for $\varepsilon \in \{0.001, 0.01, 0.05, 0.15\}$.
- **Not Executed:** `REBOUND` (not installed locally), live-microphone STT WER / acoustic barge-in benchmarking (requires human hardware recordings).
