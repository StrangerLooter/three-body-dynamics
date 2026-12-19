# Responsive & Performance Audit

**Repository:** `StrangerLooter/three-body-dynamics`  
**Baseline Revision:** `6369030` (+ SpaceGrid wireframe update)  
**Audit Date:** 2026-12-19

## 1. Verified Layout & Responsive Issues
1. **Hard `min-h-[600px]` Clipping on Short Viewports** (`src/App.jsx:948`):
   - Measured in headless Edge (Playwright): at `320×568` (`small-phone`), `canvasHeight` is `600px` (`32px` clipped); at `844×390` (`phone-landscape`), `canvasHeight` is `600px` (`210px` clipped, pushing transport bar off-screen).
2. **Legacy `100%` Viewport Height Without Dynamic Viewport or Safe Areas** (`index.html:16-24`, `src/index.css:16-25`):
   - Uses `height: 100%` and `overflow: hidden` without `100dvh` / `100svh` or `env(safe-area-inset-*)` / `viewport-fit=cover`.
3. **Fixed Panel Widths & Scattered Offsets** (`LeftControlPanel.jsx`, `RightTelemetryPanel.jsx`, `App.jsx`):
   - Side panels use fixed `w-60` (`240px`) and fixed `top-11` / `bottom-14` offsets. Opening both panels on `< 640px` phones leaves `< 0px`–`120px` of visible 3D scene.
4. **No Mobile Sheet/Drawer Mutual Exclusion or Touch-Friendly Affordances**:
   - On phones, opening Controls, Telemetry, Chat, and Analysis can overlap simultaneously. Primary mobile controls need `>= 44×44` CSS px touch targets and single-active-sheet behavior.
5. **No Dedicated Large-Display / TV Mode (`>= 1920px`)**:
   - 4K/TV screens receive the same small `10px–11px` monospaced controls and lack overscan-safe margins or 10-foot UI scaling.

## 2. Verified Rendering, Interaction & React Issues
1. **Static Initialization-Only DPR Cap** (`src/hooks/useThreeSimulation.js:181-182`):
   - `dprCap = window.innerWidth < 768 ? 1.5 : 2` is evaluated once at mount and never updated on resize, display change, or performance degradation.
2. **No Adaptive Quality Tiers or Frame-Time Hysteresis**:
   - Starfield density, SpaceGrid resolution, DPR cap, and shadow/antialiasing do not adapt to low-end devices or sustained frame-time spikes.
3. **Unpaused/Hidden RAF Loop** (`src/hooks/useThreeSimulation.js:568-575`):
   - `requestAnimationFrame` continues running at full cadence even when `document.hidden` is `true` or when paused with no camera motion.
4. **Missing Multi-Touch Gestures & Pointer Capture Cleanup** (`src/hooks/useThreeSimulation.js:462-540`):
   - Only single-pointer drag is handled; two-finger pinch-to-zoom, two-finger pan, `pointercancel`, `lostpointercapture`, and scoped `touch-action: none` on the canvas are missing.
5. **Missing WebGL Context Loss/Restoration Handlers** (`src/hooks/useThreeSimulation.js`):
   - `webglcontextlost` and `webglcontextrestored` events are not handled.
6. **No Code-Splitting / Lazy Loading for Heavy Optional UI** (`src/App.jsx`):
   - `ChatPanel`, `AnalysisDrawer`, `WelcomeScreen`, and KaTeX-dependent components are bundled eagerly into the main entry chunk (`495.71 kB` raw / `153.84 kB` gzip).

## 3. Hypotheses Requiring Post-Edit Profiling
- Whether offloading 3-body integration to `physicsWorker.js` improves main-thread frame times vs. keeping 3-body RK4/Verlet/Yoshida4 on the main thread (since 3-body force evaluation is $O(1)$ per substep, GPU fill-rate and React/DOM updates may dominate).
- Impact of `preserveDrawingBuffer: true` vs. on-demand capture pass on mobile WebGL fill-rate.

## 4. Prioritized Implementation Plan
1. **Phase 1:** Dynamic viewport (`100dvh`/`100svh`), safe-area tokens, remove `min-h-[600px]`, documented z-index layers.
2. **Phase 2:** Mobile-first bottom-sheet/drawer architecture, mutual exclusion on `< 768px`, `>= 44px` touch targets, multi-touch pinch/pan + `pointercancel`.
3. **Phase 3:** Tablet hybrid layout, desktop workstation preservation, ultrawide/4K/TV mode (`10-foot` scale + overscan padding + keyboard/remote focus).
4. **Phase 4:** Adaptive Quality Manager (`Auto`, `Low`, `Balanced`, `High`) with hysteresis, dynamic DPR, hidden-tab pause, WebGL context-loss recovery.
5. **Phase 5:** Lazy-load `ChatPanel`, `AnalysisDrawer`, `WelcomeScreen`; profile worker vs. main-thread physics.
6. **Phase 6–7:** Accessibility hardening, 14-viewport Playwright QA matrix, before/after benchmarks & screenshots.
