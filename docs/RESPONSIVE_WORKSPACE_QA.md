# Responsive Workspace QA

- **Phone (`< 768px`):** Floating desktop windows are disabled (`isMobile`); workspace panels render as a vertically scrollable single-column stack with full-width cards and reachable `Minimize` / `Close` buttons.
- **Desktop (`>= 768px`):** Movable/resizable floating windows are clamped within viewport bounds (`clampWindowBounds`) and respect `TopStatusBar` and `TransportBar` safe offsets.
- **Automated Verification:** `scripts/test-workspace-and-charts.js` verifies window lifecycle, viewport clamping, corrupted layout recovery, timestamp mapping, `NaN` gaps, and 50k-sample downsampling.
