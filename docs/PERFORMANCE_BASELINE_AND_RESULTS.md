# Performance Baseline & Bundle Split Results

## Problem Identified Before Changes
- `index.html` previously included `<link rel="preload" href="/models/*.glb" as="fetch">` for `sun.glb`, `realistic_jupiter.glb`, and `mars.glb`, forcing heavy 3D assets to download on initial page load.
- `src/main.jsx` eagerly imported `App.jsx`, bundling `three`, `ChatPanel`, and the full WebGL scene into the initial `/` payload.

## Implemented Optimizations
1. Removed all `.glb` `<link rel="preload">` tags from `index.html`.
2. Split `/` (`src/pages/LandingPage.jsx`, zero `three` or `katex` imports) from `/app` (`React.lazy(() => import('./App.jsx'))` in `src/Root.jsx`).

## Observed Production Build (`npm run build`)
- `dist/assets/index-DWTRuIwm.js`: `24.67 kB` (`8.03 kB` gzip) — entry router + landing shell
- `dist/assets/react-nf7bT_Uh.js`: `140.87 kB` (`45.26 kB` gzip)
- `dist/assets/App-BA6f24T_.js`: `231.07 kB` (`73.84 kB` gzip) — lazy-loaded on `/app`
- `dist/assets/ChatPanel-BnvBV9e9.js`: `284.91 kB` (`85.43 kB` gzip) — lazy-loaded on `/app`
- `dist/assets/three-Cb92vWty.js`: `511.35 kB` (`130.28 kB` gzip) — lazy-loaded on `/app`

## Observed Browser Verification (`vite preview`)
- Visiting `/` triggered **zero** requests for `three-*.js` or `.glb` files.
- Desktop (`1280x800`) and mobile (`390x844`) had zero horizontal overflow (`scrollWidth <= innerWidth`).
- Visiting `/app` rendered the WebGL `<canvas>` cleanly with zero page errors.
