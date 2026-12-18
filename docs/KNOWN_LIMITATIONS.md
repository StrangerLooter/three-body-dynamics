# Known Limitations

1. **Instantaneous CR3BP Lagrange Estimate:** In general 3-body trajectories, the primary pair is not guaranteed to follow a circular two-body orbit. Live overlay markers are instantaneous CR3BP estimates rather than true 3-body equilibria.
2. **Unrenormalized Live Chaos Metric:** The live Chaos Lab overlay displays finite-time positional divergence rate ($\lambda_{\text{FT}}$) rather than a converged infinite-time Benettin maximum Lyapunov exponent.
3. **Wall-Clock Frame Cap:** `MAX_WALL_FRAME_DT = 0.05` s limits wall-time advancement per rendered frame to protect browser responsiveness after background-tab switches or stalls.
4. **BYOK Client-Side AI:** Groq API requests are sent directly from the browser using a user-supplied key stored in `localStorage`.
5. **GitHub Actions Workflow Push:** `.github/workflows/ci.yml` exists locally in the repository tree, but pushing it via OAuth requires the `workflow` scope on the GitHub token.
