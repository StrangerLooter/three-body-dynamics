# Physics Model

## 1. Gravitational Interaction
- Mutual Newtonian gravitation (`src/physics/gravity.js`):
  $$\vec{a}_i = G \sum_{j \neq i} \frac{m_j (\vec{r}_j - \vec{r}_i)}{(|\vec{r}_j - \vec{r}_i|^2 + \epsilon^2)^{3/2}}$$
- Plummer softening (`src/physics/vectorMath.js`): `SOFTENING_LENGTH = 0.01`, `SOFTENING_SQ = 1e-4`.
- Idealized mathematical reference presets (`figureEight`, `lagrangeTriangle`) use `softeningSq = 0`.
- **Exact Overlap Policy:** When `softeningSq === 0` and $|\vec{r}_j - \vec{r}_i| = 0$, `computeAccelerations`, `computeFieldAt`, `computePotentialAt`, `computePotentialAtCoords`, and `computeEnergy` throw a typed `PhysicsSingularityError` (`code: 'PHYSICS_SINGULARITY'`).

## 2. Conservation Laws (`src/physics/conservation.js`)
- Total mechanical energy $E = K + U$, linear momentum $\vec{P} = \sum m_i \vec{v}_i$, and angular momentum $\vec{L} = \sum (\vec{r}_i \times m_i \vec{v}_i)$.

## 3. Lagrange Equilibrium Model (`src/physics/lagrange.js`)
- Collinear points $L_1, L_2, L_3$ are solved via bracketed bisection on the normalized CR3BP rotating-frame residual `computeCR3BPResidual(x, mu)`.
- Triangular stability uses the Gascheau/Routh criterion $\mu(1-\mu) < 1/27$ (`isTriangularStable`).
- When called from general three-body trajectories without verified circular primary motion (`computeLagrangePoints`), outputs are explicitly labeled `Instantaneous CR3BP Estimate`.

## 4. Chaos Diagnostics (`src/physics/chaos.js`)
- Live overlay reports finite-time positional divergence rate $\lambda_{\text{FT}} = \frac{1}{t - t_0}\ln(d(t)/d(0))$.
- Dimensionless 6N phase-space separation (`computePhaseSpaceSeparation` with `L*`, `T*`, `V* = L*/T*`) and Benettin renormalization (`renormalizeTwinState`) are provided in `chaos.js`.
