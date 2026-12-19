"""Pre-flight delimiter linter + sub-second Typst 0.15 vector PDF compiler + QA preview renderer.
Inspired by StrangerLooter/ai-agent-for-physics-translation (strips escaped \\$ before parity checks).
"""
from __future__ import annotations

import os
import re
import time
from pathlib import Path

import pymupdf
import typst

REPO_ROOT = Path(__file__).resolve().parents[3]
TYP_DIR = REPO_ROOT / "publication" / "typst"
QA_DIR = Path(r"C:\Users\ram\.gemini\antigravity\brain\2eb15545-757c-4b3d-b5a8-2b22af1eee6f\scratch\typst_qa")
QA_DIR.mkdir(parents=True, exist_ok=True)


def lint_typst_delimiters(text: str) -> list[str]:
    issues = []
    # Strip line comments and escaped literal currency \$
    cleaned_lines = []
    for line in text.splitlines():
        s = re.sub(r"//.*$", "", line)
        s = s.replace(r"\$", "")
        cleaned_lines.append(s)
    cleaned = "\n".join(cleaned_lines)

    # Check unescaped $ parity
    dollar_count = cleaned.count("$")
    if dollar_count % 2 != 0:
        issues.append(f"Odd number of unescaped '$' math delimiters ({dollar_count})")

    # Check bracket/brace/paren balance outside quoted strings
    no_strings = re.sub(r'"[^"]*"', "", cleaned)
    pairs = {"(": ")", "[": "]", "{": "}"}
    stack = []
    for ch in no_strings:
        if ch in pairs:
            stack.append(pairs[ch])
        elif ch in pairs.values():
            if not stack or stack.pop() != ch:
                issues.append(f"Mismatched closing delimiter '{ch}'")
                break
    if stack:
        issues.append(f"Unclosed delimiters remaining: {''.join(stack[:10])}")
    return issues


def compile_one(typ_name: str, pdf_name: str, preview_pages: list[int]):
    typ_path = TYP_DIR / typ_name
    pdf_path = TYP_DIR / pdf_name
    src = typ_path.read_text(encoding="utf-8")

    issues = lint_typst_delimiters(src)
    if issues:
        print(f"LINT WARNINGS in {typ_name}: {issues}")
    else:
        print(f"LINT OK: {typ_name} (delimiter parity verified)")

    t0 = time.perf_counter()
    typst.compile(str(typ_path), output=str(pdf_path), root=str(REPO_ROOT / "publication"))
    dt_ms = (time.perf_counter() - t0) * 1000.0

    doc = pymupdf.open(str(pdf_path))
    blanks = [i + 1 for i, p in enumerate(doc) if len(p.get_text().strip()) < 10 and len(p.get_images()) == 0]
    size_kb = pdf_path.stat().st_size / 1024.0
    print(f"COMPILED {pdf_name}: {len(doc)} pages, {size_kb:.1f} kB, {dt_ms:.0f} ms, blanks={blanks}")

    tag = typ_name.replace(".typ", "")
    for idx in preview_pages:
        if idx < len(doc):
            doc[idx].get_pixmap(dpi=135).save(str(QA_DIR / f"{tag}_p{idx + 1}.png"))


def main():
    compile_one("Three_Body_Dynamics_Summary_Paper.typ", "Three_Body_Dynamics_Summary_Paper_Typst.pdf", [0, 1, 2])
    compile_one("Three_Body_Dynamics_Research_Monograph.typ", "Three_Body_Dynamics_Research_Monograph_Typst.pdf", [0, 2, 4])


if __name__ == "__main__":
    main()
