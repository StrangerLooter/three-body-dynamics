# LaTeX & KaTeX Complex Mathematics Authoring Guide

This guide explains how complex physics equations are authored, maintained, and rendered across the **Three-Body Dynamics** publication package.

## 1. Three Synchronized Math Pipelines

| Output Format | Math Engine | Where to Edit | Best Used For |
|---|---|---|---|
| **Markdown -> PDF (v2)** | `matplotlib.mathtext` (`fontset='cm'`, Computer Modern, 350 DPI) embedded by `build_pdfs_v2.py` | `$$ \LaTeX\ code \|\| (eq_no) $$` lines in `*.md` | Immediate local PDF generation without installing TeX Live/MiKTeX |
| **Native LaTeX (`.tex`)** | Standard AMS-LaTeX (`amsmath`, `amssymb`, `bm`, `booktabs`) | `publication/latex/*.tex` | Overleaf, arXiv (`physics.comp-ph`), SSRN source upload, peer-reviewed journals |
| **Interactive Web HTML** | **KaTeX** (matches repo's `katex` dependency in `package.json`) | `publication/html/*.html` | Fast browser preview and accessible screen/math copy-paste |

## 2. Syntax Rules for Clean Cross-Engine Rendering

Because `matplotlib.mathtext` supports a large subset of TeX math (fractions, summations, integrals, Greek, bold vectors, roots, norms, subscripts/superscripts) without needing a full TeX distribution, follow these simple conventions inside `$$ ... || (n) $$`:

- **Use standard commands:** `\frac{a}{b}`, `\sum_{j \ne i}`, `\sqrt{x}`, `\mathbf{r}_i`, `\dot{x}`, `\ddot{\mathbf{r}}_i`, `\left( ... \right)`, `\partial`, `\approx`, `\le`, `\ge`, `\times`, `\cdot`, `\ln`, `\log_2`, `\max`, `\top`.
- **Avoid full-document-only environments** like `\begin{align}` or `\begin{bmatrix}` inside single-line `matplotlib.mathtext` blocks (keep matrices/multi-line derivations in `publication/latex/*.tex` using standard `align` / `bmatrix`, or split multi-line formulas into separate `$$ ... $$` lines in Markdown).
- **Vectors & constants:** Bold roman (`\mathbf{r}_i`, `\mathbf{v}_i`, `\mathbf{J}`) for vectors/matrices; italic (`m_i`, `r_{ij}`, `\varepsilon`) for scalars; upright (`\mathrm{CM}`, `\mathrm{FT}`, `\max`, `\ln`) for labels and operators.

## 3. Rebuilding Everything Locally

```bash
# 1. Regenerate all 10 numerical & architecture figures (300 DPI)
python publication/supplementary/scripts/generate_figures.py

# 2. Rebuild both v2 PDFs with Computer Modern LaTeX display equations
python publication/supplementary/scripts/build_pdfs_v2.py
```

To compile the native `.tex` sources into vector PDFs later, upload `publication/latex/`, `publication/figures/`, and `publication/references/references.bib` directly to **Overleaf** (or compile locally with `pdflatex` + `bibtex` if TeX Live / MiKTeX is installed).
