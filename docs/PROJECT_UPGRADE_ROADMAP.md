# Project Upgrade Roadmap (Master Prompt XXIII)

Per Master Prompt XXIII §17, this pass executes **Stage 0 + Release A (Foundation) only**; Releases B–F remain staged for explicit owner authorization.

| Release | Scope | Status |
|---|---|---|
| **Stage 0** | Repository audit, feature-to-code map, baseline verification | **Complete** (`docs/PROJECT_UPGRADE_AUDIT.md`) |
| **Release A — Foundation** | Unified `src/physics/diagnostics.js` (`computeCOMVelocity`, `classifyCloseApproach`, `computeSystemDiagnostics`), `buildReplayConfig()` in `exportService.js`, and `scripts/test-release-a-foundation.js` | **Complete in this pass** |
| **Release B — Numerical Confidence** | Extended integrator comparison UI, tolerance sweeps, exportable work–precision reports | Deferred (awaiting authorization) |
| **Release C — Chaos Lab** | Interactive parameter-sweep UI, Benettin convergence status badges | Deferred |
| **Release D — Experiment Lab** | Pythagorean preset provenance, side-by-side experiment comparison UI | Deferred |
| **Release E — Visualization & Learning** | Pairwise force decomposition vectors, active-solver equation explorer | Deferred |
| **Release F — JARVIS Expansion** | Local-first Whisper evaluation, consented audio command corpus benchmark | Deferred |
