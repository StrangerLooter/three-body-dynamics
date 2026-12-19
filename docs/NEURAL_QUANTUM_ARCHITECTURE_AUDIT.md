# Neural, Quantum & Hybrid Scientific Intelligence — Architecture Audit (Phase 0)

**Document ID:** `TBD-MPXVIII-AUDIT-001`  
**Phase:** Master Prompt XVIII — Phase 0 (Audit & Baseline Protection)  
**Date:** 2026-12-19  
**Repository:** `three-body-dynamics`  
**Branch:** `main`  
**Actual HEAD Commit:** `dacd09968830f16286fa8b0e75b4b70b5c0338c4` (`dacd099 feat(voice): add modular speech layer, voice typing UI, sanitizer & microphone Permissions-Policy`)  
**Note on Coordinator Context:** Prior task summary cited HEAD `1f4e4c2`; actual `git rev-parse HEAD` resolves to `dacd099` (one commit ahead of `1f4e4c2`).  
**Scope:** Phase 0 reconnaissance, baseline verification, and documentation, plus one minimal surgical bug fix to the pre-existing uncommitted `highlight_ui_element` tool (`src/features/agent-control/tools/toolRegistry.js`) so the Project JARVIS E2E baseline passes 12/12. No physics modules, config files, or Phase 1–7 features were modified.

---

## 1. Environment & Working-Tree Baseline

### 1.1 Runtime & Tooling
| Component | Observed Version / Status |
|---|---|
| Node.js | `v24.19.0` |
| npm | `11.17.0` |
| Package Manager / Lockfile | `npm` (`package-lock.json`, `"type": "module"`) |
| Python | `3.13.15` |
| Optional Python Packages | `numpy`: installed, `scipy`: installed, `pytest`: installed, `pydantic`: installed; `torch`: **not installed**, `jax`: **not installed**, `qiskit`: **not installed**, `pennylane`: **not installed** |
| Lint / Type-Check Scripts | None defined in `package.json` (JavaScript/JSX repository built with Vite 5.4.21) |
| Core JS Dependencies | `react@^18.3.1`, `react-dom@^18.3.1`, `three@^0.160.0`, `katex@^0.19.1`, `kokoro-js@^1.2.1` |
| Dev Dependencies | `vite@^5.4.0`, `@vitejs/plugin-react@^4.3.1`, `tailwindcss@^3.4.19`, `postcss@^8.5.35`, `autoprefixer@^10.7.1`, `playwright@^1.66.1` |

### 1.2 Pre-Existing Uncommitted Changes (Preserved Untouched)
`git diff --stat` reported 17 modified tracked files (`1621 insertions(+), 62 deletions(-)`) plus untracked files from Master Prompts XVI (Kokoro-82M neural TTS) and XVII (Project JARVIS):
- **Modified tracked files:** `package.json`, `package-lock.json`, `src/App.jsx`, `src/components/analysis/AnalysisDrawer.jsx`, `src/components/chat/ChatPanel.jsx`, `src/components/panels/LeftControlPanel.jsx`, `src/components/panels/RightTelemetryPanel.jsx`, `src/components/panels/TopStatusBar.jsx`, `src/components/panels/TransportBar.jsx`, `src/features/assistant/commands/commandParser.js`, `src/features/assistant/components/VoiceSettings.jsx`, `src/features/assistant/hooks/useAssistant.js`, `src/features/assistant/hooks/useSpeechOutput.js`, `src/features/workspace/components/WorkspaceShell.jsx`, `src/services/speech/speechManager.js`, `vercel.json`, `vite.config.js`.
- **Untracked files/dirs:** `.github/` (excluded from pushes), `docs/agent-control/`, `scripts/test-agent-control.js`, `scripts/test-jarvis-e2e.mjs`, `src/features/agent-control/`, `src/services/speech/tts/kokoroTtsEngine.js`, `src/services/speech/tts/ttsWorker.js`.

---

## 2. Current Architecture Map

### 2.1 Entry Points, Routing & Asset Isolation
- `src/Root.jsx` implements client-side pathname routing with lazy-loading of the simulator:
  - `/` → `src/pages/LandingPage.jsx` (eager, zero `three` / `katex` / `.glb` imports).
  - `/learn`, `/learn/:slug`, `/science`, `/guide` → `src/pages/KnowledgePage.jsx` (eager, lightweight).
  - `/app` (and `/app/*`) → lazy `import('./App.jsx')` with one-shot `sessionStorage` chunk-reload guard (`tbd_chunk_reloaded`).
- `scripts/prerender-seo-routes.mjs` emits 10 route-specific SEO HTML shells under `dist/<route>/index.html` during `npm run build` (`dist/index.html` + 10 emitted sub-route shells = 11 total HTML files, matching `sitemap.xml`).
- `src/App.jsx` lazy-loads `AnalysisDrawer`, `ChatPanel`, and `WorkspaceShell`.
- **Important Workspace Rule (`AGENTS.md`):** Never import `three`, `katex`, or preload `.glb` assets in `index.html`, `LandingPage.jsx`, or `KnowledgePage.jsx`. Any future Neural Lab / Chaos Lab / Quantum Lab route or panel **must** be lazy-loaded behind `/app` or dedicated lazy sub-routes.

### 2.2 Three.js Rendering Loop & Resource Lifecycle
- `src/hooks/useThreeSimulation.js` (1,326 lines) owns the WebGL scene, camera, renderers, skybox, trails, and `requestAnimationFrame` loop.
- Modular renderers under `src/visuals/`:
  - `CelestialRenderer.js`
  - `SpaceGridRenderer.js` (Newtonian scalar potential relief — explicitly **not** GR spacetime curvature; see `src/physics/potentialField.js`)
  - `GravitationalFieldRenderer.js`
  - `qualityManager.js` (hardware/viewport/reduced-motion tiering with hysteresis)
  - `shaders/AtmosphereShader.js`, `shaders/StarPlasmaShader.js`
- `src/workers/physicsWorker.js` (42 lines) wraps `advanceSimulationFrame()` and `detectPoincareCrossing()` with an `epoch` guard for stale messages. It is already referenced by `src/hooks/useThreeSimulation.js` (optional worker mode); note lines 783–790 only trigger `setState` re-sync when `s.simTime === 0 && workerSyncedSimTime > 0`.
- **Isolation note:** ML training, large dataset generation, parameter sweeps, and quantum state-vector simulation must **never** execute inside `useThreeSimulation.js`'s frame loop.

### 2.3 Classical Physics Core (`src/physics/`, 21 modules)
Exported through `src/physics/index.js`:

| Module | Responsibility / Key Exports |
|---|---|
| `vectorMath.js` | Pure 3D ops (`vAdd`, `vSub`, `vScale`, `vDot`, `vLen`, `vCross`), `SOFTENING_LENGTH = 0.01`, `SOFTENING_SQ = 1e-4`, alias `SOFTENING = SOFTENING_SQ` |
| `gravity.js` | `PhysicsSingularityError`, `computeAccelerations`, `derivative`, `computeFieldAt`, `computePotentialAt`, `computePotentialAtCoords` |
| `integrators.js` | `stateAdd`, `stepEuler`, `stepVelocityVerlet`, `stepRK4`, `stepYoshida4`, `integrateStep`, `stepDoubling`, `computeNextAdaptiveDt`, `stepDOPRI45`, `evaluateDenseHermite` |
| `conservation.js` | `computeEnergy`, `computeMomentum`, `computeAngularMomentum`, `computeCOM`, `minPairDistance`, `computePairDistances`, `computeRelativeEnergyError` |
| `simulationClock.js` | `MAX_WALL_FRAME_DT = 0.05`, `DEFAULT_MAX_SUBSTEPS = 400`, `advanceSimulationFrame` (backlog preservation, adaptive retry/failure pause, singularity catch, collision/escape callbacks, twin renormalization) |
| `units.js` | `UNIT_SYSTEMS` (`normalized`, `astronomical`), `G_ASTRONOMICAL = 4*pi^2`, `G_SI = 6.67430e-11`, `computeCharacteristicScales`, `nondimensionalizeState`, `redimensionalizeState` |
| `presets.js` | 8 presets in `PRESETS`: `solarSystem`, `solarSystemJPL`, `sunEarthJupiter`, `figureEight`, `lagrangeTriangle`, `hierarchical`, `chaos`, `restricted`; `toBarycentricFrame` |
| `chaos.js` | `computeSeparation`, `computePhaseSpaceSeparation` (dimensionless 6N), `renormalizeTwinState` (Benettin), `estimateLyapunov` (finite-time positional rate) |
| `ftle.js` | `computeSegmentFTLE`, `ftleToRGB` |
| `variational.js` | `computeVariationalAcc`, `stepVariationalRK4`, `computeTangentLyapunov` (analytic Jacobian + Benettin renormalization) |
| `poincare.js` | `detectPoincareCrossing` ($\Sigma = \{y = 0, v_y > 0\}$ with cubic Hermite dense output + safeguarded bisection) |
| `jacobi.js` | `computeCR3BPEffectivePotential`, `computeJacobiConstant`, `computeJacobiFromLabState` |
| `lagrange.js` | L1–L5 solver, Gascheau stability criterion, circular primary assumption verification |
| `periodicOrbits.js` | `verifyCentralConfiguration`, `computeMonodromyMatrix` (18×18 variational RK4) |
| `potentialField.js` | `mapPotentialToDisplayHeight` (`-H_max * tanh(|Phi|/Phi_ref)`), `evaluatePotentialSample`, `computeSamplingPlaneBasis`, `samplePotentialGrid` |
| `fieldVisualization.js` | RK4 field lines, marching-squares contours |
| `timeReversal.js` | `flipVelocities`, `measureReversalError` |
| `prng.js` | `createSeededRNG` (Mulberry32 deterministic 32-bit PRNG) |
| `batchRunner.js` | `runBatchSweep` (bounded: `runs` in `[1, 32]`, `steps` in `[1, 2000]`), `batchSweepToCSV` |
| `validationLab.js` | `BENCHMARK_SCENARIOS` (`circularKepler`, `figureEight`, `lagrangeTriangle`), `runIntegratorComparison` |
| `coordinates.js` | Coordinate transforms |

### 2.4 Export, Import & Persistence
- `src/constants/exportKeys.js`: defines `EXPORT_KEYS` (**43 columns**: `t`, `p0x..p2z` [9], `v0x..v2z` [9], `a0x..a2z` [9], `KE`, `PE`, `Etot` [3], `Px..Pz` [3], `Lx..Lz` [3], `comx..comz` [3], `d01`, `d02`, `d12` [3]) and `makeEmptyHistory()`.
- `src/services/exportService.js`:
  - `EXPERIMENT_SCHEMA_VERSION = '1.0.0'`
  - `MAX_EXPERIMENT_IMPORT_BYTES = 2 * 1024 * 1024` (2 MB cap)
  - `MAX_HISTORY_ROWS = 50000`
  - `sanitizeCsvCell()` neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) while preserving finite negative numbers.
  - `buildExperimentJSON()` emits versioned envelope with `config` (including `softeningSq`, `softeningLength`, `characteristicScales`, `integrator`, `adaptiveMethod`, tolerances, `seed`), `provenance`, `initialState`, `currentState`, `baselines`, `chaos`, `terminationReason`, `samplingCadenceSec`, and `history`.
  - `parseAndValidateExperimentJSON()` guards against size limits, `__proto__`/`constructor`/`prototype` pollution, non-finite values, wrong shapes, and supports legacy array history.
- `src/services/shareUrlService.js`: URL hash state encoding/decoding with security bounds.
- `src/constants/presetMetadata.js`: `PRESET_PROVENANCE` registry covering all 8 keys in `PRESETS` with `verificationStatus` (`illustrative-only`, `provenance-verified-subset`, `unit-benchmark-verified`, `recurrence-verified`, `equilibrium-verified`, `cr3bp-verified`).
- Note: **No dataset manifest, grouped split metadata, checksum verification, or streaming/batch NDJSON/NPZ export exists yet** — this is the primary gap Phase 1 should address.

### 2.5 Workspace Dashboard & Analysis UI
- `src/features/workspace/config/panelRegistry.js`: defines 11 panels in `PANEL_CATALOG` (`energy-monitor`, `distances-monitor`, `momentum-monitor`, `numerical-diagnostics`, `body-inspector`, `chaos-monitor`, `cr3bp-jacobi`, `event-log`, `validation-lab`, `system-controls`, `batch-studio`) and `WORKSPACE_PRESETS`.
- `src/components/analysis/AnalysisDrawer.jsx`: 10 tabs (`energy`, `phasespace`, `poincare`, `momentum`, `angular`, `distances`, `error`, `chaos`, `research`, `validation`).
- **Extension fit:** Future research labs can either be registered as lazy panels in `PANEL_CATALOG` / `AnalysisDrawer` or lazy sub-routes without touching Landing/Knowledge bundles.

### 2.6 AI Assistant & Project JARVIS Architecture
- **Copilot / LLM layer (`src/features/assistant/`):**
  - `src/features/assistant/config/modelRegistry.js`: provider-neutral Groq allowlist (`DEFAULT_MODEL_ID = 'openai/gpt-oss-120b'`, plus `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `openai/gpt-oss-20b`).
  - `commands/commandParser.js`: legacy parser & tool allowlist (preset key mismatch fixed in uncommitted MP XVII changes).
  - `hooks/useAssistant.js`, `hooks/useSpeechOutput.js`, `hooks/useVoiceInput.js`.
- **Modular speech layer (`src/services/speech/`):**
  - `index.js`, `speechManager.js`, `config/speechModels.js`, `config/speechVoices.js`, `tts/kokoroTtsEngine.js`, `tts/ttsWorker.js`, `tts/browserTtsFallback.js`, `stt/webSpeechFallback.js`, `audio/audioQueue.js`, `audio/textSanitizer.js`.
- **Project JARVIS Control Engine (`src/features/agent-control/`, uncommitted MP XVII):**
  - `core/runtime.js`: `createAgentRuntime()` owning state machine (`stateMachine.js`), typed event bus (`eventBus.js`), undo manager (`undoManager.js`), epoch/idempotency, `AbortController`, and latency spans.
  - `core/policyEngine.js`: `EXECUTION_MODES` (`observe`, `guided`, `assist`, `fast`), `RISK_LEVELS` (`read_only`, `low_risk`, `medium_risk`, `high_risk`, `disallowed`), canonical argument hashing (`fnv1a_...`), bound confirmation records (`taskId`, `tool`, `argsHash`, `revision`, `ttlMs = 60_000`).
  - `tools/schemaValidator.js`: zero-dependency strict JSON-Schema-subset validator rejecting `NaN`, `Infinity`, extra properties, non-integers, and `__proto__`/`constructor`/`prototype`.
  - `tools/toolRegistry.js`: authoritative allowlist (directly verified via runtime import: `TOOL_REGISTRY` / `listTools().length === 66` tools, `WORKFLOW_RECIPES` === `6` workflows, risk levels used: `['read_only', 'low_risk', 'medium_risk', 'high_risk']`), each with `inputSchema`, `risk`, `execute`, `verify`, and optional `undo`.
  - `adapters/appAdapter.js`, `adapters/uiMap.js`, `adapters/webMcpAdapter.js` (experimental, disabled by default).
  - **Extension fit:** Future scientific tools (list datasets, inspect model card, run bounded sweep/simulation, compare benchmarks) **must** register inside `src/features/agent-control/tools/toolRegistry.js` under the existing `policyEngine.js` and `schemaValidator.js` — do **not** build a parallel tool registry.

### 2.7 Serverless API & Security Configuration
- **API routes (`api/`):**
  - `GET /api/health` (`api/health.js`): minimal `{ ok: true, status: 'operational', streamingSupported: true }`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. Does not disclose `serverConfigured`.
  - `POST /api/chat` (`api/chat.js`) & `POST /api/chat/stream` (`api/chat/stream.js`): enforce `POST` and `application/json`, server-side `GROQ_API_KEY` read (with legacy `process.env.VITE_GROQ_API_KEY` fallback on `api/chat.js:23` inside the serverless route), sliding-window rate limiter (`server/assistant/rateLimiter.js`, prefers `x-vercel-forwarded-for`), request validation (`server/assistant/requestValidator.js`), upstream abort timeout.
  - `api/models.js`: model listing route (**pre-existing bug spotted:** line 1 imports `../../src/features/assistant/config/modelRegistry.js` instead of `../src/features/assistant/config/modelRegistry.js`).
- **Security headers (`vercel.json`):**
  - Current **uncommitted** CSP:
    `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' blob: https://api.groq.com https://huggingface.co https://cdn-lfs.hf.co https://cdn-lfs-us-1.hf.co https://cdn-lfs-eu-1.hf.co https://cdn.jsdelivr.net; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`
  - **Policy discrepancy flagged:** `AGENTS.md` Section 3 states `script-src 'self'`. The uncommitted MP XVI Kokoro-82M change added `'wasm-unsafe-eval'` plus Hugging Face / jsDelivr `connect-src` origins. Preserved untouched per task rules; owner sign-off is required before merging or expanding CSP further.
  - Other headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(self), geolocation=()`.

---

## 3. Verified Scientific Conventions

Directly verified against `src/physics/` source code:

| Convention | Exact Implementation | Source |
|---|---|---|
| Dimensionality & Coordinates | 3D Cartesian arrays `[x, y, z]` per body; state shape `{ pos: number[N][3], vel: number[N][3] }` | `gravity.js`, `integrators.js` |
| Softening Parameter (`softeningSq`) | **`softeningSq` stores $\varepsilon^2$ (epsilon squared), NOT $\varepsilon$.** Default `SOFTENING_LENGTH = 0.01`, `SOFTENING_SQ = 0.0001` (`1e-4`). `SOFTENING` is a backwards-compatible alias for `SOFTENING_SQ`. | `vectorMath.js:5-7` |
| Acceleration Formula | $\mathbf{a}_i = G \sum_{j \ne i} m_j \frac{\mathbf{r}_j - \mathbf{r}_i}{\left(\lvert\mathbf{r}_j - \mathbf{r}_i\rvert^2 + \varepsilon^2\right)^{3/2}}$ computed pairwise with Newton's 3rd-law symmetry (`fi` added to `i`, `fj` subtracted from `j`) | `gravity.js:18-53` |
| Gravitational Potential | $U(\mathbf{r}) = -G \sum_j \frac{m_j}{\sqrt{\lvert\mathbf{r}_j - \mathbf{r}\rvert^2 + \varepsilon^2}}$; system $PE = -G \sum_{i < j} \frac{m_i m_j}{\sqrt{\lvert\mathbf{r}_j - \mathbf{r}_i\rvert^2 + \varepsilon^2}}$ | `gravity.js:85-103`, `conservation.js:7-28` |
| Singularity Policy | When `softeningSq === 0` and `distSq <= 0`, throws typed `PhysicsSingularityError` (`code: 'PHYSICS_SINGULARITY'`). Caught in `simulationClock.js`, pauses simulation without corrupting state. | `gravity.js:7-14`, `simulationClock.js:158-167` |
| Units | Two systems: `normalized` ($G = 1$, $L_0, M_0, T_0$) and `astronomical` ($M_\odot$, AU, Julian yr = 365.25 d, $G = 4\pi^2$). Nondimensionalization uses $T^* = \sqrt{L^{*3} / (G M^*)}$, $V^* = L^*/T^*$, $E^* = G M^{*2} / L^*$. | `units.js:4-75` |
| Preset Softening Values | `softeningSq: 0` for `figureEight`, `lagrangeTriangle`, `solarSystemJPL`, `sunEarthJupiter`; `softeningSq: SOFTENING_SQ (1e-4)` for `solarSystem`, `hierarchical`, `chaos`, `restricted`. | `presets.js` |
| Default App Integrator | `rk4` (`dt = preset.dtDefault || 0.006`), `adaptiveOn: false`, `adaptiveMethod: 'dopri45'`, `dtMin: 0.0005`, `dtMax: 0.02`, `tolerance: 1e-6`. | `App.jsx:58-96` |
| Integrators Available | `euler` (1st-order explicit), `verlet`/`leapfrog` (2nd-order symplectic Velocity Verlet), `yoshida4` (4th-order symplectic composition, negative middle weight $w_0 < 0$), `rk4` (classical 4th-order). Adaptive: `stepDoubling` (RK4) and `stepDOPRI45` (Dormand–Prince 5(4) with $C^1$ cubic Hermite dense output). | `integrators.js` |
| Adaptive Error Norm | Coordinate-independent COM-relative nondimensional RMS over $6N$ components (`err <= 1.0` accepts); `computeNextAdaptiveDt` uses safety `0.9`, exponent `-0.2`, factor clamped to `[0.2, 2.0]`. | `integrators.js:90-200`, `207-335` |
| Fixed-Step Close Encounter | In non-adaptive mode only, `simulationClock.js` scales `dt` by `closeFactor = minD < 0.08 ? max(0.05, minD / 0.08) : 1`. Dataset generators must record this exact policy or use fixed unscaled/adaptive stepping explicitly. | `simulationClock.js:98-101` |
| Chaos Metrics | Distinctly separates: (1) positional divergence (`computeSeparation`), (2) dimensionless 6N phase-space separation (`computePhaseSpaceSeparation`), (3) finite-time rate (`estimateLyapunov`), (4) segment FTLE (`computeSegmentFTLE`), and (5) variational-equation Benettin MLE (`computeTangentLyapunov` with `converged: renormCount >= 10` heuristic). | `chaos.js`, `ftle.js`, `variational.js` |
| Conserved Diagnostics | $KE = \sum \frac{1}{2} m_i \lVert\mathbf{v}_i\rVert^2$, $PE$ above, $E_{\text{tot}} = KE + PE$, $\mathbf{P} = \sum m_i \mathbf{v}_i$, $\mathbf{L} = \sum \mathbf{r}_i \times m_i \mathbf{v}_i$, $\mathbf{R}_{\text{COM}} = \frac{1}{M}\sum m_i \mathbf{r}_i$. | `conservation.js` |
| SpaceGrid Visual Mapping | Display-only $h = -H_{\max} \tanh(\lvert\Phi\rvert / \Phi_{\text{ref}})$ with visual clamp floor `VISUAL_MIN_DIST_SQ = 1e-4`. Not spacetime curvature. | `potentialField.js:7-22` |
| Seeded PRNG | Mulberry32 (`createSeededRNG`). Fast and deterministic for 32-bit seeds; adequate for UI sweeps, note periodicity limits if scaling to large Monte Carlo datasets (use explicit seed lineage per experiment record). | `prng.js` |

**Subtle caveat discovered in `simulationClock.js`:**
Line 91 and line 110 hardcode `{ LStar: 1, TStar: 1 }` when calling `renormalizeTwinState()` during live chaos mode, which is appropriate for normalized presets but does **not** auto-scale `LStar`/`TStar` for astronomical presets (`solarSystemJPL`, `sunEarthJupiter`). Any dataset/chaos analysis generator must explicitly pass physical `LStar`/`TStar` from `computeCharacteristicScales()`.

**Subtle caveats discovered in `exportService.js`:**
- `buildExperimentJSON()` reads `sim?.softeningSq ?? 1e-4`, computes `softeningLength = Math.sqrt(Math.max(0, sim?.softeningSq ?? 1e-4))`, calls `computeCharacteristicScales()` **without passing `LStar`** (always defaults to `LStar = 1.0`, even for astronomical presets), and defaults `samplingCadenceSec: 0.1` as a static literal rather than recording the actual sampling interval or integrator version hash.
- `parseAndValidateExperimentJSON()` checks `jsonText.length > MAX_EXPERIMENT_IMPORT_BYTES` (UTF-16 code units, not UTF-8 byte length) and does **not** validate `softeningSq`, `G`, `dt`, `integrator`, or individual `history` rows for finiteness/schema. Phase 1 dataset manifests must record exact `samplingCadence`, `stepPolicy` (including whether `closeFactor` was active), explicit `LStar`, byte-accurate size limits, and SHA-256 checksums.

**Subtle caveat discovered in `batchRunner.js`:**
`runBatchSweep()` clamps `runs` to `[1, 32]` and `steps` to `[1, 2000]`, but has **no** `PhysicsSingularityError` or non-finite state guard and does not record `terminationReason` per trajectory.

---

## 4. Baseline Test & Build Results (Measured 2026-12-19)

### 4.1 `npm test` — 18 / 18 Suites PASSED (Exit Code 0)
All 18 suites passed:
1. `test-physics-integrity.js` — 22/22 checks passed
2. `test-spacegrid-potential.js` — 6/6 checks passed
3. `test-independent-benchmarks.js` — 5/5 checks passed
4. `test-simulation-clock.js` — 6/6 checks passed
5. `test-roadmap-features.js` — 6/6 checks passed
6. `test-advanced-math.js` — passed
7. `test-research-grade.js` — passed
8. `test-scientific-validation.js` — passed
9. `test-quality-manager.js` — 2/2 checks passed
10. `test-workspace-and-charts.js` — 3/3 checks passed
11. `test-ai-service.js` — 5/5 checks passed
12. `test-assistant-architecture.js` — 8/8 checks passed
13. `test-security-hardening.js` — 6/6 checks passed
14. `test-export-service.js` — 3/3 checks passed
15. `test-seo-discoverability.js` — 5/5 checks passed
16. `test-external-improvements.js` — 3/3 checks passed
17. `test-voice-system.js` — 6/6 checks passed
18. `test-agent-control.js` — 12/12 checks passed (**fast-path `AgentRuntime` dispatch: `0.1445 ms/command`, 600 calls in `86.7 ms`** after `highlight_ui_element` fix; prior run before fix was `0.1478 ms/command`)

### 4.2 `npm run build` — PASSED (Exit Code 0, `15.56s` after fix)
Key bundle measurements (post-fix build; prior build was `13.32s`):

| Asset | Raw Size | Gzip Size | Notes |
|---|---|---|---|
| `dist/index.html` | `4.82 kB` | `1.61 kB` | Landing shell (zero `three`/`katex`/`.glb`) |
| `dist/assets/index-CspLPTpL.js` | `57.69 kB` | `17.79 kB` | Initial app router & landing chunk |
| `dist/assets/index-0qYCH_-x.css` | `59.72 kB` | `10.91 kB` | Global styles |
| `dist/assets/react-nf7bT_Uh.js` | `140.87 kB` | `45.26 kB` | React vendor chunk |
| `dist/assets/App-D-7Ne-k0.js` | `268.17 kB` | `86.16 kB` | Lazy `/app` simulator |
| `dist/assets/three-Cb92vWty.js` | `511.35 kB` | `130.28 kB` | Lazy Three.js vendor chunk |
| `dist/assets/ChatPanel-0teHqwQo.js` | `415.02 kB` | `120.07 kB` | Lazy AI chat + KaTeX + JARVIS UI |
| `dist/assets/WorkspaceShell-_EBUlPRv.js` | `28.20 kB` | `7.44 kB` | Lazy workspace manager |
| `dist/assets/AnalysisDrawer-hoh37uno.js` | `16.23 kB` | `5.80 kB` | Lazy analysis charts |
| `dist/assets/MultiLineChart-C4JN_-7r.js` | `12.22 kB` | `5.03 kB` | Lazy chart helper |
| `dist/assets/physicsWorker-DYf04pEe.js` | `11.24 kB` | — | Dedicated ES Web Worker |
| `dist/assets/ttsWorker-02vD3zEq.js` | `2,218.48 kB` | — | Kokoro-82M TTS worker (MP XVI uncommitted) |
| `dist/assets/ort-wasm-simd-threaded.jsep-B0T3yYHD.wasm` | **`21,596.02 kB`** | — | ONNX Runtime WASM binary (~21.6 MB) emitted in `dist/assets/` by MP XVI `kokoro-js` |

Prerendered SEO output: **10 route-specific sub-route HTML shells emitted** (`dist/index.html` + 10 = 11 total HTML files).

### 4.3 `node scripts/test-jarvis-e2e.mjs` — Initially FAILED at Check #8, Now PASSED 12/12
- **Initial failure (reproduced twice before fix):** check #8 failed at `scripts/test-jarvis-e2e.mjs:118` (`Highlighting chaos lab must auto-open left controls`, `'true' !== 'false'`).
- **Root cause:** `highlight_ui_element.execute()` in `src/features/agent-control/tools/toolRegistry.js` called `adapter.highlightElement(entry.agentId, ...)` without opening the element's containing panel (`entry.panel`: `'left'`, `'right'`, or `'bottom-drawer'`). Because `HighlightOverlay.jsx:25` hides highlights inside `[aria-hidden="true"]`, hiding `left-control-panel` and highlighting `chaos-lab-section` left `aria-hidden="true"`.
- **Fix applied:** Updated `highlight_ui_element.execute()` (8 lines in `src/features/agent-control/tools/toolRegistry.js`) to call `adapter.setPanelOpen?.('left'|'right', true)` or `adapter.setAnalysisOpen?.(true)` when the target panel is closed.
- **Re-verified result:** `node scripts/test-jarvis-e2e.mjs` → **PASS (exit 0), 12/12 checks passed, 0 console/page errors** (including checks 8b–10 previously masked by check #8).

### 4.4 Section 2.4 Baseline Regression Coverage Matrix
| Required Check (Master Prompt XVIII §2.4) | Current Coverage | Gap / Note |
|---|---|---|
| Two-body orbit sanity checks | **Covered** (`test-independent-benchmarks.js`, `test-scientific-validation.js`) | Circular Kepler & eccentric (`e = 0.5`) analytical checks |
| Three-body force symmetry & pairwise interactions | **Covered** (`test-physics-integrity.js`) | Net internal force zero & finite-difference potential gradient |
| Momentum conservation | **Covered** (`test-physics-integrity.js`) | RK4 & JPL barycentric momentum |
| Energy behaviour for each integrator | **Partial** (`test-physics-integrity.js`, `test-independent-benchmarks.js`, `test-scientific-validation.js`) | `runIntegratorComparison` runs all 6 integrators; add explicit per-integrator energy-bound assertions in Phase 1 |
| Angular momentum behaviour | **Partial** (`test-physics-integrity.js`, `test-scientific-validation.js`) | Asserted for Velocity Verlet; `runIntegratorComparison` computes `|ΔL|` for all 6 without asserting bounds |
| Deterministic repeatability (fixed ICs/seed) | **Covered** (`test-roadmap-features.js`, `test-research-grade.js`) | Mulberry32 PRNG & `runBatchSweep` tested with fixed seed |
| Pause, resume, step & reset | **Partial** (`test-simulation-clock.js`, `test-jarvis-e2e.mjs`) | Pause/resume unit-tested; reset is E2E-tested only (add unit test in Phase 1) |
| Import/export round-trip | **Partial** (`test-export-service.js`) | Checks envelope fields & `history.length`; deepen row-value & UTF-8 byte-limit checks in Phase 1 |
| Simulation state validity after preset changes | **Partial** (`test-physics-integrity.js`) | All 8 presets validated statically; add runtime preset-switch state check |
| No NaN / Infinity propagation | **Partial** (`test-simulation-clock.js`, `test-spacegrid-potential.js`, `test-physics-integrity.js`) | `batchRunner.js` lacks `PhysicsSingularityError`/non-finite guards; add in Phase 1 |

---

## 5. Safe Extension Points

| Layer | Reuse Existing | New Isolated Location | Zero-Impact Guarantee |
|---|---|---|---|
| Classical Reference Core | `src/physics/*` (`integrateStep`, `stepDOPRI45`, `computeEnergy`, `computeVariationalAcc`, `createSeededRNG`, `computeCharacteristicScales`) | Do **not** fork gravity/integrators | Reference truth stays untouched |
| Scientific Experiment & Dataset Layer (Phase 1) | `src/services/exportService.js`, `src/constants/exportKeys.js`, `src/constants/presetMetadata.js` | `src/features/experiments/` (schemas, manifest builder, validator, grouped-split spec) + `src/workers/datasetWorker.js` | Pure JS ES module + Web Worker; zero new npm deps |
| Offline Scientific ML / Quantum Package (Phase 2+) | Consumes Phase 1 JSON/NPZ manifests | `scientific/` (isolated Python `pyproject.toml`; not required for Vercel build) | Main web app deploys & runs with zero Python dependency |
| Neural / Chaos / Quantum UI Labs (Phases 2–5) | `src/features/workspace/config/panelRegistry.js` or lazy routes in `src/Root.jsx` | `src/features/neural-lab/`, `src/features/chaos-lab/`, `src/features/quantum-lab/` | Lazy-loaded; zero bytes added to `/` or `/learn` |
| JARVIS Scientific Tools (Phase 6) | `src/features/agent-control/tools/toolRegistry.js`, `schemaValidator.js`, `policyEngine.js`, `runtime.js` | Register new allowlisted tools inside existing registry; high-compute tools flagged `RISK_LEVELS.HIGH` | Single governed permission boundary |

---

## 6. Risk Register (Phase 0)

| ID | Risk | Severity | Mitigation |
|---|---|---|---|
| R-1 | **`dist/assets/` bloat from ONNX WASM** (21.6 MB `ort-wasm-*.wasm` already emitted by MP XVI `kokoro-js`) | High | Do not bundle any additional ML/quantum runtimes or weights in Vite `dist/`; keep training offline in `scientific/` and load any optional inference weights lazily. |
| R-2 | **CSP mismatch** (`AGENTS.md` says `script-src 'self'`; uncommitted `vercel.json` has `'wasm-unsafe-eval'` + HF/jsDelivr origins) | High | Do not weaken CSP further; resolve MP XVI CSP policy with repo owner prior to adding any browser WASM/ONNX ML inference. |
| R-3 | **Pre-existing `api/models.js` import path bug** (`../../src/...` instead of `../src/...`) | Medium | Fix `api/models.js:1` in a dedicated PR/commit before relying on `/api/models`. (Former E2E check #8 failure in `highlight_ui_element` is now **resolved & verified 12/12**.) |
| R-4 | **`softeningSq` convention confusion** ($\varepsilon^2$ vs $\varepsilon$) | High | Enforce explicit `softeningConvention: 'plummer_epsilon_squared'` and both `softeningSq` and `softeningLength` in every Phase 1 schema and dataset manifest. |
| R-5 | **Fixed-step `closeFactor` & unscaled chaos `LStar`/`TStar`** | Medium | Explicitly record `stepPolicy` in dataset metadata (`fixed_unscaled`, `fixed_close_factor`, `adaptive_dopri45`, `adaptive_rk4_sd`) and pass `computeCharacteristicScales()` in chaos/dataset runners. |
| R-6 | **Data leakage in chaotic ML training** | High | Mandate grouped train/val/test splits by initial-condition family, mass-ratio regime, and seed — reject random sample-level splits. |
| R-7 | **Bundle regression / Landing page contamination** | Medium | Verify `index-*.js`, `LandingPage`, `KnowledgePage`, and `test-seo-discoverability.js` after every phase. |
| R-8 | **Supply-chain / untrusted deserialization** | High | Ban `pickle` loading from untrusted sources; enforce size caps, schema validation, finite checks, and SHA-256 checksums on all imported manifests and datasets. |
| R-9 | **Scientific overclaiming** (PINN guarantees, long-horizon chaotic prediction, quantum advantage) | High | Mandatory provenance/method badges (`reference-numerical`, `ml-prediction`, `quantum-simulation`, `quantum-inspired`, `quantum-hardware`) and limitations sections. |
| R-10 | **No automated lint or TS type-checking** | Low–Medium | Rely on strict runtime schema validation (`schemaValidator.js` pattern) and Node test suites for every new module. |

---

## 7. Proposed Smallest Phase 1 Implementation Plan

**Objective:** Build the versioned experiment schema, deterministic dataset generator, quality validator, manifest/card spec, and small fixture dataset — **zero new npm dependencies, zero Python mandatory runtime, zero UI disruption.**

### Files to Add (Phase 1)
1. `src/features/experiments/schemas/experimentSchema.js` — versioned schema (`1.0.0`) with explicit `softeningConvention: 'plummer_epsilon_squared'`, `stepPolicy`, `units`, `characteristicScales`, `splitGroup`, `provenance`, finite/mass/monotonicity validators, and size/row limits reusing `schemaValidator.js` conventions.
2. `src/features/experiments/services/datasetGenerator.js` — deterministic trajectory generator calling existing `src/physics/` (`integrateStep`, `stepDOPRI45`, `computeEnergy`, `computeMomentum`, `computeAngularMomentum`, `computeCOM`, `computePairDistances`, `createSeededRNG`), supporting cancellation signal (`AbortSignal`), progress callback, explicit `stepPolicy` (fixed unscaled or adaptive DOPRI45 — **never** silent `closeFactor` mixing), and recording `terminationReason` (`completed`, `singularity`, `non_finite`, `adaptive_failure`, `escape`, `collision`, `cancelled`).
3. `src/features/experiments/services/datasetValidator.js` — validates finiteness, shape, positive masses, strict time monotonicity, missing samples, duplicate detection, energy/momentum drift summaries, provenance completeness, and SHA-256 checksum (Web Crypto / Node `node:crypto`).
4. `src/features/experiments/services/groupedSplit.js` — leak-free grouped split helper assigning splits strictly by `familyId` / `regimeId` / `seed` (with held-out out-of-distribution regime list).
5. `src/workers/datasetWorker.js` — thin ES Web Worker wrapping `datasetGenerator.js` with `progress`, `cancel`, and `dispose` messages so generation never blocks the Three.js render loop.
6. `scripts/generate-sample-dataset.mjs` — CLI script generating a tiny, reproducible demo JSON dataset + manifest + dataset card into `docs/datasets/` (or `src/features/experiments/fixtures/`).
7. `scripts/test-scientific-dataset.js` — tests determinism, schema rejection (malformed/NaN/Infinity/negative mass/oversized/proto pollution), grouped-split non-leakage, `softeningSq` convention check, failure-trajectory labeling, checksum verification, and cancellation.
8. `docs/SCIENTIFIC_DATASET_SPECIFICATION.md` & `docs/BENCHMARK_PROTOCOL.md` — concise normative specs matching the implemented schema.

### Files to Modify (Phase 1, Minimal)
- `package.json`: add `"test:dataset": "node scripts/test-scientific-dataset.js"` and append it to `"test"`.
- Leave `src/physics/*`, `src/App.jsx`, `LandingPage.jsx`, `KnowledgePage.jsx`, `vercel.json`, and `vite.config.js` untouched in Phase 1.

### Dependencies Added
- **None** (pure ES modules + existing Node 24 / browser Web Crypto API).

### Rollback Strategy
- Delete `src/features/experiments/`, `src/workers/datasetWorker.js`, `scripts/generate-sample-dataset.mjs`, `scripts/test-scientific-dataset.js`, and revert the single `package.json` script line. Zero impact on existing simulation, voice, or JARVIS features.
