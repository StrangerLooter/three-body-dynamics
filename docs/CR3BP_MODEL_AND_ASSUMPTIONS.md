# CR3BP Model & Assumptions

Implemented in `src/physics/jacobi.js` and `src/physics/lagrange.js`:
- **Valid Regime:** Two massive primaries on a circular mutual orbit ($m_1 \ge m_2$), plus a negligible-mass third body ($m_3 \ll m_1 + m_2$), transformed into the uniformly rotating barycentric frame ($\hat{\mathbf{e}}_x = \mathbf{r}_{12}/R$, $\hat{\mathbf{e}}_z = (\mathbf{r}_{12}\times\mathbf{v}_{12})/\|\mathbf{r}_{12}\times\mathbf{v}_{12}\|$, $\hat{\mathbf{e}}_y = \hat{\mathbf{e}}_z \times \hat{\mathbf{e}}_x$).
- **Jacobi Constant:** $C_J = 2\Omega(x,y,z) - (\dot{x}^2 + \dot{y}^2 + \dot{z}^2)$.
- **Lagrange Points:** Exact analytical coordinates for $L_4, L_5$ (linearly stable for $\mu < \mu_{\text{Routh}} \approx 0.03852$, i.e. mass ratio $> 24.96$), and Newton–Raphson collinear quintic solver for $L_1\text{–}L_3$.
- **Caveat:** When primary eccentricity, non-circularity, or non-negligible $m_3$ violates CR3BP assumptions, the UI explicitly labels `JACOBI C_J (EST.)` as an instantaneous estimate rather than an exact invariant.
