"""Export Overleaf/arXiv-ready AMS-LaTeX (.tex) and KaTeX HTML editions from the v2 Markdown papers."""
from __future__ import annotations

import html
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
PUB_DIR = REPO_ROOT / "publication"
TEX_DIR = PUB_DIR / "latex"
HTML_DIR = PUB_DIR / "html"
TEX_DIR.mkdir(parents=True, exist_ok=True)
HTML_DIR.mkdir(parents=True, exist_ok=True)


def md_to_latex(md_text: str, title: str, is_monograph: bool = False) -> str:
    cls = "report" if is_monograph else "article"
    preamble = rf"""\documentclass[11pt,a4paper]{{{cls}}}
\usepackage[utf8]{{inputenc}}
\usepackage[T1]{{fontenc}}
\usepackage{{lmodern}}
\usepackage[margin=2.2cm]{{geometry}}
\usepackage{{amsmath,amssymb,amsfonts,bm}}
\usepackage{{graphicx}}
\usepackage{{booktabs}}
\usepackage{{hyperref}}
\hypersetup{{colorlinks=true,linkcolor=blue,urlcolor=blue,citecolor=blue}}

\title{{{title}}}
\author{{Ram Vishwakarma\\
\small B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal, India\\
\small Academic Supervision: Dr.~Benoy Kumar Sinha, Professor, Dept.~of Physics \& Electronics, IEHE Bhopal\\
\small \textit{{Email/ORCID and supervisor role pending confirmation — see AUTHOR\_METADATA\_TO\_CONFIRM.md}}}}
\date{{December 20, 2026 \quad|\quad Repository Snapshot: \texttt{{1a7caff}} (\texttt{{main}})}}

\begin{{document}}
\maketitle
"""
    body = []
    in_code = False
    in_table = False
    for raw in md_text.splitlines():
        line = raw.rstrip()
        if line.startswith("```"):
            if in_code:
                body.append(r"\end{verbatim}")
                in_code = False
            else:
                body.append(r"\begin{verbatim}")
                in_code = True
            continue
        if in_code:
            body.append(line)
            continue
        if line.strip() == "\\pagebreak":
            body.append(r"\clearpage")
            continue
        if line.strip().startswith("$$") and line.strip().endswith("$$") and len(line.strip()) > 4:
            inner = line.strip()[2:-2].strip()
            eq = inner.split("||", 1)[0].strip()
            body.append("\\begin{equation}\n  " + eq + "\n\\end{equation}")
            continue
        m_img = re.match(r"!\[([^\]]*)\]\(([^)]+)\)", line.strip())
        if m_img:
            cap, rel = m_img.group(1), "../" + m_img.group(2)
            body.append(
                f"\\begin{{figure}}[htbp]\n\\centering\n"
                f"\\includegraphics[width=0.92\\linewidth]{{{rel}}}\n"
                f"\\caption{{{_tex_escape_inline(cap)}}}\n\\end{{figure}}"
            )
            continue
        if line.startswith("|"):
            if not in_table:
                body.append(r"\begin{verbatim}")
                in_table = True
            body.append(line)
            continue
        elif in_table:
            body.append(r"\end{verbatim}")
            in_table = False
        if line.startswith("# "):
            body.append(f"\\section{{{_tex_escape_inline(line[2:].strip())}}}")
        elif line.startswith("## "):
            body.append(f"\\subsection{{{_tex_escape_inline(line[3:].strip())}}}")
        elif line.startswith("### "):
            body.append(f"\\subsubsection{{{_tex_escape_inline(line[4:].strip())}}}")
        elif line.startswith(">"):
            body.append(r"\begin{quote}\itshape " + _tex_escape_inline(line[1:].strip()) + r"\end{quote}")
        elif line.strip() == "---":
            body.append(r"\hrule\medskip")
        else:
            body.append(_tex_escape_inline(line))
    if in_table:
        body.append(r"\end{verbatim}")
    if in_code:
        body.append(r"\end{verbatim}")
    return preamble + "\n".join(body) + "\n\n\\end{document}\n"


def _tex_escape_inline(text: str) -> str:
    # Preserve $...$ math verbatim
    tokens = []
    def save(m):
        tokens.append(m.group(0))
        return f"@@M{len(tokens)-1}@@"
    tmp = re.sub(r"\$([^$\n]+)\$", save, text)
    tmp = re.sub(r"`([^`]+)`", lambda m: r"\texttt{" + m.group(1).replace("_", r"\_").replace("%", r"\%") + "}", tmp)
    tmp = re.sub(r"\*\*([^*]+)\*\*", r"\\textbf{\1}", tmp)
    tmp = re.sub(r"\*([^*\n]+)\*", r"\\textit{\1}", tmp)
    # Escape bare underscores/percents outside commands
    tmp = tmp.replace("%", r"\%").replace("&", r"\&").replace("#", r"\#")
    for idx, val in enumerate(tokens):
        tmp = tmp.replace(f"@@M{idx}@@", val)
    return tmp


def md_to_katex_html(md_text: str, title: str) -> str:
    blocks = []
    in_code = False
    for raw in md_text.splitlines():
        line = raw.rstrip()
        if line.startswith("```"):
            blocks.append("</pre>" if in_code else "<pre class='code'>")
            in_code = not in_code
            continue
        if in_code:
            blocks.append(html.escape(line))
            continue
        if not line.strip() or line.strip() == "\\pagebreak":
            continue
        if line.strip().startswith("$$") and line.strip().endswith("$$") and len(line.strip()) > 4:
            inner = line.strip()[2:-2].strip()
            parts = [p.strip() for p in inner.split("||", 1)]
            eq, num = parts[0], (parts[1] if len(parts) > 1 else "")
            blocks.append(f"<div class='eq-row'><span class='math-display'>\\[{html.escape(eq)}\\]</span><span class='eq-num'>{html.escape(num)}</span></div>")
            continue
        m_img = re.match(r"!\[([^\]]*)\]\(([^)]+)\)", line.strip())
        if m_img:
            cap, rel = m_img.group(1), "../" + m_img.group(2)
            blocks.append(f"<figure><img src='{html.escape(rel)}' alt='{html.escape(cap)}'><figcaption>{html.escape(cap)}</figcaption></figure>")
            continue
        if line.startswith("# "):
            blocks.append(f"<h1>{html.escape(line[2:].strip())}</h1>")
        elif line.startswith("## "):
            blocks.append(f"<h2>{html.escape(line[3:].strip())}</h2>")
        elif line.startswith(">"):
            blocks.append(f"<blockquote>{_html_inline(line[1:].strip())}</blockquote>")
        elif line.startswith("|"):
            blocks.append(f"<div class='tbl-line'><code>{html.escape(line)}</code></div>")
        elif line.strip() == "---":
            blocks.append("<hr>")
        else:
            blocks.append(f"<p>{_html_inline(line)}</p>")

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"
  onload="renderMathInElement(document.body, {{delimiters:[{{left:'\\\\[',right:'\\\\]',display:true}},{{left:'$',right:'$',display:false}}]}});"></script>
<style>
  body {{ font-family: Georgia, serif; max-width: 820px; margin: 2rem auto; padding: 0 1.2rem; line-height: 1.55; color: #102a43; background: #fff; }}
  h1 {{ color: #102a43; border-bottom: 2px solid #0b69a3; padding-bottom: 0.3rem; font-size: 1.55rem; }}
  h2 {{ color: #0b69a3; font-size: 1.2rem; margin-top: 1.5rem; }}
  blockquote {{ background: #ebf8ff; border-left: 3px solid #0b69a3; padding: 0.65rem 1rem; margin: 1rem 0; font-style: italic; }}
  .eq-row {{ display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid #bcccdc; padding: 0.5rem 1rem; margin: 0.8rem 0; }}
  .math-display {{ flex: 1; text-align: center; }}
  .eq-num {{ color: #486581; font-size: 0.9rem; margin-left: 1rem; }}
  figure {{ text-align: center; margin: 1.2rem 0; }}
  figure img {{ max-width: 100%; border: 1px solid #d9e2ec; }}
  figcaption {{ font-size: 0.85rem; color: #486581; font-style: italic; margin-top: 0.3rem; }}
  code, pre.code {{ font-family: Consolas, monospace; font-size: 0.82rem; background: #f0f4f8; padding: 0.1rem 0.25rem; border-radius: 3px; }}
  .tbl-line {{ font-size: 0.78rem; overflow-x: auto; white-space: pre; }}
</style>
</head>
<body>
{chr(10).join(blocks)}
</body>
</html>
"""


def _html_inline(text: str) -> str:
    s = html.escape(text)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"\*([^*\n]+)\*", r"<em>\1</em>", s)
    return s


def main():
    p_md = (PUB_DIR / "Three_Body_Dynamics_10Page_Summary_Paper.md").read_text(encoding="utf-8")
    m_md = (PUB_DIR / "Three_Body_Dynamics_Research_Monograph.md").read_text(encoding="utf-8")

    (TEX_DIR / "Three_Body_Dynamics_10Page_Summary_Paper.tex").write_text(
        md_to_latex(p_md, "A Reproducible Web-Based Three-Body Dynamics Laboratory: Newtonian Simulation, Numerical Validation, and Governed AI-Assisted Interaction", False),
        encoding="utf-8",
    )
    (TEX_DIR / "Three_Body_Dynamics_Research_Monograph.tex").write_text(
        md_to_latex(m_md, "A Reproducible Web-Based Three-Body Dynamics Laboratory: Technical Research Monograph (v2)", True),
        encoding="utf-8",
    )
    (HTML_DIR / "Three_Body_Dynamics_10Page_Summary_Paper.html").write_text(
        md_to_katex_html(p_md, "Three-Body Dynamics — Summary Paper (v2, KaTeX)"),
        encoding="utf-8",
    )
    print(f"Exported .tex files to {TEX_DIR} and KaTeX HTML to {HTML_DIR}")


if __name__ == "__main__":
    main()
