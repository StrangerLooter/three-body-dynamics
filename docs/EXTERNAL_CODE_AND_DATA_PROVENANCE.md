# External Code & Data Provenance

1. **Zero external source code or data files were copied** from any inspected repository. All new modules (`src/constants/presetMetadata.js`, `src/services/shareUrlService.js`, and tests) are original implementations written specifically for `three-body-dynamics`.
2. **Conceptual inspirations recorded:**
   - **Preset historical metadata schema (`presetMetadata.js`):** Inspired by `sizyph/three-body-simulator` (`1217efb21d5c8448198bc9c888a23377cea6dc6c`, MIT). All dates, discoverers, and initial-condition provenance in our registry reflect verified literature already used in `src/physics/presets.js` (Moore 1993, Chenciner & Montgomery 2000, Lagrange 1772, NASA/JPL DE441 J2000.0).
   - **Compact shareable URL serialization (`shareUrlService.js`):** Inspired by `sizyph/three-body-simulator` (`share.ts`, MIT) and `Dimitriuses/gravity-simulator` (`serialization.ts`, MIT), implemented independently for 3D state (`masses`, `pos[3][3]`, `vel[3][3]`, `G`, `softeningSq`, `integrator`, `dt`) with Master Prompt XII security validation (length cap `2048`, finite bounds clamping, schema versioning).
3. **Unlicensed repositories (`Joliaus/three-body-problem-python`):** No code, assets, or parameters were copied.
