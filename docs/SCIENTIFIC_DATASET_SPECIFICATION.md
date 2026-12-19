# Scientific Dataset Specification (v1.0.0)

**Document ID:** `TBD-MPXVIII-DATASET-SPEC-001`  
**Phase:** Master Prompt XVIII — Phase 1 (Experiment & Dataset Foundation)  
**Schema Module:** `src/features/experiments/schemas/experimentSchema.js`  
**Generator:** `src/features/experiments/services/datasetGenerator.js`  
**Validator:** `src/features/experiments/services/datasetValidator.js`  
**Grouped Split:** `src/features/experiments/services/groupedSplit.js`  
**Web Worker:** `src/workers/datasetWorker.js`

---

## 1. Design Principles
1. **Classical Physics as Reference Truth:** All reference trajectories call `src/physics/*` directly without forking gravity or integrators.
2. **Zero Silent Policy Mixing:** Datasets explicitly record `stepPolicy` and never silently mix the live UI's close-encounter `closeFactor` heuristic into reference trajectories.
3. **Explicit Softening Convention:** `softeningSq` stores **$\varepsilon^2$** (epsilon squared), never $\varepsilon$. Every record carries `softeningConvention: "plummer_epsilon_squared"` plus both `softeningSq` and `softeningLength` (checked to satisfy $|\text{softeningLength} - \sqrt{\text{softeningSq}}| \le 10^{-12}$).
4. **Honest Failure Preservation:** Singularities, non-finite states, collisions, escapes, adaptive failures, and cancellations are labeled explicitly via `terminationReason` — never silently dropped or replaced with zeros.
5. **Reproducible Integrity:** Canonical sorted-key JSON serialization + Web Crypto **SHA-256** checksum guarantees cross-runtime integrity across Node 24, browsers, and Web Workers.
6. **Zero New Runtime Dependencies:** Pure ES modules; no Python runtime or npm packages required.

---

## 2. Top-Level Dataset Envelope (`schemaVersion: "1.0.0"`)

```json
{
  "schemaVersion": "1.0.0",
  "manifest": {
    "datasetId": "string",
    "description": "string",
    "schemaVersion": "1.0.0",
    "generatorVersion": "1.0.0",
    "createdAt": "ISO-8601 string | 'deterministic'",
    "softeningConvention": "plummer_epsilon_squared",
    "methodLabel": "reference-numerical",
    "trajectoryCount": 8,
    "totalSamples": 122,
    "cancelled": false,
    "terminationCounts": { "completed": 7, "singularity": 1 },
    "stepPolicyCounts": { "fixed_unscaled": 4, "adaptive_dopri45": 3, "adaptive_rk4_sd": 1 },
    "maxRelEnergyDrift": 1.23e-9,
    "splitMetadata": { "...": "see §5" },
    "checksumAlgorithm": "SHA-256",
    "checksum": "<64 lowercase hex chars>"
  },
  "trajectories": [ ... ]
}
```

### Checksum Scope
The SHA-256 digest is computed over the canonical JSON serialization (lexicographically sorted object keys, `-0` normalized to `0`, finite numbers only, using ECMA-262 `JSON.stringify` / RFC 8785 number formatting) of:
```json
{ "schemaVersion": ..., "manifest": { ...without checksum & checksumAlgorithm }, "trajectories": ... }
```
*(Cross-language note: Python's default `json.dumps` switches to scientific notation below `1e-4`, whereas ECMAScript switches below `1e-6`. Python consumers verifying the canonical digest must use ECMA-262/RFC 8785 float formatting rather than raw `json.dumps`.)*

---

## 3. Trajectory Record Schema

Each entry in `trajectories` contains:
- `id`: unique non-empty string (`<= 128` chars)
- `split`: `'train' | 'val' | 'test' | 'ood' | 'unassigned'`
- `splitGroup`: `{ familyId: string, regimeId: string, seed: integer }`
- `config`:
  - `presetKey`: preset name or `'custom'`
  - `unitKey`: `'normalized' | 'astronomical'`
  - `frame`: coordinate frame label
  - `masses`: `[m0, m1, m2]` — strictly 3 finite positive numbers
  - `G`: positive finite gravitational constant (`1` normalized, `4 * pi^2` astronomical)
  - `softeningConvention`: `'plummer_epsilon_squared'`
  - `softeningSq`: finite number $\ge 0$ ($\varepsilon^2$)
  - `softeningLength`: finite number $\ge 0$ ($\varepsilon = \sqrt{\varepsilon^2}$)
  - `characteristicScales`: `{ unitKey, G, MStar, LStar, TStar, VStar, EStar }` (explicitly computed via `computeCharacteristicScales()` with inferred or caller-supplied `LStar`, never silently defaulting astronomical systems to `LStar = 1`)
  - `integrator`: `'euler' | 'verlet' | 'leapfrog' | 'rk4' | 'yoshida4' | 'dopri45' | 'stepDoubling'`
  - `stepPolicy`: `'fixed_unscaled' | 'adaptive_dopri45' | 'adaptive_rk4_sd'`
  - `dt`, `duration`, `sampleEvery`: positive finite numbers
  - `seed`: integer (Mulberry32 PRNG lineage)
  - Adaptive policies additionally require: `dtMin`, `dtMax` (`dtMin <= dtMax`), `rtol >= 0`, `atolPosition > 0`, `atolVelocity > 0`
- `provenance`: `{ source, modelScope, presetKey, verificationStatus, methodLabel, generatorVersion, runtime }`
- `initialState`, `finalState` (`null` if non-finite failure): `{ pos: [3][3], vel: [3][3] }`
- `terminationReason`: `'completed' | 'singularity' | 'non_finite' | 'adaptive_failure' | 'escape' | 'collision' | 'cancelled'`
- `terminationDetail`: human-readable string or `null`
- `samplingCadence`, `requestedDuration`, `actualDuration`, `acceptedSteps`, `rejectedSteps`, `forceEvaluations`
- `driftSummary`: recomputed and cross-checked during validation (`sampleCount`, `initialEnergy`, `finalEnergy`, `maxAbsRelEnergyError`, `finalRelEnergyError`, `maxMomentumDrift`, `maxAngularMomentumDrift`, `maxComDrift`, `minPairDistance`, `maxPairDistance`)
- `samples`: array of `{ t, pos[3][3], vel[3][3], acc[3][3], diagnostics: { KE, PE, Etot, P[3], L[3], com[3], d01, d02, d12 } }`

### Step Policies
| `stepPolicy` | Integrator | Close-Factor Scaling | Sampling Method |
|---|---|---|---|
| `fixed_unscaled` | `euler`, `verlet`/`leapfrog`, `rk4`, `yoshida4` | **Disabled** (exact `dt`) | On step cadence |
| `adaptive_dopri45` | `dopri45` | Controlled by 5(4) error norm | Exact step to `sampleEvery` boundary (`sampleMode: "exact_step"`, default) or opt-in $C^1$ cubic Hermite dense output (`sampleMode: "dense_hermite"`) |
| `adaptive_rk4_sd` | `stepDoubling` | Controlled by 6N RMS error norm | Step clamped to sample boundary |

*(Note: `sampleMode: "exact_step"` is the default for `adaptive_dopri45` because $C^1$ cubic Hermite interpolation across wide `sampleEvery` intervals can introduce interpolation energy/momentum error orders of magnitude above the 5(4) integration tolerance. The live UI loop in `src/physics/simulationClock.js` uses `closeFactor` when `adaptiveOn === false`; datasets do not silently mix that heuristic.)*

---

## 4. Security & Resource Limits
Enforced by `safeParseDatasetJSON()` and `validateDataset()`:
- `MAX_DATASET_IMPORT_BYTES`: **10 MB UTF-8** (measured via `TextEncoder.encode().byteLength`, not UTF-16 `.length`)
- `MAX_TRAJECTORIES_PER_DATASET`: **1,000**
- `MAX_SAMPLES_PER_TRAJECTORY`: **50,000**
- `MAX_TOTAL_SAMPLES`: **250,000**
- Forbidden keys rejected recursively: `__proto__`, `constructor`, `prototype`
- Non-finite JSON values rejected; `pickle` deserialization prohibited in downstream Python consumers.

---

## 5. Leak-Free Grouped Splits
Random sample-level splitting is explicitly rejected (`splitStrategy !== 'grouped'` throws).

- **`disjoint` mode (default):** Transitive union-find over `['familyId', 'regimeId', 'seed']` ensures no shared `familyId`, `regimeId`, or `seed` ever crosses splits.
- **`composite` mode:** Groups by the exact tuple `(familyId, regimeId, seed)`.
- **Out-of-Distribution (`ood`):** Configured via `oodRegimes`, `oodFamilies`, and `oodSeeds`; assigned before in-distribution partitioning.
- **Verification:** `validateGroupedSplit()` / `assertNoSplitLeakage()` audit splits and report exact leaking fields, values, and trajectory IDs.

---

## 6. Sample Fixture
Generated deterministically via:
```bash
node scripts/generate-sample-dataset.mjs --out-dir docs/datasets
node scripts/generate-sample-dataset.mjs --check
```
Files:
- `docs/datasets/sample-three-body-v1.json`
- `docs/datasets/sample-three-body-v1.manifest.json`
- `docs/datasets/SAMPLE_DATASET_CARD.md`
