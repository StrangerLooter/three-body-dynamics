"""v2 Publication PDF Builder with TRUE Computer Modern LaTeX Display Equations.
Uses matplotlib.mathtext (fontset='cm', 350 DPI) to render complex LaTeX display equations
into crisp textbook typography embedded inside ReportLab A4 PDFs, plus embedded TrueType
body fonts (Times + DejaVuSerif) for full inline Greek/math Unicode support.
"""
from __future__ import annotations

import hashlib
import re
from pathlib import Path
from xml.sax.saxutils import escape

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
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

# Configure Computer Modern math fontset for true LaTeX appearance
plt.rcParams["mathtext.fontset"] = "cm"
plt.rcParams["font.family"] = "serif"

REPO_ROOT = Path(__file__).resolve().parents[3]
PUB_DIR = REPO_ROOT / "publication"
EQ_CACHE = PUB_DIR / "figures" / "_eq_cache"
EQ_CACHE.mkdir(parents=True, exist_ok=True)

# Register embedded Unicode TrueType fonts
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

if (_MPL_TTF / "DejaVuSerif-Italic.ttf").exists():
    pdfmetrics.registerFont(TTFont("MathUni", str(_MPL_TTF / "DejaVuSerif.ttf")))
    pdfmetrics.registerFont(TTFont("MathUni-Italic", str(_MPL_TTF / "DejaVuSerif-Italic.ttf")))
    MATH_FONT = "MathUni-Italic"
else:
    MATH_FONT = BODY_ITAL

PAGE_W, PAGE_H = A4
MARGIN_L = 1.85 * cm
MARGIN_R = 1.85 * cm
MARGIN_T = 1.95 * cm
MARGIN_B = 1.85 * cm
CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R

NAVY = colors.HexColor("#102A43")
ACCENT = colors.HexColor("#0B69A3")
SLATE = colors.HexColor("#486581")
LIGHT_BG = colors.HexColor("#F0F4F8")
CALLOUT_BG = colors.HexColor("#EBF8FF")
EQ_BG_HEX = "#F8FAFC"
EQ_BG = colors.HexColor(EQ_BG_HEX)
BORDER = colors.HexColor("#BCCCDC")


def render_latex_eq(latex_expr: str, font_pt: float = 11.2, dpi: int = 350) -> tuple[Path, float, float]:
    """Render a LaTeX math expression into a tightly cropped high-DPI PNG (Computer Modern)."""
    clean = latex_expr.strip()
    # Normalize shorthand TeX aliases for matplotlib.mathtext compatibility
    clean = re.sub(r"\\le(?![a-zA-Z])", r"\\leq", clean)
    clean = re.sub(r"\\ge(?![a-zA-Z])", r"\\geq", clean)
    clean = re.sub(r"\\ne(?![a-zA-Z])", r"\\neq", clean)
    clean = clean.replace(r"\,", " ")
    key = hashlib.sha256(f"{clean}|{font_pt}|{dpi}".encode("utf-8")).hexdigest()[:16]
    out_path = EQ_CACHE / f"eq_{key}.png"
    if not out_path.exists():
        fig = plt.figure(figsize=(0.1, 0.1), dpi=dpi)
        fig.patch.set_facecolor(EQ_BG_HEX)
        txt = fig.text(0, 0, f"${clean}$", fontsize=font_pt, color="#102A43")
        fig.canvas.draw()
        renderer = fig.canvas.get_renderer()
        bbox = txt.get_window_extent(renderer=renderer)
        w_in = max(bbox.width / dpi + 0.16, 0.4)
        h_in = max(bbox.height / dpi + 0.12, 0.25)
        plt.close(fig)

        fig2 = plt.figure(figsize=(w_in, h_in), dpi=dpi)
        fig2.patch.set_facecolor(EQ_BG_HEX)
        fig2.text(0.5, 0.5, f"${clean}$", fontsize=font_pt, color="#102A43", ha="center", va="center")
        fig2.savefig(out_path, dpi=dpi, facecolor=EQ_BG_HEX, bbox_inches="tight", pad_inches=0.05)
        plt.close(fig2)

    with PILImage.open(out_path) as im:
        px_w, px_h = im.size
    # Convert pixels to points (72 pt/in) with slight crisp downscale for retina-sharp print
    pt_w = (px_w / dpi) * 72.0 * 0.90
    pt_h = (px_h / dpi) * 72.0 * 0.90
    max_w = CONTENT_W - 1.65 * cm
    if pt_w > max_w:
        scale = max_w / pt_w
        pt_w *= scale
        pt_h *= scale
    return out_path, pt_w, pt_h


def make_styles(compact: bool = False):
    base_size = 9.0 if compact else 10.0
    lead = 12.1 if compact else 14.0
    return {
        "title": ParagraphStyle(
            "TitleCustom", fontName=BODY_BOLD, fontSize=19 if not compact else 14.5,
            leading=23 if not compact else 17.5, textColor=NAVY, alignment=TA_CENTER, spaceAfter=8,
        ),
        "subtitle": ParagraphStyle(
            "SubTitle", fontName=BODY_ITAL, fontSize=11.0 if not compact else 9.5,
            leading=14.5, textColor=SLATE, alignment=TA_CENTER, spaceAfter=10,
        ),
        "meta": ParagraphStyle(
            "Meta", fontName=BODY_FONT, fontSize=8.7 if compact else 9.6,
            leading=12.4, textColor=colors.HexColor("#334E68"), alignment=TA_CENTER, spaceAfter=3.5,
        ),
        "h1": ParagraphStyle(
            "H1", fontName=BODY_BOLD, fontSize=13.5 if not compact else 11.2,
            leading=17.0 if not compact else 13.8, textColor=NAVY,
            spaceBefore=12 if not compact else 8.5, spaceAfter=4 if not compact else 2.8,
            keepWithNext=True,
        ),
        "h2": ParagraphStyle(
            "H2", fontName=BODY_BOLD, fontSize=11.0 if not compact else 9.8,
            leading=13.8 if not compact else 12.2, textColor=ACCENT,
            spaceBefore=9 if not compact else 6, spaceAfter=3 if not compact else 2,
            keepWithNext=True,
        ),
        "h3": ParagraphStyle(
            "H3", fontName=BODY_BI, fontSize=10.0 if not compact else 9.1,
            leading=12.8, textColor=NAVY, spaceBefore=6, spaceAfter=1.8, keepWithNext=True,
        ),
        "body": ParagraphStyle(
            "Body", fontName=BODY_FONT, fontSize=base_size, leading=lead,
            alignment=TA_JUSTIFY, spaceAfter=4.5 if not compact else 3.2, textColor=colors.HexColor("#102A43"),
        ),
        "body_left": ParagraphStyle(
            "BodyLeft", fontName=BODY_FONT, fontSize=base_size, leading=lead,
            alignment=TA_LEFT, spaceAfter=4.5 if not compact else 3.2, textColor=colors.HexColor("#102A43"),
        ),
        "bullet": ParagraphStyle(
            "Bullet", fontName=BODY_FONT, fontSize=base_size, leading=lead,
            leftIndent=13, firstLineIndent=-8, spaceAfter=2.0, textColor=colors.HexColor("#102A43"),
        ),
        "callout": ParagraphStyle(
            "Callout", fontName=BODY_ITAL, fontSize=base_size - 0.5, leading=lead - 0.9,
            textColor=colors.HexColor("#102A43"), leftIndent=5, rightIndent=5,
        ),
        "eq_num": ParagraphStyle(
            "EqNum", fontName=BODY_FONT, fontSize=8.6, leading=11, textColor=SLATE, alignment=TA_LEFT,
        ),
        "code": ParagraphStyle(
            "Code", fontName="Courier", fontSize=7.0 if compact else 7.4, leading=9.2,
            textColor=colors.HexColor("#1F2933"), leftIndent=5, rightIndent=5,
        ),
        "caption": ParagraphStyle(
            "Caption", fontName=BODY_ITAL, fontSize=7.9 if compact else 8.4,
            leading=10.3, textColor=SLATE, alignment=TA_CENTER, spaceBefore=2.5, spaceAfter=6.5,
        ),
        "table_hdr": ParagraphStyle(
            "THdr", fontName=BODY_BOLD, fontSize=7.3 if compact else 7.9,
            leading=9.2, textColor=colors.white, alignment=TA_LEFT,
        ),
        "table_cell": ParagraphStyle(
            "TCell", fontName=BODY_FONT, fontSize=7.1 if compact else 7.7,
            leading=9.1, textColor=colors.HexColor("#102A43"), alignment=TA_LEFT,
        ),
    }


def _convert_inline_latex(expr: str) -> str:
    s = expr.strip()
    replacements = [
        (r"\varepsilon", "ε"), (r"\epsilon", "ε"), (r"\mu", "μ"), (r"\pi", "π"),
        (r"\Omega", "Ω"), (r"\Phi", "Φ"), (r"\lambda", "λ"), (r"\gamma", "γ"),
        (r"\Delta", "Δ"), (r"\delta", "δ"), (r"\odot", "sun"), (r"\approx", "≈"),
        (r"\ll", "<<"), (r"\gg", ">>"), (r"\le", "≤"), (r"\leq", "≤"),
        (r"\ge", "≥"), (r"\geq", "≥"), (r"\ne", "≠"), (r"\times", "×"),
        (r"\cdot", "·"), (r"\in", "∈"), (r"\sum", "Σ"), (r"\top", "T"),
        (r"\tilde{H}", "H̃"), (r"\dot{x}", "ẋ"), (r"\dot{y}", "ẏ"), (r"\dot{z}", "ż"),
        (r"\sqrt", "√"), (r"\text{–}", "–"), (r"\text{ }", " "), (r"\ ", " "),
        (r"\|", "‖"), (r"\{", "{"), (r"\}", "}"), (r"\lesssim", "≲"), (r"\to", "→"),
    ]
    for old, new in replacements:
        s = s.replace(old, new)
    s = re.sub(r"\\mathbf\{([^}]*)\}", r"<b>\1</b>", s)
    s = re.sub(r"\\mathrm\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\frac\{([^}]*)\}\{([^}]*)\}", r"(\1)/(\2)", s)
    s = re.sub(r"\^\{([^}]*)\}", r"<sup>\1</sup>", s)
    s = re.sub(r"\^([A-Za-z0-9*])", r"<sup>\1</sup>", s)
    s = re.sub(r"_\{([^}]*)\}", r"<sub>\1</sub>", s)
    s = re.sub(r"_([A-Za-z0-9*])", r"<sub>\1</sub>", s)
    s = s.replace("{", "").replace("}", "")
    return f'<font name="{MATH_FONT}">{s}</font>'


def inline_md(text: str) -> str:
    math_tokens: list[str] = []
    def _save_math(m):
        idx = len(math_tokens)
        math_tokens.append(_convert_inline_latex(m.group(1)))
        return f"@@MATH{idx}@@"
    tmp = re.sub(r"\$([^$\n]+)\$", _save_math, text)
    s = escape(tmp)
    s = re.sub(r"`([^`]+)`", r'<font name="Courier" size="7.8" color="#0B4F6C">\1</font>', s)
    s = re.sub(r"\*\*\*([^*]+)\*\*\*", r"<b><i>\1</i></b>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"\*([^*\n]+)\*", r"<i>\1</i>", s)
    for idx, val in enumerate(math_tokens):
        s = s.replace(f"@@MATH{idx}@@", val)
    return s


def make_equation(latex_expr: str, eq_num: str, styles, compact: bool = False):
    try:
        eq_path, pt_w, pt_h = render_latex_eq(latex_expr, font_pt=10.8 if compact else 11.8, dpi=350)
        eq_cell = Image(str(eq_path), width=pt_w, height=pt_h)
        eq_cell.hAlign = "CENTER"
    except Exception as exc:
        print(f"WARN mathtext fallback for '{latex_expr}': {exc}")
        eq_cell = Paragraph(escape(latex_expr), styles["code"])
    t = Table([[eq_cell, Paragraph(escape(eq_num), styles["eq_num"])]],
              colWidths=[CONTENT_W - 1.45 * cm, 1.45 * cm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), EQ_BG),
        ("BOX", (0, 0), (-1, -1), 0.45, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (0, 0), "CENTER"),
        ("TOPPADDING", (0, 0), (-1, -1), 4.0 if compact else 5.0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.0 if compact else 5.0),
    ]))
    return KeepTogether([Spacer(1, 2.5), t, Spacer(1, 4.0)])


def make_figure(img_path: Path, caption: str, styles, max_h_cm: float = 7.6):
    if not img_path.exists():
        return Paragraph(f"[Missing figure: {img_path.name}]", styles["caption"])
    with PILImage.open(img_path) as im:
        iw, ih = im.size
    aspect = ih / float(iw)
    draw_w = min(CONTENT_W, 16.0 * cm)
    draw_h = draw_w * aspect
    max_h = max_h_cm * cm
    if draw_h > max_h:
        draw_h = max_h
        draw_w = draw_h / aspect
    img = Image(str(img_path), width=draw_w, height=draw_h)
    img.hAlign = "CENTER"
    return KeepTogether([Spacer(1, 3), img, Paragraph(inline_md(caption), styles["caption"])])


def make_table(rows: list[list[str]], styles):
    if not rows:
        return None
    ncols = max(len(r) for r in rows)
    norm = [r + [""] * (ncols - len(r)) for r in rows]
    data = []
    for r_idx, r in enumerate(norm):
        st = styles["table_hdr"] if r_idx == 0 else styles["table_cell"]
        data.append([Paragraph(inline_md(c.strip()), st) for c in r])
    max_lens = [max(8, min(max(len(re.sub(r"[*`$]", "", norm[r][c])) for r in range(len(norm))), 46)) for c in range(ncols)]
    total = float(sum(max_lens))
    col_widths = [CONTENT_W * (ml / total) for ml in max_lens]
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
        ("GRID", (0, 0), (-1, -1), 0.35, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4.0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4.0),
        ("TOPPADDING", (0, 0), (-1, -1), 2.8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.8),
    ]))
    return KeepTogether([Spacer(1, 2.5), tbl, Spacer(1, 5)])


def make_callout(text: str, styles):
    t = Table([[Paragraph(inline_md(text), styles["callout"])]], colWidths=[CONTENT_W])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), CALLOUT_BG),
        ("LINEBEFORE", (0, 0), (0, -1), 2.5, ACCENT),
        ("BOX", (0, 0), (-1, -1), 0.35, BORDER),
        ("TOPPADDING", (0, 0), (-1, -1), 4.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 7.5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7.5),
    ]))
    return KeepTogether([Spacer(1, 2.5), t, Spacer(1, 4.5)])


def parse_md(md_text: str, styles, compact: bool = False, title_page_cb=None):
    lines = md_text.splitlines()
    flowables = []
    if title_page_cb:
        flowables.extend(title_page_cb(styles))
    i = 0
    in_code = False
    code_buf: list[str] = []
    while i < len(lines):
        line = lines[i].rstrip()
        if line.startswith("```"):
            if in_code:
                code_text = "<br/>".join(escape(c) for c in code_buf)
                t = Table([[Paragraph(code_text, styles["code"])]], colWidths=[CONTENT_W])
                t.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), EQ_BG),
                    ("BOX", (0, 0), (-1, -1), 0.35, BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 3.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
                ]))
                flowables.append(KeepTogether([Spacer(1, 2), t, Spacer(1, 3.5)]))
                code_buf, in_code = [], False
            else:
                in_code = True
            i += 1
            continue
        if in_code:
            code_buf.append(line)
            i += 1
            continue
        if not line.strip():
            i += 1
            continue
        if line.strip() == "\\pagebreak":
            flowables.append(PageBreak())
            i += 1
            continue
        if line.strip() == "---":
            flowables.append(Spacer(1, 2))
            flowables.append(HRFlowable(width="100%", thickness=0.45, color=BORDER, spaceAfter=3.5))
            i += 1
            continue
        if line.strip().startswith("$$") and line.strip().endswith("$$") and len(line.strip()) > 4:
            inner = line.strip()[2:-2].strip()
            eq_txt, eq_no = ([p.strip() for p in inner.split("||", 1)] if "||" in inner else (inner, ""))
            flowables.append(make_equation(eq_txt, eq_no, styles, compact=compact))
            i += 1
            continue
        m_img = re.match(r"!\[([^\]]*)\]\(([^)]+)\)", line.strip())
        if m_img:
            cap, rel = m_img.group(1), m_img.group(2)
            flowables.append(make_figure((PUB_DIR / rel).resolve(), cap, styles, max_h_cm=6.2 if compact else 7.8))
            i += 1
            continue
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
        if line.startswith(">"):
            q_lines = []
            while i < len(lines) and lines[i].startswith(">"):
                q_lines.append(lines[i][1:].strip())
                i += 1
            flowables.append(make_callout(" ".join(q_lines), styles))
            continue
        if line.startswith("# "):
            flowables.append(Paragraph(inline_md(line[2:].strip()), styles["h1"]))
            flowables.append(HRFlowable(width="100%", thickness=0.75, color=NAVY, spaceAfter=3.5))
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
        if re.match(r"^[-*]\s+", line.strip()):
            flowables.append(Paragraph("&#8226; " + inline_md(line.strip()[2:]), styles["bullet"]))
            i += 1
            continue
        m_num = re.match(r"^(\d+\.)\s+(.*)$", line.strip())
        if m_num:
            flowables.append(Paragraph(f"<b>{m_num.group(1)}</b> " + inline_md(m_num.group(2)), styles["bullet"]))
            i += 1
            continue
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
        merged = " ".join(p_lines)
        st = styles["body_left"] if "https://" in merged else styles["body"]
        flowables.append(Paragraph(inline_md(merged), st))
    return flowables


def make_hf(short_title: str, skip_first: bool = True):
    def on_page(canvas, doc):
        canvas.saveState()
        pg = canvas.getPageNumber()
        if not (skip_first and pg == 1):
            canvas.setFont(BODY_ITAL, 7.8)
            canvas.setFillColor(SLATE)
            canvas.drawString(MARGIN_L, PAGE_H - 1.1 * cm, short_title)
            canvas.drawRightString(PAGE_W - MARGIN_R, PAGE_H - 1.1 * cm, "v2 | Commit 1a7caff | Draft for Author Review")
            canvas.setStrokeColor(BORDER)
            canvas.setLineWidth(0.4)
            canvas.line(MARGIN_L, PAGE_H - 1.25 * cm, PAGE_W - MARGIN_R, PAGE_H - 1.25 * cm)
            canvas.line(MARGIN_L, 1.28 * cm, PAGE_W - MARGIN_R, 1.28 * cm)
            canvas.drawCentredString(PAGE_W / 2.0, 0.85 * cm, f"Page {pg}")
        canvas.restoreState()
    return on_page


def monograph_title_page(styles):
    return [
        Spacer(1, 3.2 * cm),
        Paragraph("TECHNICAL RESEARCH MONOGRAPH — SECOND EDITION (v2)", styles["meta"]),
        Spacer(1, 0.55 * cm),
        HRFlowable(width="62%", thickness=1.5, color=ACCENT, hAlign="CENTER", spaceAfter=18),
        Paragraph(
            "A Reproducible Web-Based Three-Body Dynamics Laboratory:<br/>"
            "Newtonian Simulation, Numerical Validation, Chaos Analysis,<br/>"
            "and Governed AI-Assisted Scientific Interaction",
            styles["title"],
        ),
        Spacer(1, 0.45 * cm),
        Paragraph(
            "Computer Modern LaTeX Equations &bull; Expanded Derivations &bull; 10 Reproducible Figures<br/>"
            "Snapshot Commit 1a7caff (main)",
            styles["subtitle"],
        ),
        HRFlowable(width="62%", thickness=1.0, color=BORDER, hAlign="CENTER", spaceAfter=24),
        Paragraph("<b>Ram Vishwakarma</b>", styles["meta"]),
        Paragraph("Project Creator &amp; Lead Developer", styles["meta"]),
        Paragraph("B.Sc. Physics Student, Institute for Excellence in Higher Education (IEHE), Bhopal", styles["meta"]),
        Paragraph("Email / ORCID: <i>[To be confirmed — see AUTHOR_METADATA_TO_CONFIRM.md]</i>", styles["meta"]),
        Spacer(1, 0.9 * cm),
        Paragraph("<b>Academic Supervision</b>", styles["meta"]),
        Paragraph("Dr. Benoy Kumar Sinha, Professor, Department of Physics &amp; Electronics", styles["meta"]),
        Paragraph("Institute for Excellence in Higher Education (IEHE), Bhopal, Madhya Pradesh, India", styles["meta"]),
        Paragraph("<i>(Supervisor acknowledgement vs. co-authorship pending explicit confirmation)</i>", styles["meta"]),
        Spacer(1, 1.6 * cm),
        Paragraph("Repository: https://github.com/StrangerLooter/three-body-dynamics", styles["meta"]),
        Paragraph("Live Deployment: https://three-body-dynamics.vercel.app/", styles["meta"]),
        Paragraph("Snapshot Date: December 20, 2026 &nbsp;|&nbsp; Status: Draft for Human Author Review", styles["meta"]),
        Spacer(1, 1.3 * cm),
        make_callout(
            "<b>Integrity Notice:</b> This monograph reports only implemented code, verified mathematical formulations, "
            "and executed benchmark outputs from commit 1a7caff. It does not claim peer review, novel solutions to the "
            "three-body problem, General Relativity, gravitational waves, full Solar System ephemeris fidelity, "
            "quantum hardware execution, or quantum advantage.",
            styles,
        ),
        PageBreak(),
    ]


def build(md_name: str, pdf_name: str, short_title: str, doc_title: str,
          compact: bool = False, title_cb=None, skip_first: bool = True):
    text = (PUB_DIR / md_name).read_text(encoding="utf-8")
    styles = make_styles(compact=compact)
    flows = parse_md(text, styles, compact=compact, title_page_cb=title_cb)
    pdf_path = PUB_DIR / pdf_name
    doc = SimpleDocTemplate(
        str(pdf_path), pagesize=A4,
        leftMargin=MARGIN_L, rightMargin=MARGIN_R,
        topMargin=1.85 * cm if not compact else 1.58 * cm,
        bottomMargin=1.78 * cm if not compact else 1.52 * cm,
        title=doc_title, author="Ram Vishwakarma",
        subject="Three-Body Dynamics Computational Physics Technical Report (v2)",
    )
    hf = make_hf(short_title, skip_first=skip_first)
    doc.build(flows, onFirstPage=hf, onLaterPages=hf)
    print(f"Built {pdf_path} ({pdf_path.stat().st_size / 1024:.1f} kB)")


def main():
    build(
        "Three_Body_Dynamics_Research_Monograph.md",
        "Three_Body_Dynamics_Research_Monograph.pdf",
        "Three-Body Dynamics — Technical Research Monograph (v2)",
        "A Reproducible Web-Based Three-Body Dynamics Laboratory (Monograph v2)",
        compact=False, title_cb=monograph_title_page, skip_first=True,
    )
    build(
        "Three_Body_Dynamics_10Page_Summary_Paper.md",
        "Three_Body_Dynamics_10Page_Summary_Paper.pdf",
        "Three-Body Dynamics — Summary Paper (v2)",
        "A Reproducible Web-Based Three-Body Dynamics Laboratory (Summary Paper v2)",
        compact=True, title_cb=None, skip_first=False,
    )


if __name__ == "__main__":
    main()
