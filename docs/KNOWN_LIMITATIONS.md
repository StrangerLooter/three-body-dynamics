# Known Limitations

1. **Instantaneous CR3BP Lagrange Estimate:** In general 3-body trajectories, the primary pair is not guaranteed to follow a circular two-body orbit. Live overlay markers are instantaneous CR3BP estimates rather than true 3-body equilibria.
2. **Unrenormalized Live Chaos Metric:** The live Chaos Lab overlay displays finite-time positional divergence rate ($\lambda_{\text{FT}}$) rather than a converged infinite-time Benettin maximum Lyapunov exponent.
3. **Wall-Clock Frame Cap:** `MAX_WALL_FRAME_DT = 0.05` s limits wall-time advancement per rendered frame to protect browser responsiveness after background-tab switches or stalls.
4. **AI Proxy & BYOK Fallback:** When no client-side BYOK key is configured, `aiService.js` attempts the serverless `/api/chat` proxy (`api/chat.js` using server-side `GROQ_API_KEY`); if neither is configured, requests fall back to local physics responses.
5. **GitHub Actions Workflow Push:** `.github/workflows/ci.yml` exists locally in the repository tree, but pushing it via OAuth requires the `workflow` scope on the GitHub token.
6. **Web Worker Prototype:** `src/workers/physicsWorker.js` is implemented and tested at the module level, while the live browser loop currently runs on the main thread via `advanceSimulationFrame`.
7. **KAM Tori & Asymptotic Lyapunov:** Literature results (e.g., Simó 2002) are cited for context; live Chaos Lab outputs are finite-time estimates, not converged asymptotic spectra.
