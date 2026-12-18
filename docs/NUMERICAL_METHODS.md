# Numerical Methods

## 1. Integrators (`src/physics/integrators.js`)
- **Forward Euler** (`stepEuler`): 1st-order explicit method, global error $\mathcal{O}(\Delta t)$.
- **Velocity Verlet** (`stepVelocityVerlet`): 2nd-order time-reversible symplectic integrator, global error $\mathcal{O}(\Delta t^2)$, bounded long-term energy error.
- **Classical RK4** (`stepRK4`): 4th-order explicit Runge-Kutta, global error $\mathcal{O}(\Delta t^4)$.

## 2. Adaptive RK4 Step-Doubling (`stepDoubling` & `computeNextAdaptiveDt`)
- Compares full step $\Delta t$ vs two half-steps $\Delta t / 2$ over all $6N$ position and velocity components.
- Uses $1 / (2^4 - 1) = 1/15$ Richardson error scaling and separate `atolPosition`, `atolVelocity`, and `rtol` tolerances.
- Normalized RMS error: $\text{err} = \sqrt{\frac{1}{6N}\sum \left[(\Delta p_k / s_{p,k})^2 + (\Delta v_k / s_{v,k})^2\right]}$.
- **Proportional Safety-Factor Controller:** $\Delta t_{\text{next}} = \text{clamp}(\Delta t \cdot \text{clamp}(0.9 \cdot \text{err}^{-0.2}, 0.2, 2.0), \Delta t_{\min}, \Delta t_{\max})$.
- Rejected steps do not mutate state or simulation time. If tolerance cannot be met at $\Delta t_{\min}$ (or on an inaccurate terminal partial step), the simulation pauses with an explicit warning and preserves pending backlog.
- When Chaos Lab is active, the primary reference trajectory controls step acceptance and the chaos twin receives identical accepted steps.

## 3. Simulation Clock (`src/physics/simulationClock.js`)
- Wall-clock frame delta is capped at `MAX_WALL_FRAME_DT = 0.05` s per frame (and reset on `visibilitychange`) to prevent large stalls from injecting bursts.
- Per-frame computation is capped at `DEFAULT_MAX_SUBSTEPS = 400`, while unprocessed simulated time is preserved in `sim.simAccum` and drained across subsequent frames.
