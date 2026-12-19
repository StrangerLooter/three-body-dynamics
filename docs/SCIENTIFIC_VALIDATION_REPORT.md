# Scientific Validation Report (Master Prompt X)

**Latest Commit:** `0fd13b0` (+ Master Prompt X validation additions)  
**Test Suite:** `npm test` (12 Node test suites, all passing)  
**Production Build:** `npm run build` (`vite build`, 107 modules, 7.23s)

## 1. Summary of Verified Capabilities
1. **Newtonian Gravity & Plummer Softening:** Consistent `softeningSq` ($\epsilon^2$) across `gravity.js`, `conservation.js`, `potentialField.js`, and `variational.js`; finite-difference gradient checks and exact `PhysicsSingularityError` at $\epsilon^2 = 0$.
2. **Units & Nondimensionalization:** `computeCharacteristicScales`, `nondimensionalizeState`, and `redimensionalizeState` verified on `Sun–Earth–Jupiter` (`AU`, $M_\odot$, `yr`) against $G=1$ nondimensional propagation (`diff = 3.00e-15 AU` over 50 Yoshida4 steps).
3. **Integrator Convergence & Symplecticity:** Verified $p=0.964$ (Euler), $p=2.000$ (Verlet), $p=4.025$ (RK4), $p=4.000$ (Yoshida4), plus 5th-order DOPRI45 (`< 1e-7` 1-orbit error) and symplectic defect $\|D\Phi^T J D\Phi - J\| \sim 10^{-11}$ for Verlet/Yoshida4 vs $1.4 \times 10^{-5}$ for RK4.
4. **CR3BP & Lagrange Equilibria:** 3D rotating-basis Jacobi constant, exact L4/L5 + Newton-Raphson L1–L3, and explicit invalid/unverified labeling outside circular primary assumptions.
5. **Chaos, Variational MLE & Periodic Orbits:** Analytic Jacobian matched to central FD (`< 1e-8`), 18D+18D variational tangent-linear MLE, reversible Jacobi coordinates, and 18×18 monodromy matrix.
6. **Poincaré Event Refinement:** 44-step cubic Hermite root-finding (`err(0.08) = 1.60e-3` $\to$ `err(0.02) = 1.00e-4`).
7. **Validation Laboratory UI:** Interactive `VALIDATION LAB` tab in `AnalysisDrawer.jsx` comparing 6 integrators on identical initial conditions with downloadable Markdown reports.

## 2. Explicit Scope & Remaining Limitations
- Point-mass Newtonian gravity only (no GR, tidal, or radiation forces, no physical merger/collision solver).
- REBOUND Python library is not installed in this environment; cross-validation relies on exact analytical Kepler solutions, published Chenciner–Montgomery Figure-8 recurrence, and ultra-fine ($h/8$) symplectic references.
- JPL DE441 Sun–Jupiter–Mars preset is a 3-body subset initialized from J2000.0 ephemeris data, not a full Solar System ephemeris.
