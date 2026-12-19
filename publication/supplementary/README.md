# Supplementary Evidence Package — Three-Body Dynamics

**Snapshot Commit:** `1a7caff` (`main`)  
**Prepared:** 2026-12-20  
**License Note:** No `LICENSE` file is present in the repository at commit `1a7caff`. Do not redistribute private source code or secrets.

## Contents
- `scripts/generate_figures.py` — Reproduces all 8 figures in `publication/figures/` directly from Newtonian ODEs and verified repository JSON logs.
- `../evidence/` — `source_claim_matrix.csv`, `feature_status.csv`, `experiment_register.csv`, `figure_provenance.csv`, `reproducibility_manifest.json`.
- `../references/` — `references.bib` and `reference_audit.csv`.

## Excluded Intentionally
No API keys, `.env*` files, user conversations, browser profiles, private credentials, or unlicensed third-party assets are included.

## Reproduction
```bash
python publication/supplementary/scripts/generate_figures.py
```
To re-run the repository test suites (requires Node 24+ and Python 3.13+):
```bash
npm test
npm run build
node scripts/generate-sample-dataset.mjs --check
```
