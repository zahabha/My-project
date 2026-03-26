from pptx import Presentation
from pptx.util import Inches, Pt, Emu, Cm
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.oxml.ns import qn
from pptx.oxml import parse_xml
from pptx.util import Inches, Pt
import copy
from lxml import etree

# ── Colour palette (sampled from the reference slide) ──────────────────────
DARK_TEAL      = RGBColor(0x1E, 0x72, 0x6A)   # bold title word / box bg
MID_TEAL       = RGBColor(0x3A, 0x9E, 0x94)   # regular title text
LINE_LEFT      = RGBColor(0x2B, 0x8C, 0x82)   # gradient line left end
LINE_RIGHT     = RGBColor(0xAA, 0xD8, 0xCC)   # gradient line right end
BOX_BG         = RGBColor(0x1E, 0x72, 0x6A)   # definition box background
BOX_BORDER     = RGBColor(0x8E, 0xCC, 0xC4)   # content box border (light)
ARROW_COLOR    = RGBColor(0x1A, 0x2B, 0x3A)   # X-arrow dark navy
WHITE          = RGBColor(0xFF, 0xFF, 0xFF)
DARK_TEXT      = RGBColor(0x1A, 0x1A, 0x1A)
EC_BLUE        = RGBColor(0x00, 0x34, 0x99)   # EU flag blue

SLIDE_W = Inches(13.33)
SLIDE_H = Inches(7.5)

prs = Presentation()
prs.slide_width  = SLIDE_W
prs.slide_height = SLIDE_H

blank_layout = prs.slide_layouts[6]  # truly blank


# ── Helpers ─────────────────────────────────────────────────────────────────

def add_textbox(slide, x, y, w, h, text, bold=False, size=14, color=DARK_TEXT,
                align=PP_ALIGN.LEFT, wrap=True):
    txb = slide.shapes.add_textbox(x, y, w, h)
    txb.word_wrap = wrap
    tf = txb.text_frame
    tf.word_wrap = wrap
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.bold = bold
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.name = "Calibri"
    return txb


def add_filled_box(slide, x, y, w, h, fill_color, border_color=None, border_width=Pt(1.5)):
    box = slide.shapes.add_shape(1, x, y, w, h)  # MSO_SHAPE_TYPE.RECTANGLE = 1
    box.fill.solid()
    box.fill.fore_color.rgb = fill_color
    if border_color:
        box.line.color.rgb = border_color
        box.line.width = border_width
    else:
        box.line.fill.background()
    return box


def add_outlined_box(slide, x, y, w, h, border_color, bg_color=WHITE, border_width=Pt(1.5)):
    box = slide.shapes.add_shape(1, x, y, w, h)
    box.fill.solid()
    box.fill.fore_color.rgb = bg_color
    box.line.color.rgb = border_color
    box.line.width = border_width
    return box


def set_textframe(shape, paragraphs_data, word_wrap=True):
    """paragraphs_data: list of (text, bold, size, color, align)"""
    tf = shape.text_frame
    tf.word_wrap = word_wrap
    # clear
    for i, (text, bold, size, color, align) in enumerate(paragraphs_data):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.alignment = align
        run = p.add_run()
        run.text = text
        run.font.bold = bold
        run.font.size = Pt(size)
        run.font.color.rgb = color
        run.font.name = "Calibri"


def add_gradient_line(slide, x, y, w, h=Pt(4)):
    """Horizontal line with left-to-right gradient teal→light."""
    line = slide.shapes.add_shape(1, x, y, w, h)
    line.line.fill.background()
    # Apply gradient fill via XML directly on the spPr element
    sp_pr = line._element.spPr
    # Remove any existing solidFill / noFill children
    for tag in ('a:solidFill', 'a:noFill', 'a:gradFill', 'a:pattFill', 'a:blipFill'):
        for child in sp_pr.findall(qn(tag)):
            sp_pr.remove(child)
    grad_xml = (
        '<a:gradFill xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" rotWithShape="1">'
        '<a:gsLst>'
        '<a:gs pos="0">'
        '<a:srgbClr val="2B8C82"/>'
        '</a:gs>'
        '<a:gs pos="100000">'
        '<a:srgbClr val="AAD8CC"/>'
        '</a:gs>'
        '</a:gsLst>'
        '<a:lin ang="0" scaled="0"/>'
        '</a:gradFill>'
    )
    sp_pr.append(parse_xml(grad_xml))
    return line


def add_definition_box(slide, x, y, w, h, text, font_size=13):
    box = add_filled_box(slide, x, y, w, h, BOX_BG, border_color=BOX_BG)
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    run = p.add_run()
    run.text = text
    run.font.size = Pt(font_size)
    run.font.color.rgb = WHITE
    run.font.name = "Calibri"
    # vertical centering
    from pptx.enum.text import MSO_ANCHOR
    tf.auto_size = None
    box.text_frame.margin_top    = Pt(8)
    box.text_frame.margin_bottom = Pt(8)
    box.text_frame.margin_left   = Pt(10)
    box.text_frame.margin_right  = Pt(10)
    return box


def title_with_bold(slide, bold_text, regular_text, x, y, w, h,
                    bold_size=24, reg_size=24):
    txb = slide.shapes.add_textbox(x, y, w, h)
    tf = txb.text_frame
    tf.word_wrap = False
    p = tf.paragraphs[0]

    r1 = p.add_run()
    r1.text = bold_text
    r1.font.bold  = True
    r1.font.size  = Pt(bold_size)
    r1.font.color.rgb = DARK_TEAL
    r1.font.name  = "Calibri"

    r2 = p.add_run()
    r2.text = " " + regular_text
    r2.font.bold  = False
    r2.font.size  = Pt(reg_size)
    r2.font.color.rgb = MID_TEAL
    r2.font.name  = "Calibri"
    return txb


def content_label_box(slide, x, y, w, h, text, font_size=13):
    box = add_outlined_box(slide, x, y, w, h, BOX_BORDER, WHITE)
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_top    = Pt(6)
    tf.margin_bottom = Pt(6)
    tf.margin_left   = Pt(8)
    tf.margin_right  = Pt(8)
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    run = p.add_run()
    run.text = text
    run.font.size  = Pt(font_size)
    run.font.color.rgb = DARK_TEXT
    run.font.name  = "Calibri"
    return box


def add_x_arrows(slide, cx, cy, size):
    """Draw an X made of two diagonal arrows using connectors/lines."""
    half = size / 2
    # We'll use two line+arrowhead shapes approximated by rectangles + XML arrow connectors
    # Use add_connector for diagonal lines
    from pptx.enum.shapes import MSO_CONNECTOR_TYPE

    def diag_arrow(x1, y1, x2, y2):
        conn = slide.shapes.add_connector(
            MSO_CONNECTOR_TYPE.STRAIGHT, x1, y1, x2, y2)
        conn.line.color.rgb = ARROW_COLOR
        conn.line.width = Pt(2.5)
        # Add arrowheads at both ends via XML
        ln = conn.line._ln
        # tail arrow
        tail = etree.SubElement(ln, qn('a:tailEnd'))
        tail.set('type', 'arrow')
        tail.set('w', 'med')
        tail.set('len', 'med')
        # head arrow
        head = etree.SubElement(ln, qn('a:headEnd'))
        head.set('type', 'arrow')
        head.set('w', 'med')
        head.set('len', 'med')

    # top-left ↘ bottom-right
    diag_arrow(cx - half, cy - half, cx + half, cy + half)
    # bottom-left ↗ top-right
    diag_arrow(cx - half, cy + half, cx + half, cy - half)


def add_eu_star_ring(slide, x, y, r=Inches(0.28)):
    """Simple yellow circle ring placeholder for EU flag logo."""
    circ = slide.shapes.add_shape(9, x - r, y - r, 2*r, 2*r)  # 9 = oval
    circ.fill.solid()
    circ.fill.fore_color.rgb = RGBColor(0xFF, 0xCC, 0x00)
    circ.line.fill.background()


def ec_logo_text(slide, x, y, w=Inches(1.6)):
    """EC logo area: blue box + 'European Commission' text."""
    txb = slide.shapes.add_textbox(x, y, w, Inches(0.4))
    tf = txb.text_frame
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.RIGHT
    run = p.add_run()
    run.text = "European\nCommission"
    run.font.size  = Pt(8)
    run.font.color.rgb = DARK_TEXT
    run.font.name  = "Calibri"


def add_slide_footer(slide):
    """Add EC logo placeholder at bottom right."""
    ec_logo_text(slide, Inches(11.5), Inches(7.0))


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE BUILDER
# ═══════════════════════════════════════════════════════════════════════════

def build_standard_slide(prs, bold_title, rest_title, definition_text,
                          box_labels, box_center_label=None, center_graphic="X"):
    """
    Creates one slide matching the reference layout.
    box_labels: [(text, col, row), ...] where col=0 left, col=1 right; row=0 top, row=1 bottom
    """
    slide = prs.slides.add_slide(blank_layout)

    # ── Background white ──
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = WHITE

    # ── EU plug icon area (teal circle placeholder) ──
    plug = slide.shapes.add_shape(9, Inches(0.05), Inches(0.05), Inches(1.1), Inches(1.1))
    plug.fill.solid()
    plug.fill.fore_color.rgb = RGBColor(0xCC, 0xE8, 0xE4)
    plug.line.fill.background()
    add_textbox(slide, Inches(0.15), Inches(0.28), Inches(0.9), Inches(0.55),
                "EU", bold=True, size=20, color=DARK_TEAL, align=PP_ALIGN.CENTER)

    # ── Title ──
    title_with_bold(slide, bold_title + ":", rest_title,
                    Inches(1.25), Inches(0.1), Inches(11.5), Inches(0.75))

    # ── Gradient line ──
    add_gradient_line(slide, Inches(1.25), Inches(0.82), Inches(11.5), Pt(5))

    # ── Definition box ──
    add_definition_box(slide, Inches(0.35), Inches(1.05), Inches(12.55), Inches(1.25),
                       definition_text, font_size=13)

    # ── Four content boxes ──
    bx_w = Inches(2.55)
    bx_h = Inches(0.85)
    left_x   = Inches(1.05)
    right_x  = Inches(9.65)
    top_y    = Inches(3.0)
    bot_y    = Inches(4.3)

    positions = {
        (0, 0): (left_x,  top_y),
        (1, 0): (right_x, top_y),
        (0, 1): (left_x,  bot_y),
        (1, 1): (right_x, bot_y),
    }

    for (text, col, row) in box_labels:
        bx, by = positions[(col, row)]
        content_label_box(slide, bx, by, bx_w, bx_h, text, font_size=13)

    # ── X arrows in centre ──
    cx = Inches(6.67)
    cy = (top_y + bx_h/2 + bot_y + bx_h/2) / 2
    add_x_arrows(slide, cx, cy, Inches(1.3))

    # ── Footer ──
    add_slide_footer(slide)

    return slide


def build_detail_slide(prs, bold_title, rest_title, definition_text, bullet_points):
    """Slide with title + definition box + bullet points list."""
    slide = prs.slides.add_slide(blank_layout)

    bg = slide.background
    bg.fill.solid()
    bg.fill.fore_color.rgb = WHITE

    # EU icon
    plug = slide.shapes.add_shape(9, Inches(0.05), Inches(0.05), Inches(1.1), Inches(1.1))
    plug.fill.solid()
    plug.fill.fore_color.rgb = RGBColor(0xCC, 0xE8, 0xE4)
    plug.line.fill.background()
    add_textbox(slide, Inches(0.15), Inches(0.28), Inches(0.9), Inches(0.55),
                "EU", bold=True, size=20, color=DARK_TEAL, align=PP_ALIGN.CENTER)

    title_with_bold(slide, bold_title + ":", rest_title,
                    Inches(1.25), Inches(0.1), Inches(11.5), Inches(0.75))
    add_gradient_line(slide, Inches(1.25), Inches(0.82), Inches(11.5), Pt(5))
    add_definition_box(slide, Inches(0.35), Inches(1.05), Inches(12.55), Inches(1.1),
                       definition_text, font_size=13)

    # Bullet points in two columns if many
    y_start = Inches(2.4)
    col_w   = Inches(5.9)
    gap     = Inches(0.5)
    left_x  = Inches(0.5)
    right_x = left_x + col_w + gap

    mid = (len(bullet_points) + 1) // 2
    left_bullets  = bullet_points[:mid]
    right_bullets = bullet_points[mid:]

    def bullet_box(x, y, w, items):
        txb = slide.shapes.add_textbox(x, y, w, Inches(4.5))
        tf  = txb.text_frame
        tf.word_wrap = True
        first = True
        for (header, body) in items:
            if first:
                p = tf.paragraphs[0]
                first = False
            else:
                p = tf.add_paragraph()
            p.space_before = Pt(8)
            # header
            rh = p.add_run()
            rh.text = "▶  " + header
            rh.font.bold  = True
            rh.font.size  = Pt(12)
            rh.font.color.rgb = DARK_TEAL
            rh.font.name  = "Calibri"
            # body
            pb = tf.add_paragraph()
            pb.space_before = Pt(2)
            pb.level = 1
            rb = pb.add_run()
            rb.text = body
            rb.font.bold  = False
            rb.font.size  = Pt(11)
            rb.font.color.rgb = DARK_TEXT
            rb.font.name  = "Calibri"

    bullet_box(left_x,  y_start, col_w, left_bullets)
    if right_bullets:
        bullet_box(right_x, y_start, col_w, right_bullets)

    add_slide_footer(slide)
    return slide


def build_title_slide(prs, title_line1, title_line2, subtitle):
    slide = prs.slides.add_slide(blank_layout)

    bg = slide.background
    bg.fill.solid()
    bg.fill.fore_color.rgb = WHITE

    # Big teal banner top
    banner = add_filled_box(slide, Inches(0), Inches(0), SLIDE_W, Inches(2.2), BOX_BG)

    add_textbox(slide, Inches(1.0), Inches(0.3), Inches(11.0), Inches(0.8),
                title_line1, bold=True, size=32, color=WHITE, align=PP_ALIGN.CENTER)
    add_textbox(slide, Inches(1.0), Inches(1.0), Inches(11.0), Inches(0.8),
                title_line2, bold=False, size=26, color=RGBColor(0xAA, 0xD8, 0xCC),
                align=PP_ALIGN.CENTER)

    add_gradient_line(slide, Inches(0.5), Inches(2.35), Inches(12.33), Pt(5))

    add_textbox(slide, Inches(1.5), Inches(2.7), Inches(10.0), Inches(0.7),
                subtitle, bold=False, size=16, color=MID_TEAL, align=PP_ALIGN.CENTER)

    # EU circle icon big
    plug = slide.shapes.add_shape(9, Inches(5.67), Inches(3.6), Inches(2.0), Inches(2.0))
    plug.fill.solid()
    plug.fill.fore_color.rgb = RGBColor(0xCC, 0xE8, 0xE4)
    plug.line.color.rgb = BOX_BORDER
    plug.line.width = Pt(1.5)
    add_textbox(slide, Inches(5.67), Inches(4.2), Inches(2.0), Inches(0.8),
                "EU", bold=True, size=36, color=DARK_TEAL, align=PP_ALIGN.CENTER)

    add_textbox(slide, Inches(1.0), Inches(6.3), Inches(11.33), Inches(0.6),
                "European Commission  |  Directorate-General for Energy  |  2026",
                bold=False, size=10, color=MID_TEAL, align=PP_ALIGN.CENTER)

    add_slide_footer(slide)
    return slide


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE CONTENT
# ═══════════════════════════════════════════════════════════════════════════

# 1. Title slide
build_title_slide(
    prs,
    "EU Electricity Market Design",
    "Flexibility, Storage & Demand Response",
    "Funding schemes, policy instruments and infrastructure for the energy transition"
)

# 2. Overview slide (matches the reference slide style exactly)
build_standard_slide(
    prs,
    bold_title="Renewables",
    rest_title="Importance of flexibility",
    definition_text=(
        "Flexibility is essential to integrate large shares of variable renewables and advance "
        "electrification, because it allows the power system to balance supply and demand in "
        "real time despite fluctuations in wind, solar generation and electricity use."
    ),
    box_labels=[
        ("Battery Energy Storage\nSystems (BESS)",  0, 0),
        ("Interconnection\nflexibility",             1, 0),
        ("Pumped Storage\nHydropower (PSH)",         0, 1),
        ("Demand-side\nflexibility",                 1, 1),
    ]
)

# 3. BESS – EU funding & aid schemes
build_detail_slide(
    prs,
    bold_title="BESS",
    rest_title="EU funding & aid schemes for Battery Energy Storage",
    definition_text=(
        "The EU has deployed a broad range of funding instruments to accelerate BESS deployment, "
        "from innovation grants and state-aid frameworks to blended finance and InvestEU guarantees."
    ),
    bullet_points=[
        ("Innovation Fund",
         "€40 bn+ fund (ETS revenues) finances large-scale BESS projects. "
         "Net-Zero Industry Act targets 90 GWh/yr EU battery manufacturing by 2030."),
        ("Important Projects of Common European Interest (IPCEI)",
         "State aid approved outside normal rules for pan-European battery value chains "
         "(e.g. EuBatIn: €2.9 bn public, €9 bn private investment)."),
        ("InvestEU / EFSI",
         "EIB blended finance and guarantees lower the cost of capital for BESS projects, "
         "targeting infrastructure and energy transition."),
        ("Cohesion & Structural Funds",
         "ERDF and Just Transition Fund co-finance storage in less-developed regions, "
         "supporting industrial transformation."),
        ("State Aid Guidelines (CEEAG)",
         "Revised 2022 Climate, Energy and Environmental Aid Guidelines explicitly permit "
         "aid for standalone storage, removing key barriers."),
        ("Hydrogen & Net-Zero Delegated Acts",
         "Storage integrated with electrolysers or renewable assets benefits from "
         "streamlined permitting under REPowerEU and the revised RED III."),
    ]
)

# 4. PSH – EU support
build_detail_slide(
    prs,
    bold_title="PSH",
    rest_title="EU support for Pumped Storage Hydropower",
    definition_text=(
        "Pumped Storage Hydropower remains Europe's largest source of bulk long-duration storage. "
        "The EU supports its modernisation and expansion through permitting reform and targeted finance."
    ),
    bullet_points=[
        ("Revised Renewable Energy Directive (RED III)",
         "Streamlined permitting for PSH repowering and capacity upgrades: "
         "max 2-year permit procedure for upgrades to existing installations."),
        ("Connecting Europe Facility (CEF Energy)",
         "CEF co-finances PSH projects with cross-border relevance listed as "
         "Projects of Common Interest (PCI) on the EU energy infrastructure list."),
        ("TEN-E Regulation",
         "PCI / PMI status grants priority permitting, cross-border cost allocation "
         "and eligibility for CEF grants; several Alpine and Scandinavian PSH projects listed."),
        ("EIB Financing",
         "European Investment Bank provides long-tenor loans at preferential rates for "
         "PSH, recognising its system value for seasonal storage."),
        ("Electricity Market Design Reform (2024)",
         "Two-way Contracts for Difference and capacity mechanisms can now explicitly "
         "include PSH to provide long-term revenue certainty and attract private investment."),
        ("Biodiversity & Water Framework Directive alignment",
         "EU guidance helps project developers demonstrate compliance so that "
         "environmental permitting does not unnecessarily delay PSH projects."),
    ]
)

# 5. Interconnection flexibility
build_detail_slide(
    prs,
    bold_title="Interconnection",
    rest_title="EU policies for cross-border flexibility",
    definition_text=(
        "Interconnectors allow surplus renewable generation in one Member State to meet demand in "
        "another, reducing curtailment, cutting costs and enhancing energy security."
    ),
    bullet_points=[
        ("15 % Interconnection Target (2030)",
         "Member States must achieve 15 % interconnection of their installed electricity "
         "generation capacity by 2030, underpinned by National Energy and Climate Plans (NECPs)."),
        ("Projects of Common Interest (PCI) & PMI",
         "TEN-E Regulation identifies priority cross-border infrastructure; PCI projects "
         "benefit from streamlined permitting (max 3.5 years) and CEF grant eligibility."),
        ("Connecting Europe Facility – Energy",
         "€5.84 bn (2021-27) for cross-border electricity infrastructure; up to 50 % grant "
         "for innovative projects (offshore, smart grids)."),
        ("ACER / ENTSO-E coordination",
         "Agency for the Cooperation of Energy Regulators coordinates harmonised grid codes "
         "and market coupling rules to maximise cross-border capacity use."),
        ("Day-ahead & intraday market coupling (SDAC/SIDC)",
         "Single Day-Ahead and Intraday Coupling ensures cross-zonal capacity is allocated "
         "efficiently, maximising the flexibility value of interconnectors."),
        ("Offshore Hybrid Infrastructure",
         "North Sea offshore wind hubs connected to multiple countries via multi-purpose "
         "interconnectors (MPI) – supported under TEN-E and CEF with dedicated MPI category."),
    ]
)

# 6. Demand-side flexibility
build_detail_slide(
    prs,
    bold_title="Demand-side",
    rest_title="EU measures for demand flexibility & response",
    definition_text=(
        "Demand-side flexibility shifts or reduces electricity consumption in response to "
        "price signals or system needs, reducing peak loads, cutting consumer bills and "
        "integrating more renewables without additional generation capacity."
    ),
    bullet_points=[
        ("Electricity Market Design Reform (Regulation 2024/1747)",
         "Member States must allow aggregators and active customers to participate in all "
         "markets; non-discriminatory access for demand response is now legally guaranteed."),
        ("Energy Efficiency Directive (EED, 2023 recast)",
         "32.5 % energy efficiency target; smart metering deployment obligation enables "
         "time-of-use tariffs and automated demand response."),
        ("Smart Meter & Smart Grid Rollout",
         "Member States deploying smart meters must offer consumers dynamic electricity "
         "pricing; TSOs/DSOs required to use demand flexibility before grid investments."),
        ("Vehicle-to-Grid (V2G) & Heat Pumps",
         "Alternative Fuels Infrastructure Regulation and RED III incentivise V2G; "
         "heat pumps with smart controls count toward flexibility capacity targets."),
        ("Capacity Mechanism compatibility",
         "State-aid-compliant capacity mechanisms (CRMs) must be open to demand response "
         "and storage on equal terms with generation, as per the Internal Electricity Market Directive."),
        ("Horizon Europe & Innovation Fund",
         "R&I funding for smart energy systems, peer-to-peer trading, AI-based demand "
         "forecasting and virtual power plants (VPPs) aggregating prosumer flexibility."),
    ]
)

# 7. Summary – EU flexibility policy landscape
build_standard_slide(
    prs,
    bold_title="Summary",
    rest_title="EU flexibility policy landscape at a glance",
    definition_text=(
        "The EU has built an integrated policy and funding ecosystem that simultaneously supports "
        "storage investment, grid expansion, demand response and market reform — aligning "
        "regulatory, financial and industrial instruments toward a flexible, clean power system."
    ),
    box_labels=[
        ("Innovation Fund\nIPCEI · InvestEU · EIB\n(BESS & PSH finance)",          0, 0),
        ("TEN-E / CEF Energy\nPCI/PMI fast-track\n(interconnectors)",               1, 0),
        ("Electricity Market\nDesign Reform 2024\n(CfDs, CRMs, aggregation)",       0, 1),
        ("RED III · EED · EMD\nSmart meters · V2G\n(demand flexibility)",           1, 1),
    ]
)

# ── Save ────────────────────────────────────────────────────────────────────
out_path = "/home/user/My-project/EU_Electricity_Market_Design.pptx"
prs.save(out_path)
print(f"Saved: {out_path}")
