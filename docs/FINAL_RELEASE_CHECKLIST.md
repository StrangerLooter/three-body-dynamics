# Final Release Checklist (Master Prompt XXVII)

**Release Classification:** **`READY WITH DISCLOSED LIMITATIONS`**  
**Push / Deploy Gate:** **HOLD — Not pushed, merged, or deployed without explicit owner approval.**

- [x] `npm test` passes (**`25/25` Node suites**, `10 s`, exit `0`)
- [x] `npm run build` passes (**`34.08 s`**, exit `0`, `10` SEO HTML shells, entry `/` `57.69 kB` / `17.79 kB` gzip)
- [x] `scientific/` `python -m pytest -q` passes (**`15/15`**, `16 s`, exit `0`)
- [x] `Analysis -> Research & Batch` crash & cancellation bugs fixed (`batchRunner.js` + `AnalysisDrawer.jsx`)
- [x] Final research paper PDF verified (`research-paper-revision/THREE_BODY_DYNAMICS_FINAL_RESEARCH_PAPER.pdf`, `4` pp., `1,920.8 kB`, `0` blank pages, `SHA-256: 5a0f159b6e041be1...`)
- [x] `AGENTS.md` public attribution & route asset isolation invariants preserved
- [x] All 6 required audit reports created under `docs/`
- [ ] **Owner review:** `vercel.json` `'wasm-unsafe-eval'` CSP directive vs `AGENTS.md` §3
- [ ] **Owner review:** Add explicit `LICENSE` file if intending OSI open-source distribution
- [ ] **Owner review:** Confirm email/ORCID/supervisor role in `publication/AUTHOR_METADATA_TO_CONFIRM.md`
- [ ] **Owner review:** Confirm whether any specific name in `TEAM_LINE` (`src/services/aiService.js`) should be changed alongside `scripts/test-ai-service.js`
- [ ] **Recommended pre-tag check:** Run 11-viewport Playwright screenshot sweep & live Vercel/Groq production smoke test
