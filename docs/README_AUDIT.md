# README Audit (Master Prompt XXVI — Stage 0)

**Date:** 2026-12-20  
**Inspected Commit:** `d06c763` (`main`) + local Master Prompt XXV Release A  
**Audited File:** `README.md` (270 lines)

## 1. Critical Inaccuracies & Stale Content Found in Old README

| # | Old README Statement | Actual Verified State | Action |
|---|---|---|---|
| 1 | Lists only 3 integrators (RK4, Verlet, Euler) | **6 integrators**: Euler, Velocity Verlet, RK4, Yoshida4, Adaptive RK4 Step-Doubling, Dormand–Prince 5(4) | Rewrite table with formal orders & symplectic notes |
| 2 | "`npm test` runs 3 suites (physics, AI, export)" | **`25` Node suites** + **`15` Python `pytest`** + **`12` Playwright E2E** | Update to exact verified commands & counts |
| 3 | Setup instructs `VITE_GROQ_API_KEY=...` in client `.env` | **Security violation** — `AGENTS.md` §3 forbids exposing API keys in client bundles; read only inside `api/` | Replace with safe server-side `GROQ_API_KEY` note |
| 4 | Mentions GLB `<link rel="preload">` in `index.html` | Forbidden on `/` (`AGENTS.md` §2 route asset isolation) | Remove stale claim |
| 5 | Tree calls `audioService.js` "gravitational wave sonification" | Actually **procedural Web Audio telemetry sonification** | Correct wording |
| 6 | References `.github/workflows/ci.yml` as active | `.github/` is untracked & excluded from pushes | Do not claim active GitHub Actions CI |
| 7 | Missing **SciPy `DOP853` validation**, **Typst papers**, **Standalone JARVIS**, **Fuse.js**, and **Dataset pipeline** | All exist and are verified in repo | Add concise summaries & working links |
| 8 | Zero visual previews / diagrams | Repo contains real 300-DPI ODE/validation PNGs | Embed 4 lightweight real project visuals |
| 9 | Missing license transparency | No `LICENSE` file exists on `main` | State honestly; no fake MIT badge |
