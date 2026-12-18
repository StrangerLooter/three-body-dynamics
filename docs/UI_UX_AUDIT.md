# UI/UX, Accessibility & Responsive Audit (Master Prompt V)

**Repository:** `https://github.com/StrangerLooter/three-body-dynamics`  
**Audit Date:** 2026-12-19

## 1. Existing Visual Identity (Preserved)
- Deep navy/black space canvas (`#02040a` / `#000000`), dark translucent panels (`bg-black/40` to `bg-[#040812]`).
- Cyan primary interaction accent, violet secondary accent, amber informational/warning accent, restrained red critical accent.
- Monospaced scientific/telemetry aesthetic (`JetBrains Mono`, `Space Grotesk`, `Orbitron`).

## 2. Concrete Issues Identified
1. **Shared Controls & Accessibility (`src/components/common/*`, `src/index.css`):**
   - `Section` uses a clickable `<div>` instead of a semantic `<button aria-expanded={open}>`.
   - `ToggleRow` button lacks `role="switch"` and `aria-checked={value}`.
   - `PresetBtn` and `SmallBtn` lack `aria-pressed={active}`.
   - `MiniInput` and `RangeSlider` lack `aria-label` / accessible name forwarding.
   - No global `:focus-visible` ring or `@media (prefers-reduced-motion: reduce)` rule in `src/index.css`.
2. **Top Status Bar (`src/components/panels/TopStatusBar.jsx`):**
   - Uses `hidden md:flex` on the entire telemetry + action bar, hiding `Audio`, `Screenshot`, `Fullscreen`, `Help`, `API Settings`, and `Copilot` on `<768px` mobile viewports.
   - Fix: Add a compact mobile action bar + overflow menu (`⋯`) so every action remains accessible on narrow screens (`360px`–`767px`) without wrapping or tall bars.
3. **Transport Bar (`src/components/panels/TransportBar.jsx`):**
   - Renders a repeating 20-second bar `style={{ width: (simTime % 20) * 5 + '%' }}` that misleads users into thinking the simulation progresses toward a 20s completion.
   - Fix: Replace with an honest elapsed simulation time readout (`T = ...s`), speed multiplier, and optional queued simulation backlog indicator (`simBacklog`) when non-zero.
4. **Analysis Charts (`src/components/analysis/MultiLineChart.jsx`, `AnalysisDrawer.jsx`):**
   - Time-series paths currently space points by array index `(i / (nv - 1)) * w` rather than actual simulation timestamps `tArr[i]`, distorting nonuniform/adaptive runs.
   - Phase-space helper text calls curves `"strange attractors = chaos"`.
   - Fix: Plot time-series against actual `tArr` timestamps, guard against `Math.min/max(...largeArray)` stack limits, and refine phase-space wording honestly.
5. **Warnings (`src/components/hud/WarningCard.jsx`):**
   - Uses `animate-ping` continuously and `window.addEventListener` without unmount cleanup if dragged while unmounting.
   - Fix: Remove `animate-ping` (respect reduced motion), add unmount pointer listener cleanup, and add severity icon/text badge alongside color.
6. **Left & Right Panels (`LeftControlPanel.jsx`, `RightTelemetryPanel.jsx`):**
   - Improve responsive widths (`w-56 sm:w-64`), unit-aware telemetry display (`units` from active preset), and touch-friendly button padding.
