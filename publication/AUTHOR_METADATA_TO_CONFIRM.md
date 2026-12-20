# Author Metadata & Publication Decisions Requiring Owner Confirmation

> **Status:** Draft prepared from verified repository metadata at commit `1a7caff` (`main`).  
> Do **not** submit any manuscript until the human author(s) confirm every item below.

## 1. Authorship & Affiliation

| Field | Repository Value | Action Required |
|---|---|---|
| Primary Author | **Ram Vishwakarma** (`src/config/creatorProfile.js`) | Confirm legal name format for publication. |
| Role | Project Creator & Lead Developer | Confirm CRediT roles (Conceptualization, Software, Investigation, Visualization, Writing). |
| Affiliation | B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal, Madhya Pradesh, India | Confirm official institutional affiliation wording and year/program status. |
| Corresponding Email | `rv324102@gmail.com`, `ramv324527@gmail.com` | Provided by owner (Dec 20, 2026). Confirm which address to designate as primary on SSRN/journals. |
| ORCID iD | `https://orcid.org/0009-0002-8666-0722` | Verified and added as clickable link in `RESEARCH_PAPER_REVISED.typ` & final PDF. |
| Academic Supervisor | **Dr. Benoy Kumar Sinha**, Professor, Department of Physics & Electronics, IEHE Bhopal | Confirm whether Dr. Sinha should be listed in **Acknowledgements only** or as a **co-author** (requires explicit written permission). |

## 2. Repository, Code Availability & Licensing

| Field | Current Observed Status | Action Required |
|---|---|---|
| Repository URL | `https://github.com/StrangerLooter/three-body-dynamics` | Confirm snapshot commit `1a7caff` and whether the repository will transition to **private** before dissemination. |
| License File | **None present** at commit `1a7caff` | Do not claim "open source" without adding a license file or clearly stating "No license file; code access governed by repository owner." |
| Live Deployment | `https://three-body-dynamics.vercel.app/` (`/app` simulator) | Confirm whether the public URL should remain linked in the manuscript. |
| CSP Policy (`vercel.json` vs `AGENTS.md`) | `vercel.json` includes `'wasm-unsafe-eval'` for local Kokoro-82M WASM; `AGENTS.md` §3 notes owner review pending | Sign off on amending `AGENTS.md` or removing Kokoro-82M WASM. |

## 3. Ethics, Conflicts & Disclosures

| Statement | Status | Action Required |
|---|---|---|
| Funding Statement | *[UNCONFIRMED]* | Confirm "This research received no external funding" or list grants/support. |
| Conflicts of Interest | *[UNCONFIRMED]* | Authors must explicitly declare any conflicts of interest (or none). |
| AI-Tool Assistance Disclosure | Draft included in monograph & 10-page paper | Review and adjust disclosure wording to satisfy target platform/venue (e.g., SSRN, ResearchGate, journal). AI is **not** listed as an author. |
| Human-Subject Studies | None conducted | Confirm no human participant data were collected. |
| External Asset Permissions | Planetary `.glb` models / NASA/JPL DE441 epoch snapshot | Verify license/attribution notes for all assets in `public/models/` and `public/images/`. |

## 4. Target Dissemination Venue

- [ ] SSRN preprint / working paper
- [ ] ResearchGate upload
- [ ] Google Scholar crawlable landing page / institutional repository
- [ ] Peer-reviewed journal (specify target journal and template)
- [ ] Zenodo / DOI archive of an owner-approved supplementary reproducibility subset (do **not** archive private code inadvertently)
