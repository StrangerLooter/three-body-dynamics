# Conservation Laws & Error Diagnostics

Implemented in `src/physics/conservation.js`:
- **Total Energy:** $E = \frac{1}{2}\sum_i m_i |\mathbf{v}_i|^2 - G\sum_{i<j} \frac{m_i m_j}{\sqrt{|\mathbf{r}_j - \mathbf{r}_i|^2 + \epsilon^2}}$
- **Linear Momentum:** $\mathbf{P} = \sum_i m_i \mathbf{v}_i$
- **Angular Momentum:** $\mathbf{L} = \sum_i \mathbf{r}_i \times (m_i \mathbf{v}_i)$
- **Center of Mass:** $\mathbf{R}_{\text{CM}} = (\sum_i m_i \mathbf{r}_i) / \sum_i m_i$
- **Guarded Relative Energy Error:** $\delta E(t) = |E(t) - E(0)| / \max(|E(0)|, E_{\text{scale}})$ (`computeRelativeEnergyError`) prevents division by near-zero initial energy.

Symplectic integrators (Verlet, Yoshida4) conserve a nearby modified Hamiltonian $\tilde{H} = H + O(\Delta t^p)$ with bounded energy oscillations, whereas non-symplectic integrators (Euler, RK4) exhibit secular energy drift.
