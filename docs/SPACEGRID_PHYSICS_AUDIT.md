# SpaceGrid Physics & Rendering Audit (Sprint 0)

**Audited Files:** `src/hooks/useThreeSimulation.js`, `src/physics/gravity.js`, `src/physics/vectorMath.js`, `src/App.jsx`, `src/components/panels/LeftControlPanel.jsx`

## 1. Current SpaceGrid Code Path
- **UI Toggle:** `LeftControlPanel.jsx` (`SPACETIME FABRIC` toggle -> `onToggleVisualFlag('showSpacetime')`) sets `simRef.current.showSpacetime` and `ui.showSpacetime` in `App.jsx`.
- **Scene Construction (`useThreeSimulation.js`):**
  - Creates a `28 × 28` grid (`ST_N = 28`, `ST_EXTENT = 4.4`, `ST_BASE_Y = -1.9`) as `THREE.LineSegments` (not a filled/indexed triangulated surface).
  - Samples in the fixed world `x-z` plane at `y = -1.9`.
- **Update Cadence & Formula (`useThreeSimulation.js`):**
  - Runs inside the `uiAccum > 0.1` (10 Hz) telemetry block on even frames (`totalFrames % 2 === 0`, effectively ~5 Hz when `uiAccum` triggers).
  - Calls `computePotentialAtCoords(x, ST_BASE_Y, z, s.state.pos, s.masses, s.G)` **without passing `s.softeningSq`** (so unsoftened presets like Figure-8 and Lagrange Triangle silently use `SOFTENING_SQ = 1e-4` instead of `0`).
  - Applies arbitrary linear depth clamp `depth = Math.max(-1.8, u * 0.55)` and arbitrary "strain" color mapping.

## 2. Gaps vs Target Architecture
1. **Line-only mesh:** Uses `THREE.LineSegments` rather than an indexed triangulated surface mesh with optional wireframe.
2. **Softening mismatch:** `computePotentialAtCoords` omits `s.softeningSq`.
3. **Fixed world `x-z` slice:** Ignores the system's orbital plane / center of mass for general 3D configurations.
4. **Arbitrary height & misleading labels:** Linear clamp `-1.8` and `0.55` without a stable reference potential $\Phi_{\text{ref}}$ or smooth saturation; UI calls it `"SPACETIME FABRIC"` and `"potential depth & strain"`, overstating Newtonian scalar potential relief as spacetime curvature.
5. **Coupled to animation hook:** Sampling and geometry mutation live inside `useThreeSimulation.js` rather than separated pure physics (`src/physics/potentialField.js`) and Three.js renderer (`src/visuals/SpaceGridRenderer.js`) modules.

## 3. Implementation Plan
1. **Sprint 1:** Create `src/physics/potentialField.js` with pure, zero-allocation potential sampling, finite-difference gradient check, smooth bounded visual height mapping $h = -H_{\max}\tanh(|\Phi|/\Phi_{\text{ref}})$, and stable `orbitalPlane` / `worldXZ` sampling-plane basis construction.
2. **Sprint 2:** Create `src/visuals/SpaceGridRenderer.js` with an indexed triangulated `THREE.Mesh`, optional wireframe overlay, reusable `DynamicDrawUsage` typed buffers, clean `dispose()`, and quality tiers (`low: 32`, `medium: 64`, `high: 96`).
3. **Sprint 3–6:** Wire `SpaceGridRenderer` into `useThreeSimulation.js` (zero work when hidden, cadence-throttled, updates on pause/reset/preset/edit, passes active `softeningSq`), update UI labels in `LeftControlPanel.jsx` to **Potential Relief (SpaceGrid)** with honest Newtonian explanation, and document in `docs/`.
