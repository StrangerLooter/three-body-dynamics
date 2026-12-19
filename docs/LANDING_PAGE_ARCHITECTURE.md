# Landing Page Architecture (`/` and `/app`)

- **`/` (`LandingPage.jsx`):** Lightweight, semantic, scrollable landing page rendered by `Root.jsx`. Zero imports from `three`, `katex`, or `useThreeSimulation.js`.
- **`/app` (`App.jsx` via `React.lazy`):** Full 3D Three.js simulator, TBD-OS Workspace, and Physics Copilot loaded on demand when the user navigates to `/app` or clicks **Launch Simulation**.
- **`vercel.json` Rewrite:** `{ "source": "/app", "destination": "/index.html" }` preserves direct `/app` loads and refreshes.
- **Historical Record Policy:** Public landing page, metadata, and README product header credit **Ram Vishwakarma** (creator/developer) and **Dr. Benoy Kumar Sinha** (academic supervisor) without altering historical test fixtures.
