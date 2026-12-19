# Chaos & Lyapunov Validation

- **Two-Trajectory Benettin Method (`src/physics/chaos.js`):** Evolves twin system B with dimensionless phase-space metric $d = \sqrt{\|\Delta \mathbf{r}\|^2 + (\|\Delta \mathbf{v}\| T_*)^2}$ and periodic renormalization (`chaosLogAccum / simTime`).
- **Variational Tangent-Linear Method (`src/physics/variational.js`):** Integrates the exact analytical force Jacobian $D\mathbf{f}(\mathbf{q}) = (q^2+\epsilon^2)^{-3/2}I - 3(q^2+\epsilon^2)^{-5/2}\mathbf{q}\mathbf{q}^T$ alongside the 18D state via coupled `stepVariationalRK4` (`computeTangentLyapunov`). Verified against central finite differences to $< 10^{-8}$.
- **Interpretation:** Reported exponents are finite-time Lyapunov estimates ($\lambda_{\text{FT}}$), not converged asymptotic infinite-time Lyapunov spectra.
