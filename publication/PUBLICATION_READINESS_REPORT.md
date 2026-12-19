# Publication Readiness & Limitations Report

**Project:** Three-Body Dynamics  
**Repository Snapshot:** `https://github.com/StrangerLooter/three-body-dynamics` @ `1a7caff` (`main`)  
**Date:** 2026-12-20  
**Status:** Draft ready for human author review — **NOT submitted to any platform or journal**

## 1. Deliverables Produced

| Artifact | Path | Purpose |
|---|---|---|
| Research Monograph (editable Markdown) | `publication/Three_Body_Dynamics_Research_Monograph.md` | Full technical monograph grounded in verified repo code, equations, tests, and limitations |
| Research Monograph (searchable PDF) | `publication/Three_Body_Dynamics_Research_Monograph.pdf` | Publication-style A4 PDF with embedded fonts, tables, equations, and 8 figures |
| 10-Page Summary Paper (editable Markdown) | `publication/Three_Body_Dynamics_10Page_Summary_Paper.md` | Concise 10-page paper derived strictly from the monograph |
| 10-Page Summary Paper (searchable PDF) | `publication/Three_Body_Dynamics_10Page_Summary_Paper.pdf` | Formatted ~10-page A4 PDF suitable for owner review & preprint preparation |
| Author Confirmation Checklist | `publication/AUTHOR_METADATA_TO_CONFIRM.md` | Explicit placeholders for unconfirmed email, ORCID, supervisor role, funding, COI, license |
| Traceability Package | `publication/evidence/*` & `publication/references/*` | Claim matrix, feature status, experiment register, figure provenance, manifest, BibTeX |
| Figures & Script | `publication/figures/*.png` & `publication/supplementary/scripts/generate_figures.py` | 8 reproducible 300-DPI figures (7 data/ODE plots + 1 architecture schematic) |

## 2. Publication Platform Comparison (Do Not Submit Automatically)

| Platform | Role | Key Checks Required Before Owner Submission |
|---|---|---|
| **SSRN** | Working-paper / preprint repository | Verify English PDF, author names/affiliations, abstract, AI disclosure policy, copyright permissions |
| **ResearchGate** | Research-sharing network | Verify public/private file rights, institutional affiliation, and policy compliance |
| **Google Scholar** | Scholarly indexing service | Requires crawlable landing page, accessible searchable PDF (< 5 MB recommended), clean metadata/references; indexing is **never guaranteed** |
| **Peer-Reviewed Journal** | Formal peer-reviewed venue | Must match scope, journal template, length, peer review, code/data availability policy, and ethics disclosures |
| **Zenodo / DOI Archive** | Versioned research output archive | Only archive an owner-approved subset (do not archive private source code accidentally) |

## 3. Private Repository Transition Checklist
- Record exact public snapshot SHA (`1a7caff`) and observation date (`2026-12-20`) before changing repo visibility.
- Confirm no secrets exist in client bundles or git history; exclude `.env.local` and `.github/` as needed.
- Update the manuscript's **Code Availability** statement if the repository transitions from public to private.
- Decide whether to keep `https://three-body-dynamics.vercel.app/` live and whether to add an explicit software license.

## 4. Critical Gaps / Honest Limitations
1. **No `LICENSE` file** in the repository at `1a7caff` — do not claim OSI open-source licensing.
2. **REBOUND cross-validation not executed** (library not installed in runtime environment).
3. **ML baselines** evaluated on an 8-trajectory pipeline fixture (`tbd-sample-reference-v1`); neither beats `constant-velocity-v1` or `classical-rk4-ref`.
4. **Adaptive-assist** is a heuristic initial-step seeder (`speedupMeasured: false`).
5. **Quantum lab** is a noise-free classical 1–4 qubit statevector simulator (`hardwareExecuted: false`, `quantumAdvantageClaimed: false`).
6. **Project JARVIS audio hardware not benchmarked** (synthetic dispatch `0.2771 ms/cmd` is NOT end-to-end spoken microphone latency).
7. **CSP policy review pending** (`vercel.json` `'wasm-unsafe-eval'` for Kokoro-82M WASM vs `AGENTS.md` §3).
8. **Author metadata unconfirmed** — email, ORCID, funding, COI, and Dr. Sinha's supervisor-vs-co-author status require owner sign-off.
