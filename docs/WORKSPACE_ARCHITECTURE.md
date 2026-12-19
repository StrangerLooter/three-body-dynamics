# Workspace Architecture (Master Prompt XI)

- **Default Screen Preservation:** The 3D Simulation screen (`App.jsx` + `useThreeSimulation.js`) remains the default view with unchanged visual layout and controls.
- **Optional Multi-Screen Workspace (`src/features/workspace/`):** Opened via the `WORKSPACE` button in `TopStatusBar.jsx` without unmounting or pausing the 3D simulation.
- **Window Manager (`workspaceReducer.js` + `WorkspaceWindow.jsx`):**
  - Supports Drag (title bar pointer capture), Resize (corner handle), Minimize (to dock), Maximize/Restore, Focus/Z-order, and upper-right Close (`×`).
  - Persists layout-only state under `three_body_workspace_layout_v1` (`WORKSPACE_SCHEMA_VERSION = 1`) with automatic clamping and corruption recovery.
- **Read-Only Data Layer (`src/features/dashboard/data/`):** `selectDashboardSnapshot` and `eventLog.js` expose live simulation state without duplicating physics truth.
