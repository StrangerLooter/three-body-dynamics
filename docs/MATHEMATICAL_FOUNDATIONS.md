# Mathematical Foundations

**Baseline Revision:** `eb3c02a` (`main`)

## 1. State Space and Equations of Motion
For $N = 3$ point masses with positions $q_i = \mathbf{r}_i \in \mathbb{R}^3$, velocities $v_i = \dot{\mathbf{r}}_i \in \mathbb{R}^3$, and masses $m_i > 0$, the Plummer-softened gravitational potential energy is:
$$U_\epsilon(q) = -G \sum_{1 \le i < j \le N} \frac{m_i m_j}{\sqrt{\lVert \mathbf{r}_i - \mathbf{r}_j \rVert^2 + \epsilon^2}}$$
where `softeningSq` stores $\epsilon^2$ (not $\epsilon$). Differentiating $-\nabla_{\mathbf{r}_i} U_\epsilon(q) = m_i \ddot{\mathbf{r}}_i$ yields:
$$\ddot{\mathbf{r}}_i = G \sum_{j \ne i} m_j \frac{\mathbf{r}_j - \mathbf{r}_i}{\left(\lVert \mathbf{r}_j - \mathbf{r}_i \rVert^2 + \epsilon^2\right)^{3/2}}$$
- **Scalar Potential vs. Potential Energy:** The scalar potential per unit test mass is $\Phi_\epsilon(\mathbf{r}) = -G \sum_j m_j (\lVert \mathbf{r} - \mathbf{r}_j \rVert^2 + \epsilon^2)^{-1/2}$, with $\mathbf{g}_\epsilon(\mathbf{r}) = -\nabla \Phi_\epsilon(\mathbf{r})$.
- **Model Scope:** Plummer softening modifies the physical force law at distances $\sim \epsilon$. When $\epsilon^2 = 0$, exact overlap $\mathbf{r}_i = \mathbf{r}_j$ is singular and raises `PhysicsSingularityError`. The point-mass model does not simulate finite-radius physical impacts or mergers.

## 2. Canonical Hamiltonian Formulation
With canonical momenta $\mathbf{p}_i = m_i \mathbf{v}_i$ and state $z = (q, p) \in \mathbb{R}^{6N}$:
$$H(q, p) = \sum_{i=1}^N \frac{\lVert \mathbf{p}_i \rVert^2}{2 m_i} - G \sum_{1 \le i < j \le N} \frac{m_i m_j}{\sqrt{\lVert \mathbf{r}_i - \mathbf{r}_j \rVert^2 + \epsilon^2}}$$
Hamilton's equations $\dot{z} = J \nabla H(z)$ with canonical symplectic matrix $J = \begin{pmatrix} 0 & I \\ -I & 0 \end{pmatrix}$ give $\dot{q}_i = \nabla_{\mathbf{p}_i} H = \mathbf{p}_i / m_i = \mathbf{v}_i$ and $\dot{\mathbf{p}}_i = -\nabla_{\mathbf{r}_i} H = m_i \ddot{\mathbf{r}}_i$.

## 3. Invariants and Symmetries
For an isolated, time-independent, central pair-force system:
- **Time-translation symmetry** $\implies$ Total energy $H(q, p)$ is conserved.
- **Spatial-translation symmetry** $\implies$ Total linear momentum $\mathbf{P} = \sum_i m_i \mathbf{v}_i$ is conserved, and $\mathbf{R}_{\text{CM}}(t) = \mathbf{R}_{\text{CM}}(0) + \frac{\mathbf{P}}{M}t$.
- **Rotational symmetry** $\implies$ Total angular momentum about a fixed origin $\mathbf{L} = \sum_i \mathbf{r}_i \times \mathbf{p}_i$ is conserved (without assuming $\mathbf{R}_{\text{CM}} = \mathbf{0}$).
- **Galilean invariance** $\implies$ Equations of motion are invariant under $\mathbf{r}_i \mapsto \mathbf{r}_i + \mathbf{r}_0 + \mathbf{v}_0 t$.

## 4. Dimension and Unit Audit ($[G] = L^3 M^{-1} T^{-2}$)

| Preset | Unit System | $G$ | $\epsilon^2$ (`softeningSq`) | Initial Frame | Barycentric? | Visual Radii |
|---|---|---|---|---|---|---|
| `solarSystem` | Normalized | $1$ | $10^{-4}$ ($\epsilon=0.01$) | Heliocentric | No (drifts) | Display-only |
| `solarSystemJPL` | $M_\odot$, AU, Julian yr | $4\pi^2$ | $0$ | 3-body barycentric (J2000.0) | Yes | Display-only (`physicalRadiiAU` stored separately) |
| `sunEarthJupiter` | $M_\odot$, AU, Julian yr | $4\pi^2$ | $0$ | Barycentric | Yes | Display-only |
| `figureEight` | Normalized | $1$ | $0$ | Barycentric planar ($z=0$) | Yes ($P=0, L=0$) | Display-only |
| `lagrangeTriangle` | Normalized | $1$ | $0$ | Barycentric planar ($z=0$) | Yes ($P=0$) | Display-only |
| `hierarchical`, `chaos`, `restricted` | Normalized | $1$ | $10^{-4}$ | Barycentric | Yes ($P=0$) | Display-only |
