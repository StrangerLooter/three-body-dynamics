# SpaceGrid Validation

Verified by `scripts/test-spacegrid-potential.js` (included in `npm test`):
- Isolated single-mass $\Phi = -GM/r$ and asymptotic decay.
- Multi-body superposition, exact `softeningSq` propagation, and `PhysicsSingularityError` at unsoftened exact overlap.
- Translation, rotation, and body-permutation invariance of sampled potential.
- Orthonormal sampling plane basis ($\hat{u} \cdot \hat{v} = \hat{u} \cdot \hat{n} = \hat{v} \cdot \hat{n} = 0$), COM origin, and deterministic fallback for $L = 0$.
- `SpaceGridRenderer` triangle index bounds, finite vertices, hidden-mode skip, quality tier switching (`32×32` ↔ `64×64`), and clean `dispose()`.
