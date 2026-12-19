# Independent Benchmarks

Executed via `scripts/test-independent-benchmarks.js`, `scripts/test-research-grade.js`, and `scripts/test-scientific-validation.js`:
1. **Two-Body Circular & Eccentric Kepler ($e = 0.5$):** Analytical Kepler propagation compared against Velocity Verlet, RK4, Yoshida4, and DOPRI45.
2. **Chenciner–Montgomery Figure-8 ($T \approx 6.3259$):** Planarity, one-period recurrence, and timestep refinement verified.
3. **Lagrange Equilateral Triangle:** Exact central-configuration residual and rigid rotation verified.
4. **CR3BP Benchmark:** Jacobi constant conservation and $L_1\text{–}L_5$ equilibrium residuals verified.
5. **External Solver Note:** REBOUND is not installed in the current runtime environment; independent checks rely on analytical solutions, published initial conditions, and $h/8$ symplectic refinement.
