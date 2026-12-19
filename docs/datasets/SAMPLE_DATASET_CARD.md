# Dataset Card — `tbd-sample-reference-v1`

**Status:** Small reproducible fixture (Phase 1 demonstration & regression test artifact)  
**Schema Version:** `1.0.0`  
**Generator Version:** `1.0.0`  
**Method Label:** `reference-numerical` (authoritative classical numerical integration via `src/physics/*`)  
**Softening Convention:** `plummer_epsilon_squared` (`softeningSq` = $\varepsilon^2$, `softeningLength` = $\varepsilon$)  
**SHA-256 Checksum:** `23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b`  
**Dataset File:** `sample-three-body-v1.json` (265,126 bytes UTF-8)  
**Manifest File:** `sample-three-body-v1.manifest.json`

## 1. Purpose & Non-Claims
This fixture validates the Phase 1 experiment schema, deterministic generator, SHA-256 integrity checks, leak-free grouped splitting, and honest failure-trajectory labeling (`singularity_demo_s999`).

- **Intended use:** Schema/validator testing, cross-runtime reproducibility checks (Node 24 / Web Worker / Python), and tiny smoke tests.
- **Not intended for:** Training research-grade neural networks (8 trajectories / 122 samples is far too small for statistical generalization).
- **No claims:** Does not establish ML accuracy, chaotic long-horizon predictability, or quantum advantage.

## 2. Contents & Splits
- **Trajectories:** 8
- **Total Samples:** 122
- **Split Strategy:** `grouped` (`disjoint` union-find on `familyId`, `regimeId`, `seed`, `splitSeed = 2026`)
- **Split Counts:** train=4, val=1, test=1, ood=2
- **OOD Regimes Held Out:** `chaotic_scattering`, `singular_failure`
- **Termination Counts:** `completed`=7, `singularity`=1

| Trajectory ID | Split | Step Policy | Integrator | softeningSq ($\varepsilon^2$) | Units | Samples | Termination | Max Rel $|\Delta E|$ | Max $|\Delta L|$ |
|---|---|---|---|---|---|---|---|---|---|
| `figureEight_yoshida4_s101` | `train` | `fixed_unscaled` | `yoshida4` | `0` | `normalized` | 21 | `completed` | 6.99e-9 | 2.11e-15 |
| `figureEight_dopri45_s101` | `train` | `adaptive_dopri45` | `dopri45` | `0` | `normalized` | 21 | `completed` | 2.62e-8 | 2.16e-8 |
| `lagrangeTriangle_yoshida4_s202` | `test` | `fixed_unscaled` | `yoshida4` | `0` | `normalized` | 21 | `completed` | 1.28e-15 | 1.33e-15 |
| `hierarchical_dopri45_s303` | `train` | `adaptive_dopri45` | `dopri45` | `0.0001` | `normalized` | 16 | `completed` | 3.04e-8 | 3.11e-8 |
| `restricted_rk4sd_s404` | `train` | `adaptive_rk4_sd` | `stepDoubling` | `0.0001` | `normalized` | 16 | `completed` | 1.85e-5 | 2.17e-6 |
| `sunEarthJupiter_yoshida4_s505` | `val` | `fixed_unscaled` | `yoshida4` | `0` | `astronomical` | 11 | `completed` | 8.10e-13 | 2.43e-17 |
| `chaos_dopri45_s909` | `ood` | `adaptive_dopri45` | `dopri45` | `0.0001` | `normalized` | 16 | `completed` | 3.21e-6 | 1.77e-7 |
| `singularity_demo_s999` | `ood` | `fixed_unscaled` | `yoshida4` | `0` | `normalized` | 0 | `singularity` | n/a | n/a |

## 3. Known Limitations
- `hierarchical` and `chaos` presets are illustrative normalized benchmarks (`verificationStatus: illustrative-only`).
- `sunEarthJupiter` uses circular coplanar AU/yr Keplerian assumptions (`G = 4*pi^2`).
- `singularity_demo_s999` intentionally places two bodies at `[0, 0, 0]` with `softeningSq = 0` to verify `terminationReason: 'singularity'` handling; downstream ML loaders must filter by `terminationReason === 'completed'` unless training failure detectors.
- Softened runs (`softeningSq = 1e-4`) follow Plummer potential dynamics, not singular Newtonian $1/r$ dynamics.

## 4. Reproduction Command
```bash
node scripts/generate-sample-dataset.mjs --out-dir docs/datasets
node scripts/generate-sample-dataset.mjs --check
```
