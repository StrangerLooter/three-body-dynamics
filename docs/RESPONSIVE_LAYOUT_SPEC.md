# Responsive Layout Specification

## 1. Breakpoint System
| Tier | Width Range (CSS px) | Primary Composition |
|---|---|---|
| Compact / Standard / Large Phone | `< 640px` | Full-screen 3D stage; compact top bar; thumb-friendly bottom transport bar; single active slide-up bottom sheet for Controls, Telemetry, Analysis, or AI Chat (mutually exclusive). |
| Tablet Portrait / Phone Landscape | `640px – 1023px` | Compact top bar + transport bar; single overlay drawer (`clamp(260px, 42vw, 340px)`) at a time on portrait; optional dual panels on landscape only when center canvas `>= 420px`. |
| Laptop / Desktop | `1024px – 1919px` | Full workstation: independent collapsible Left Control Panel (`clamp(224px, 18vw, 272px)`) and Right Telemetry Panel (`clamp(224px, 18vw, 272px)`), bottom Analysis Drawer, floating AI Copilot. |
| Large / Ultrawide / 4K / TV | `>= 1920px` (or TV Mode toggle) | Overscan-safe margins (`clamp(8px, 1.5vw, 24px)`), scaled typography (`--ui-scale`), bounded panel max-widths (`320px`), centered max-width transport/analysis bars so controls do not stretch across 32:9/4K widths. |

## 2. CSS Layout Tokens & Stacking Order
Defined in `src/index.css`:
- `--app-height`: `100vh` fallback → `100svh` → `100dvh`
- `--safe-top`, `--safe-right`, `--safe-bottom`, `--safe-left`: `env(safe-area-inset-*)`
- `--topbar-h`: `clamp(42px, 5vh, 56px)`
- `--transport-h`: `clamp(48px, 6.5vh, 64px)`
- `--panel-w`: `clamp(228px, 20vw, 276px)`
- **Z-index layers:**
  - `0`: WebGL Canvas (`touch-action: none`)
  - `5`: 3D Body Labels overlay
  - `20`: Side Panels / Mobile Bottom Sheets / Analysis Drawer
  - `30`: Top Status Bar, Transport Bar, AI Chat Panel
  - `40`: Warning Notifications
  - `50`: Modals (API Key, Shortcuts, WebGL Error / Context Loss)
  - `60`: Welcome Screen overlay
