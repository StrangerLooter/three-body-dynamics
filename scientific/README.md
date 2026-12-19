# `tbd-scientific` — Isolated Neural Lab Baseline Package (Phase 2)

This Python package is an **isolated offline research package** for Three-Body Dynamics.
It is **never required** by the production Vite/Vercel web application, the classical simulation engine (`src/physics/*`), or any serverless route (`api/*`).

## Scope & Scientific Principles
- **Classical physics remains the reference source of truth** (`reference-numerical`).
- **No `pickle` deserialization** anywhere in this package. Datasets are loaded strictly via safe JSON with UTF-8 byte caps, forbidden-key guards (`__proto__`, `constructor`, `prototype`), Pydantic v2 schema validation, and SHA-256 checksum verification.
- **No heavy ML frameworks** (`torch`, `jax`, `qiskit`, `pennylane` are intentionally excluded). Baselines are implemented in deterministic pure `numpy` for transparent math, fast CPU execution, and reproducible inspection.
- **Exact cross-runtime digest verification:** `dataset_loader.py` reproduces the ECMA-262 canonical JSON SHA-256 digest used by `src/features/experiments/` (`23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b` for `docs/datasets/sample-three-body-v1.json`) and also provides raw-file UTF-8 SHA-256 verification (`compute_file_sha256` / `verify_file_sha256`).
  - Canonical JSON SHA-256 (`sample-three-body-v1.json`): `23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b`
  - Raw UTF-8 file SHA-256 (`sample-three-body-v1.json`, 265,126 bytes): `9e7c9dde7c2fb7a97e7b59f975e91bd39177f16f5e691b880e1091089d09c539`

## Quick Start
From the repository root:

```bash
# Run pytest suite (uses existing Python env with numpy, scipy, pydantic, pytest)
cd scientific
python -m pytest

# Regenerate Phase 2 baseline evaluation report
python -m tbd_scientific.run_baseline
```

No `pip install` of heavy frameworks is required. If running outside `scientific/`, set `PYTHONPATH=scientific/src`.

## Modules
- `schemas.py` — Pydantic v2 contracts mirroring `src/features/experiments/schemas/experimentSchema.js` (`v1.0.0`).
- `dataset_loader.py` — Safe JSON loader, canonical ECMA-262 SHA-256 & raw-file SHA-256 verifiers, disjoint union-find grouped-split leakage checker, failure-trajectory separation, and leak-free sliding-window builder.
- `physics.py` — NumPy mirror of softened Newtonian gravity (`softeningSq = ε²`), energy, linear/angular momentum, and RK4 classical reference stepper.
- `models/baselines.py` — `PersistenceBaseline`, `ConstantVelocityBaseline`, and `RidgeTransitionModel` (Baseline 1).
- `models/sequence_mlp.py` — `WindowedSequenceMLP` (Baseline 2: compact deterministic NumPy MLP with explicit L2 weight decay, bounded epochs, and JSON-only weight export).
- `evaluation.py` — Held-out grouped-split evaluation pipeline reporting position/velocity RMSE & MAE (raw & nondimensional), `|ΔE|`, `|ΔL|`, rollout horizon curves, runtime, and model sizes per split/regime (including OOD and explicitly excluded failure fixtures).
- `run_baseline.py` — Reproducible CLI generating `docs/benchmarks/phase2-neural-baseline.json`.
