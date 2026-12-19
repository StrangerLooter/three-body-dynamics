# Workspace & Dashboard Audit (Master Prompt XI)

**Inspected Commit:** `7c2db85`  
**Audit Date:** 2026-12-19

## 1. Existing Architecture & Gaps
| Area | Existing Behavior | Reusable State / Modules | Gaps | Risk |
|---|---|---|---|---|
| App shell / navigation | Single 3D simulation screen with `TopStatusBar` + `TransportBar` + `AnalysisDrawer` | `App.jsx`, `TopStatusBar.jsx`, `TransportBar.jsx` | No multi-screen workstation switcher or floating window mode | Must preserve default 3D screen look |
| Simulation canvas | `useThreeSimulation.js` mounts WebGL canvas once | `simRef`, `sysBRef`, `historyRef` | Must remain mounted & active when workspace opens | High if canvas unmounts |
| Left/right panels | `LeftControlPanel.jsx`, `RightTelemetryPanel.jsx` (responsive sheets on mobile) | `ui` state in `App.jsx` | Keep intact on default Simulation screen | Low |
| Analysis drawer | `AnalysisDrawer.jsx` with 10 tabs | `historyRef.current`, `validationLab.js`, `batchRunner.js` | Fixed bottom drawer height; no multi-panel view | Low |
| Existing graph engine | `MultiLineChart.jsx` (`600×128` SVG) | `MultiLineChart.jsx` | Uses `Math.min(...all)` (stack risk on huge arrays), lacks interactive hover crosshair/tooltip, legend toggles, and min-max downsampling | Medium |
| Simulation history | Bounded arrays in `historyRef.current` (`MAX_HISTORY = 2000`) | `makeEmptyHistory()` | Need read-only dashboard selector & event log | Low |
| Worker communication | Optional `physicsWorker.js` with epoch guard | `workerOn` flag | Preserve exact worker behavior | Low |
| Responsive breakpoints | `100dvh`, safe-area tokens, mobile bottom sheets | `index.css` tokens | Floating windows must adapt to single-column cards on `< 768px` | Medium |
| Accessibility | Focus-visible, ARIA labels, Escape close | `useKeyboardShortcuts.js` | Window controls need keyboard move/close & ARIA labels | Low |
| Persistence | Experiment JSON/CSV + IndexedDB Copilot | `exportService.js` | Need versioned workspace layout persistence + corruption recovery | Low |
| Exports | CSV, JSON experiment manifest, MD reports | `exportService.js` | Keep 100% compatible | Low |
