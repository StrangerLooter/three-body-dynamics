# Numerical Analysis Audit

## 1. Integrator Comparison

| Method | Order | Symplectic? | Time-Reversible? | Long-Time Suitability | Failure Modes & Caveats |
|---|---|---|---|---|---|
| **Forward Euler** (`stepEuler`) | 1 | No | No | Poor (energy grows secularly) | Unstable for conservative orbits; educational baseline only |
| **Velocity Verlet** (`stepVelocityVerlet`) | 2 | Yes (fixed $\Delta t$) | Yes | Good (bounded Hamiltonian error) | Symplecticity is lost under naive state-dependent adaptive $\Delta t$ |
| **Yoshida 4th-Order** (`stepYoshida4`) | 4 | Yes (fixed $\Delta t$) | Yes | Excellent for smooth conservative orbits | Negative intermediate substep ($w_0 < 0$); not superior near singularities |
| **Classical RK4** (`stepRK4`) | 4 | No | No | Good for short/medium smooth runs | Exhibits slow secular energy drift over long integrations |
| **Adaptive RK4** (`stepDoubling`) | 4 (5th-ord control) | No | No | Good for close encounters | Local Richardson error ($\Delta / 15$) does not bound global error |

## 2. Coordinate-Independent Adaptive Error Scaling
To ensure adaptive step acceptance is invariant under spatial translations and Galilean velocity boosts, `stepDoubling` computes error scales in **center-of-mass-relative nondimensional coordinates**:
$$\tilde{\mathbf{r}}_i = \frac{\mathbf{r}_i - \mathbf{R}_{\text{CM}}}{L_*},\qquad \tilde{\mathbf{v}}_i = \frac{\mathbf{v}_i - \mathbf{V}_{\text{CM}}}{L_* / T_*}$$
Using intrinsic scales $L_*, T_*$, the normalized RMS error across all $6N$ components is independent of coordinate origin and inertial frame velocity.
