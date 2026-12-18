# SpaceGrid Physics Model

- **Equation:** $\Phi_\epsilon(\mathbf{r}, t) = -G \sum_{i=1}^3 \frac{m_i}{\sqrt{|\mathbf{r} - \mathbf{r}_i(t)|^2 + \epsilon^2}}$ (`src/physics/potentialField.js`).
- **Softening:** Uses the exact active simulation `softeningSq` (`0` for Figure-8 / Lagrange Triangle, `1e-4` for general presets).
- **Visual Height Mapping:** $h(\mathbf{r}, t) = -H_{\max} \tanh(|\Phi_\epsilon| / \Phi_{\text{ref}})$ with $H_{\max} = 1.6$ and $\Phi_{\text{ref}} = 3.0$. This is a bounded scalar-potential relief mapping, **not** a literal 4D spacetime embedding.
- **Sampling Plane:** `orbitalPlane` derives an orthonormal basis $(\hat{u}, \hat{v}, \hat{n})$ from total angular momentum $\vec{L}$ (with deterministic fallback when $|\vec{L}| \approx 0$) centered at COM and offset along $\hat{n}$ for visual clarity.
