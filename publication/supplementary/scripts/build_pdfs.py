"""Build publication-grade searchable A4 PDFs from Markdown sources using ReportLab.
Produces:
  1. publication/Three_Body_Dynamics_Research_Monograph.pdf
  2. publication/Three_Body_Dynamics_10Page_Summary_Paper.pdf
"""
from __future__ import annotations

import re
from pathlib import Path
from xml.sax.saxutils import escape

import matplotlib
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm, mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from PIL import Image as PILImage

# Register embedded TrueType fonts with full Greek/math Unicode support
_WIN_FONTS = Path(r"C:\Windows\Fonts")
_MPL_TTF = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
if (_WIN_FONTS / "times.ttf").exists():
    pdfmetrics.registerFont(TTFont("TimesUni", str(_WIN_FONTS / "times.ttf")))
    pdfmetrics.registerFont(TTFont("TimesUni-Bold", str(_WIN_FONTS / "timesbd.ttf")))
    pdfmetrics.registerFont(TTFont("TimesUni-Italic", str(_WIN_FONTS / "timesi.ttf")))
    pdfmetrics.registerFont(TTFont("TimesUni-BoldItalic", str(_WIN_FONTS / "timesbi.ttf")))
    pdfmetrics.registerFontFamily(
        "TimesUni", normal="TimesUni", bold="TimesUni-Bold",
        italic="TimesUni-Italic", boldItalic="TimesUni-BoldItalic",
    )
    BODY_FONT, BODY_BOLD, BODY_ITAL, BODY_BI = "TimesUni", "TimesUni-Bold", "TimesUni-Italic", "TimesUni-BoldItalic"
else:
    BODY_FONT, BODY_BOLD, BODY_ITAL, BODY_BI = "Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"

if (_MPL_TTF / "DejaVuSans.ttf").exists():
    pdfmetrics.registerFont(TTFont("MathUni", str(_MPL_TTF / "DejaVuSerif.ttf")))
    pdfmetrics.registerFont(TTFont("MathUni-Italic", str(_MPL_TTF / "DejaVuSerif-Italic.ttf")))
    MATH_FONT = "MathUni-Italic"
else:
    MATH_FONT = BODY_ITAL

REPO_ROOT = Path(__file__).resolve().parents[3]
PUB_DIR = REPO_ROOT / "publication"
FIG_DIR = PUB_DIR / "figures"

PAGE_W, PAGE_H = A4
MARGIN_L = 1.9 * cm
MARGIN_R = 1.9 * cm
MARGIN_T = 2.0 * cm
MARGIN_B = 1.9 * cm
CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R

NAVY = colors.HexColor("#102A43")
ACCENT = colors.HexColor("#0B69A3")
SLATE = colors.HexColor("#486581")
LIGHT_BG = colors.HexColor("#F0F4F8")
CALLOUT_BG = colors.HexColor("#EBF8FF")
EQ_BG = colors.HexColor("#F8FAFC")
BORDER = colors.HexColor("#BCCCDC")


def make_styles(compact: bool = False):
    base_size = 9.3 if compact else 10.2
    lead = 12.6 if compact else 14.4
    styles = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "TitleCustom", fontName=BODY_BOLD, fontSize=20 if not compact else 15.5,
            leading=24 if not compact else 19, textColor=NAVY, alignment=TA_CENTER, spaceAfter=10,
        ),
        "subtitle": ParagraphStyle(
            "SubTitle", fontName=BODY_ITAL, fontSize=11.5 if not compact else 10.0,
            leading=15, textColor=SLATE, alignment=TA_CENTER, spaceAfter=12,
        ),
        "meta": ParagraphStyle(
            "Meta", fontName=BODY_FONT, fontSize=9.0 if compact else 9.8,
            leading=13, textColor=colors.HexColor("#334E68"), alignment=TA_CENTER, spaceAfter=4,
        ),
        "h1": ParagraphStyle(
            "H1", fontName=BODY_BOLD, fontSize=14.0 if not compact else 11.6,
            leading=17.5 if not compact else 14.5, textColor=NAVY,
            spaceBefore=14 if not compact else 10, spaceAfter=5 if not compact else 3.5,
            keepWithNext=True,
        ),
        "h2": ParagraphStyle(
            "H2", fontName=BODY_BOLD, fontSize=11.4 if not compact else 10.2,
            leading=14.2 if not compact else 12.8, textColor=ACCENT,
            spaceBefore=10 if not compact else 7, spaceAfter=3.5 if not compact else 2.5,
            keepWithNext=True,
        ),
        "h3": ParagraphStyle(
            "H3", fontName=BODY_BI, fontSize=10.2 if not compact else 9.4,
            leading=13, textColor=NAVY, spaceBefore=7, spaceAfter=2, keepWithNext=True,
        ),
        "body": ParagraphStyle(
            "Body", fontName=BODY_FONT, fontSize=base_size, leading=lead,
            alignment=TA_JUSTIFY, spaceAfter=5 if not compact else 3.8, textColor=colors.HexColor("#102A43"),
        ),
        "body_left": ParagraphStyle(
            "BodyLeft", fontName=BODY_FONT, fontSize=base_size, leading=lead,
            alignment=TA_LEFT, spaceAfter=5 if not compact else 3.8, textColor=colors.HexColor("#102A43"),
        ),
        "bullet": ParagraphStyle(
            "Bullet", fontName=BODY_FONT, fontSize=base_size, leading=lead,
            leftIndent=14, firstLineIndent=-8, spaceAfter=2.4, textColor=colors.HexColor("#102A43"),
        ),
        "callout": ParagraphStyle(
            "Callout", fontName=BODY_ITAL, fontSize=base_size - 0.5, leading=lead - 1.0,
            textColor=colors.HexColor("#102A43"), leftIndent=6, rightIndent=6,
        ),
        "eq": ParagraphStyle(
            "Eq", fontName="Courier", fontSize=8.3 if compact else 8.8, leading=11.5,
            textColor=NAVY, alignment=TA_CENTER,
        ),
        "eq_num": ParagraphStyle(
            "EqNum", fontName=BODY_FONT, fontSize=8.5, leading=11, textColor=SLATE, alignment=TA_LEFT,
        ),
        "code": ParagraphStyle(
            "Code", fontName="Courier", fontSize=7.2 if compact else 7.6, leading=9.5,
            textColor=colors.HexColor("#1F2933"), leftIndent=6, rightIndent=6,
        ),
        "caption": ParagraphStyle(
            "Caption", fontName=BODY_ITAL, fontSize=8.2 if compact else 8.6,
            leading=10.8, textColor=SLATE, alignment=TA_CENTER, spaceBefore=3, spaceAfter=8,
        ),
        "table_hdr": ParagraphStyle(
            "THdr", fontName=BODY_BOLD, fontSize=7.6 if compact else 8.1,
            leading=9.6, textColor=colors.white, alignment=TA_LEFT,
        ),
        "table_cell": ParagraphStyle(
            "TCell", fontName=BODY_FONT, fontSize=7.4 if compact else 7.9,
            leading=9.6, textColor=colors.HexColor("#102A43"), alignment=TA_LEFT,
        ),
    }


def _convert_latex_math(expr: str) -> str:
    """Convert inline LaTeX math expression to crisp ReportLab XML with Unicode symbols."""
    s = expr.strip()
    replacements = [
        (r"\varepsilon", "ε"), (r"\epsilon", "ε"), (r"\mu", "μ"), (r"\pi", "π"),
        (r"\Omega", "Ω"), (r"\Phi", "Φ"), (r"\lambda", "λ"), (r"\Delta", "Δ"),
        (r"\delta", "δ"), (r"\odot", "sun"), (r"\approx", "≈"), (r"\ll", "<<"),
        (r"\gg", ">>"), (r"\le", "≤"), (r"\leq", "≤"), (r"\ge", "≥"), (r"\geq", "≥"),
        (r"\times", "×"), (r"\cdot", "·"), (r"\in", "∈"), (r"\sum", "Σ"),
        (r"\tilde{H}", "H̃"), (r"\dot{x}", "ẋ"), (r"\dot{y}", "ẏ"), (r"\dot{z}", "ż"),
        (r"\sqrt", "√"), (r"\text{–}", "–"), (r"\text{ }", " "), (r"\ ", " "),
        (r"\|", "‖"), (r"\{", "{"), (r"\}", "}"), (r"\lesssim", "≲"),
    ]
    for old, new in replacements:
        s = s.replace(old, new)
    # Remove \mathbf, \mathrm, \text wrappers cleanly
    s = re.sub(r"\\mathbf\{([^}]*)\}", r"<b>\1</b>", s)
    s = re.sub(r"\\mathrm\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    # Simple frac{a}{b} -> (a)/(b)
    s = re.sub(r"\\frac\{([^}]*)\}\{([^}]*)\}", r"(\1)/(\2)", s)
    # Simple superscripts / subscripts
    s = re.sub(r"\^\{([^}]*)\}", r"<sup>\1</sup>", s)
    s = re.sub(r"\^([A-Za-z0-9*])", r"<sup>\1</sup>", s)
    s = re.sub(r"_\{([^}]*)\}", r"<sub>\1</sub>", s)
    s = re.sub(r"_([A-Za-z0-9*])", r"<sub>\1</sub>", s)
    s = s.replace("{", "").replace("}", "")
    return f'<font name="{MATH_FONT}">{s}</font>'


def inline_md(text: str) -> str:
    """Convert inline markdown (**bold**, *italic*, `code`, $math$) safely to ReportLab XML."""
    # Protect inline math spans first with placeholders
    math_tokens: list[str] = []
    def _save_math(m):
        idx = len(math_tokens)
        math_tokens.append(_convert_latex_math(m.group(1)))
        return f"@@MATH{idx}@@"
    tmp = re.sub(r"\$([^$\n]+)\$", _save_math, text)

    # Escape XML chars
    s = escape(tmp)
    # Code spans
    s = re.sub(r"`([^`]+)`", r'<font name="Courier" size="8.0" color="#0B4F6C">\1</font>', s)
    # Bold + italic
    s = re.sub(r"\*\*\*([^*]+)\*\*\*", r"<b><i>\1</i></b>", s)
    # Bold
    s = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", s)
    # Italic
    s = re.sub(r"\*([^*\n]+)\*", r"<i>\1</i>", s)
    # Restore math spans
    for idx, val in enumerate(math_tokens):
        s = s.replace(f"@@MATH{idx}@@", val)
    return s


def make_figure(img_path: Path, caption: str, styles, max_h_cm: float = 8.2):
    if not img_path.exists():
        return Paragraph(f"[Missing figure: {img_path.name}]", styles["caption"])
    with PILImage.open(img_path) as im:
        iw, ih = im.size
    aspect = ih / float(iw)
    draw_w = min(CONTENT_W, 16.4 * cm)
    draw_h = draw_w * aspect
    max_h = max_h_cm * cm
    if draw_h > max_h:
        draw_h = max_h
        draw_w = draw_h / aspect
    img = Image(str(img_path), width=draw_w, height=draw_h)
    img.hAlign = "CENTER"
    return KeepTogether([Spacer(1, 4), img, Paragraph(inline_md(caption), styles["caption"])])


def make_table(rows: list[list[str]], styles, col_weights: list[float] | None = None):
    if not rows:
        return None
    ncols = max(len(r) for r in rows)
    norm = [r + [""] * (ncols - len(r)) for r in rows]
    data = []
    for r_idx, r in enumerate(norm):
        st = styles["table_hdr"] if r_idx == 0 else styles["table_cell"]
        data.append([Paragraph(inline_md(c.strip()), st) for c in r])

    # Compute intelligent column widths proportional to max content length (clamped)
    if col_weights is None:
        max_lens = []
        for c_idx in range(ncols):
            ml = max(len(re.sub(r"[*`]", "", norm[r][c_idx])) for r in range(len(norm)))
            max_lens.append(max(8, min(ml, 48)))
        total = float(sum(max_lens))
        col_widths = [CONTENT_W * (ml / total) for ml in max_lens]
    else:
        col_widths = [CONTENT_W * w for w in col_weights]

    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
        ("GRID", (0, 0), (-1, -1), 0.35, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4.5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4.5),
        ("TOPPADDING", (0, 0), (-1, -1), 3.2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.2),
    ]))
    return KeepTogether([Spacer(1, 3), tbl, Spacer(1, 6)])


def make_equation(eq_text: str, eq_num: str, styles):
    t = Table(
        [[Paragraph(escape(eq_text), styles["eq"]), Paragraph(escape(eq_num), styles["eq_num"])]],
        colWidths=[CONTENT_W - 1.5 * cm, 1.5 * cm],
    )
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), EQ_BG),
        ("BOX", (0, 0), (-1, -1), 0.4, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    return KeepTogether([Spacer(1, 3), t, Spacer(1, 5)])


def make_callout(text: str, styles):
    t = Table([[Paragraph(inline_md(text), styles["callout"])]], colWidths=[CONTENT_W])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), CALLOUT_BG),
        ("LINEBEFORE", (0, 0), (0, -1), 2.5, ACCENT),
        ("BOX", (0, 0), (-1, -1), 0.35, BORDER),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ]))
    return KeepTogether([Spacer(1, 3), t, Spacer(1, 5)])


def parse_markdown_to_flowables(md_text: str, styles, compact: bool = False, title_page_cb=None):
    lines = md_text.splitlines()
    flowables = []
    if title_page_cb:
        flowables.extend(title_page_cb(styles))

    i = 0
    in_code = False
    code_buf: list[str] = []
    while i < len(lines):
        raw = lines[i]
        line = raw.rstrip()

        if line.startswith("```"):
            if in_code:
                code_text = "<br/>".join(escape(c) for c in code_buf)
                t = Table([[Paragraph(code_text, styles["code"])]], colWidths=[CONTENT_W])
                t.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), EQ_BG),
                    ("BOX", (0, 0), (-1, -1), 0.35, BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]))
                flowables.append(KeepTogether([Spacer(1, 2), t, Spacer(1, 4)]))
                code_buf = []
                in_code = False
            else:
                in_code = True
            i += 1
            continue

        if in_code:
            code_buf.append(line)
            i += 1
            continue

        if line.strip() == "":
            i += 1
            continue

        if line.strip() == "\\pagebreak":
            flowables.append(PageBreak())
            i += 1
            continue

        if line.strip() == "---":
            flowables.append(Spacer(1, 3))
            flowables.append(HRFlowable(width="100%", thickness=0.5, color=BORDER, spaceAfter=4))
            i += 1
            continue

        # Equation block: $$ eq || (1) $$
        if line.strip().startswith("$$") and line.strip().endswith("$$") and len(line.strip()) > 4:
            inner = line.strip()[2:-2].strip()
            if "||" in inner:
                eq_txt, eq_no = [p.strip() for p in inner.split("||", 1)]
            else:
                eq_txt, eq_no = inner, ""
            flowables.append(make_equation(eq_txt, eq_no, styles))
            i += 1
            continue

        # Figure directive: ![caption](figures/figXX.png)
        m_img = re.match(r"!\[([^\]]*)\]\(([^)]+)\)", line.strip())
        if m_img:
            cap, rel = m_img.group(1), m_img.group(2)
            img_path = (PUB_DIR / rel).resolve()
            flowables.append(make_figure(img_path, cap, styles, max_h_cm=6.8 if compact else 8.4))
            i += 1
            continue

        # Table block
        if line.strip().startswith("|") and i + 1 < len(lines) and lines[i + 1].strip().startswith("|"):
            tlines = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                tlines.append(lines[i].strip())
                i += 1
            rows = []
            for tl in tlines:
                cells = [c.strip() for c in tl.strip("|").split("|")]
                if all(re.match(r"^:?-{2,}:?$", c) for c in cells if c):
                    continue
                rows.append(cells)
            tbl = make_table(rows, styles)
            if tbl:
                flowables.append(tbl)
            continue

        # Callout blockquote
        if line.startswith(">"):
            q_lines = []
            while i < len(lines) and lines[i].startswith(">"):
                q_lines.append(lines[i][1:].strip())
                i += 1
            flowables.append(make_callout(" ".join(q_lines), styles))
            continue

        # Headings
        if line.startswith("# "):
            flowables.append(Paragraph(inline_md(line[2:].strip()), styles["h1"]))
            flowables.append(HRFlowable(width="100%", thickness=0.8, color=NAVY, spaceAfter=4))
            i += 1
            continue
        if line.startswith("## "):
            flowables.append(Paragraph(inline_md(line[3:].strip()), styles["h2"]))
            i += 1
            continue
        if line.startswith("### "):
            flowables.append(Paragraph(inline_md(line[4:].strip()), styles["h3"]))
            i += 1
            continue

        # Bullet / numbered list
        if re.match(r"^[-*]\s+", line.strip()):
            flowables.append(Paragraph("&#8226; " + inline_md(line.strip()[2:]), styles["bullet"]))
            i += 1
            continue
        m_num = re.match(r"^(\d+\.)\s+(.*)$", line.strip())
        if m_num:
            flowables.append(Paragraph(f"<b>{m_num.group(1)}</b> " + inline_md(m_num.group(2)), styles["bullet"]))
            i += 1
            continue

        # Paragraph (merge contiguous plain lines)
        p_lines = [line.strip()]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if (not nxt or nxt.startswith("#") or nxt.startswith("|") or nxt.startswith(">")
                or nxt.startswith("```") or nxt.startswith("![") or nxt.startswith("$$")
                or nxt == "---" or nxt == "\\pagebreak" or re.match(r"^([-*]|\d+\.)\s+", nxt)):
                break
            p_lines.append(nxt)
            i += 1
        merged_p = " ".join(p_lines)
        p_style = styles["body_left"] if "https://" in merged_p else styles["body"]
        flowables.append(Paragraph(inline_md(merged_p), p_style))

    return flowables


def make_header_footer(short_title: str, skip_first_page: bool = True):
    def on_page(canvas, doc):
        canvas.saveState()
        page_num = canvas.getPageNumber()
        if not (skip_first_page and page_num == 1):
            canvas.setFont("Times-Italic", 8)
            canvas.setFillColor(SLATE)
            canvas.drawString(MARGIN_L, PAGE_H - 1.15 * cm, short_title)
            canvas.drawRightString(PAGE_W - MARGIN_R, PAGE_H - 1.15 * cm, "Commit 1a7caff | Draft for Author Review")
            canvas.setStrokeColor(BORDER)
            canvas.setLineWidth(0.4)
            canvas.line(MARGIN_L, PAGE_H - 1.3 * cm, PAGE_W - MARGIN_R, PAGE_H - 1.3 * cm)
            canvas.line(MARGIN_L, 1.35 * cm, PAGE_W - MARGIN_R, 1.35 * cm)
            canvas.drawCentredString(PAGE_W / 2.0, 0.9 * cm, f"Page {page_num}")
        canvas.restoreState()
    return on_page


def build_pdf(md_name: str, pdf_name: str, short_title: str, doc_title: str,
              compact: bool = False, title_page_cb=None, skip_first_hf: bool = True):
    md_path = PUB_DIR / md_name
    pdf_path = PUB_DIR / pdf_name
    text = md_path.read_text(encoding="utf-8")
    styles = make_styles(compact=compact)
    flowables = parse_markdown_to_flowables(text, styles, compact=compact, title_page_cb=title_page_cb)

    doc = SimpleDocTemplate(
        str(pdf_path),
        pagesize=A4,
        leftMargin=MARGIN_L,
        rightMargin=MARGIN_R,
        topMargin=MARGIN_T if not compact else 1.7 * cm,
        bottomMargin=MARGIN_B if not compact else 1.65 * cm,
        title=doc_title,
        author="Ram Vishwakarma",
        subject="Three-Body Dynamics Computational Physics Technical Report",
    )
    hf = make_header_footer(short_title, skip_first_page=skip_first_hf)
    doc.build(flowables, onFirstPage=hf, onLaterPages=hf)
    print(f"Built {pdf_path} ({pdf_path.stat().st_size / 1024:.1f} kB)")


def monograph_title_page(styles):
    return [
        Spacer(1, 3.4 * cm),
        Paragraph("TECHNICAL RESEARCH MONOGRAPH", styles["meta"]),
        Spacer(1, 0.6 * cm),
        HRFlowable(width="60%", thickness=1.5, color=ACCENT, hAlign="CENTER", spaceAfter=18),
        Paragraph(
            "A Reproducible Web-Based Three-Body Dynamics Laboratory:<br/>"
            "Newtonian Simulation, Numerical Validation, Chaos Analysis,<br/>"
            "and Governed AI-Assisted Scientific Interaction",
            styles["title"],
        ),
        Spacer(1, 0.5 * cm),
        Paragraph(
            "Evidence-Grounded Technical Monograph — Snapshot Commit 1a7caff (main)",
            styles["subtitle"],
        ),
        HRFlowable(width="60%", thickness=1.0, color=BORDER, hAlign="CENTER", spaceAfter=26),
        Paragraph("<b>Ram Vishwakarma</b>", styles["meta"]),
        Paragraph("Project Creator &amp; Lead Developer", styles["meta"]),
        Paragraph("B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal", styles["meta"]),
        Paragraph("Email / ORCID: <i>[To be confirmed — see AUTHOR_METADATA_TO_CONFIRM.md]</i>", styles["meta"]),
        Spacer(1, 1.0 * cm),
        Paragraph("<b>Academic Supervision</b>", styles["meta"]),
        Paragraph("Dr. Benoy Kumar Sinha, Professor, Department of Physics &amp; Electronics", styles["meta"]),
        Paragraph("Institute for Excellence in Higher Education (IEHE), Bhopal, Madhya Pradesh, India", styles["meta"]),
        Paragraph("<i>(Supervisor acknowledgement vs. co-authorship pending explicit confirmation)</i>", styles["meta"]),
        Spacer(1, 1.8 * cm),
        Paragraph("Repository: https://github.com/StrangerLooter/three-body-dynamics", styles["meta"]),
        Paragraph("Live Deployment: https://three-body-dynamics.vercel.app/", styles["meta"]),
        Paragraph("Snapshot Date: December 20, 2026 &nbsp;|&nbsp; Status: Draft for Human Author Review", styles["meta"]),
        Spacer(1, 1.5 * cm),
        make_callout(
            "<b>Integrity Notice:</b> This monograph reports only implemented code, verified mathematical formulations, "
            "and executed benchmark outputs from the Three-Body Dynamics repository at commit 1a7caff. It does not claim "
            "peer review, novel solutions to the classical three-body problem, General Relativity, gravitational waves, "
            "full Solar System ephemeris fidelity, quantum hardware execution, or quantum advantage.",
            styles,
        ),
        PageBreak(),
    ]


def main():
    build_pdf(
        "Three_Body_Dynamics_Research_Monograph.md",
        "Three_Body_Dynamics_Research_Monograph.pdf",
        "Three-Body Dynamics — Technical Research Monograph",
        "A Reproducible Web-Based Three-Body Dynamics Laboratory (Monograph)",
        compact=False,
        title_page_cb=monograph_title_page,
        skip_first_hf=True,
    )
    build_pdf(
        "Three_Body_Dynamics_10Page_Summary_Paper.md",
        "Three_Body_Dynamics_10Page_Summary_Paper.pdf",
        "Three-Body Dynamics — 10-Page Summary Paper",
        "A Reproducible Web-Based Three-Body Dynamics Laboratory (10-Page Summary Paper)",
        compact=True,
        title_page_cb=None,
        skip_first_hf=False,
    )


if __name__ == "__main__":
    main()
