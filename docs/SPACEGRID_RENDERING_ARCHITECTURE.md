# SpaceGrid Rendering Architecture

- **Renderer (`src/visuals/SpaceGridRenderer.js`):** Owns a `THREE.Group` with an indexed triangulated `THREE.Mesh` (`surfaceMesh`) and a shared-geometry wireframe overlay (`wireMesh`).
- **Quality Tiers:** `low` ($32 \times 32$, default on mobile `< 768px`), `medium` ($64 \times 64$, default on desktop), `high` ($96 \times 96$).
- **Performance Discipline:**
  - Preallocated `Float32Array` position/color buffers with `THREE.DynamicDrawUsage` (zero per-vertex allocations in update loop).
  - Hidden mode (`showSpacetime = false`) skips all CPU sampling and GPU uploads.
  - Running updates are cadence-throttled to ~25 Hz; paused state edits/resets/preset loads update immediately once and skip identical frames via signature check.
  - `dispose()` removes the group and disposes geometry and both materials.
