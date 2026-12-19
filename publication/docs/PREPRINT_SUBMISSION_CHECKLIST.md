# Preprint & Journal Submission Checklist (Owner Action Required)

> **Reminder:** Nothing has been uploaded, published, or submitted automatically. Complete this checklist before sharing the manuscript externally.

## 1. Authorship, Permissions & Ethics
- [ ] Confirm Ram Vishwakarma's legal publication name, degree year, email address, and optional ORCID iD.
- [ ] Obtain explicit written approval from **Dr. Benoy Kumar Sinha** confirming **Acknowledgements only** vs. **Co-author**.
- [ ] Confirm Funding Statement ("no external funding" or specify grant/support) and Conflicts of Interest declaration.
- [ ] Review and approve the **AI-Tool Assistance Disclosure** against the target venue's policy (AI is **not** listed as an author).

## 2. Code, License & Privacy
- [ ] Decide whether to add an explicit OSI license file (`MIT` / `BSD-3-Clause` / `Apache-2.0`) if open-sourcing, **or** keep "All rights reserved" (currently no `LICENSE` file exists at commit `1a7caff`).
- [ ] Reconcile `AGENTS.md` §3 (`script-src 'self'`) with `vercel.json`'s `'wasm-unsafe-eval'` entry for Kokoro-82M WebAssembly TTS.
- [ ] If moving the GitHub repository to **private**, update the **Code Availability** statement before uploading the PDF.
- [ ] Verify no `.env*`, API keys, browser profiles, or private assets appear in any supplementary archive.

## 3. Target Venue Notes

| Venue | Primary Requirement | Status of Current v2 Package |
|---|---|---|
| **SSRN** | Clean English PDF, verified abstract, author affiliations, AI disclosure | PDF ready (< 5 MB, searchable text); needs author email & approvals |
| **ResearchGate** | Public/private rights confirmation, accurate authorship & metadata | PDF ready; confirm permissions & Dr. Sinha's role |
| **Google Scholar** | Crawlable landing page + accessible PDF (< 5 MB) + clean References | PDF < 5 MB & text-searchable; indexing is **never guaranteed** |
| **arXiv (`physics.comp-ph`)** | Compilable LaTeX `.tex` source + endorsement if first-time submitter | Native `.tex` included in `publication/latex/`; compile-check in Overleaf first |
| **JOSS** | Public OSI-licensed repo, CI tests, docs, working example, short `paper.md` | Needs `LICENSE` file, CI workflow active, and Zenodo DOI snapshot |
