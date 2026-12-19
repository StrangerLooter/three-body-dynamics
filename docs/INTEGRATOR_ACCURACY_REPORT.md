# Integrator Accuracy Report

Measured via `runConvergenceOrderStudy` (`scripts/test-scientific-validation.js`) on the analytical two-body circular Kepler problem ($T = 0.8$, $dt_0 = 0.08$ refined across $h, h/2, h/4, h/8$):

| Method | Expected Order | Observed Order $p$ | Symplectic (Fixed $\Delta t$)? | Notes |
|---|---:|---:|---|---|
| Forward Euler (`stepEuler`) | 1 | `0.964` | No | Educational baseline; secular energy growth |
| Velocity Verlet (`stepVelocityVerlet`) | 2 | `2.000` | Yes | Time-reversible; conserves modified Hamiltonian |
| Classical RK4 (`stepRK4`) | 4 | `4.025` | No | High short-term accuracy; slow secular energy drift |
| Yoshida 4 (`stepYoshida4`) | 4 | `4.000` | Yes | 4th-order symplectic; negative intermediate substep $w_0 < 0$ |
| Adaptive Step-Doubling (`stepDoubling`) | 4 (5th-ord control) | — | No | COM-relative nondimensional norm; breaks symplecticity |
| Dormand–Prince (`stepDOPRI45`) | 5 (4th-ord control) | — | No | 7-stage embedded 5(4) with $C^1$ cubic Hermite dense output |
