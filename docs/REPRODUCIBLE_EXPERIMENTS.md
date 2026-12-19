# Reproducible Experiments

- **Manifest Schema (`src/services/exportService.js`, `EXPERIMENT_SCHEMA_VERSION = '1.0.0'`):** Records `presetKey`, `units`, `frame`, `masses`, `radii`, `G`, `softeningSq`, `softeningLength`, `characteristicScales`, `integrator`, `dt`, `adaptiveOn`, `adaptiveMethod`, `tolerances`, `seed`, `initialState`, `currentState`, `provenance`, and sampled `history`.
- **Monte Carlo Batch Sweeps (`src/physics/batchRunner.js`):** Uses `createSeededRNG(seed)` for deterministic perturbed ensembles, exportable as CSV (`batchSweepToCSV`).
- **Validation Laboratory (`src/physics/validationLab.js`, `AnalysisDrawer.jsx`):** Runs identical initial conditions across 6 integrators and exports reproducible Markdown validation reports.
