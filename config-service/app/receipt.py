"""Draws the payment receipt as a one-page A4 PDF."""

from datetime import timedelta, timezone
from pathlib import Path

from fpdf import FPDF

from .schemas import ReceiptRequest

FONTS = Path(__file__).parent / "fonts"
IST = timezone(timedelta(hours=5, minutes=30), "IST")
BLUE = (20, 80, 240)
INK = (18, 21, 26)
GREY = (98, 106, 117)
LINE = (214, 218, 224)
LEFT, RIGHT = 18, 192
WIDTH = RIGHT - LEFT


def rupees(amount: float) -> str:
    """12345678 -> ₹1,23,45,678 (lakh and crore grouping)."""
    digits = str(round(amount))
    head, tail = digits[:-3], digits[-3:]
    groups: list[str] = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return "₹" + ",".join([*groups, tail])


def _document(r: ReceiptRequest) -> FPDF:
    pdf = FPDF(format="A4")
    pdf.set_auto_page_break(False)
    for style, weight in (("", "Regular"), ("B", "SemiBold")):
        pdf.add_font("noto", style, FONTS / f"NotoSans-{weight}.ttf")
        pdf.add_font("deva", style, FONTS / f"NotoSansDevanagari-{weight}.ttf")
    pdf.set_fallback_fonts(["deva"], exact_match=False)
    pdf.set_text_shaping(True)  # joins Hindi letters correctly
    pdf.set_title(f"Receipt {r.receiptNumber}")
    pdf.set_author("Car 3D Animation Views")
    pdf.set_creation_date(r.paidAt)
    pdf.set_margins(LEFT, 0, 18)
    pdf.add_page()
    return pdf


def render_receipt(r: ReceiptRequest) -> bytes:
    pdf = _document(r)

    def fit(text: str, width: float) -> str:
        if pdf.get_string_width(text) <= width:
            return text
        while text and pdf.get_string_width(text + "…") > width:
            text = text[:-1]
        return text + "…"

    def write(x, y, text, size=10, color=INK, bold=False, align="L", width=WIDTH):
        pdf.set_font("noto", "B" if bold else "", size)
        pdf.set_text_color(*color)
        pdf.set_xy(x, y)
        pdf.cell(width, size * 0.5, fit(text, width - 2), align=align)

    def rule(y):
        pdf.set_draw_color(*LINE)
        pdf.set_line_width(0.2)
        pdf.line(LEFT, y, RIGHT, y)

    # Header band with the five-tube mark
    pdf.set_fill_color(0, 0, 0)
    pdf.rect(0, 0, 210, 38, "F")
    pdf.set_draw_color(47, 109, 255)
    pdf.set_line_width(0.9)
    for i, half in enumerate((8, 6.5, 5, 3.5)):
        pdf.line(LEFT + 8 - half, 14 + i * 3, LEFT + 8 + half, 14 + i * 3)
    write(LEFT + 21, 15, "Car 3D Animation Views", 14, (255, 255, 255), True)
    write(LEFT, 15, "Payment receipt", 14, (197, 202, 210), align="R")

    y = 48
    if r.demo:
        pdf.set_fill_color(255, 243, 214)
        pdf.rect(LEFT, y, WIDTH, 12, "F")
        write(LEFT + 3, y + 3.4, "Demo receipt. No money was taken, and no car has been sold or reserved.", 10, (112, 72, 0), True)
        y += 20

    write(LEFT, y, "Amount paid", 10, GREY)
    write(LEFT, y + 6, rupees(r.paid), 26, INK, True, width=88)
    paid_at = r.paidAt.astimezone(IST)
    for i, (label, value) in enumerate([
        ("Receipt no.", r.receiptNumber),
        ("Date", f"{paid_at.day} {paid_at:%B %Y, %I:%M %p} IST"),
        ("Paid by", r.method.label),
        ("Account", r.method.value),
    ]):
        write(108, y + i * 6, label, 9, GREY, width=22)
        write(130, y + i * 6, value, 9, INK, width=62, align="R")
    y += 32

    def section(title, rows, y):
        write(LEFT, y, title, 11, INK, True)
        y += 8
        rule(y)
        for label, value in rows:
            write(LEFT, y + 1.7, label, 10, GREY, width=70)
            write(LEFT + 70, y + 1.7, value, 10, INK, align="R", width=WIDTH - 70)
            y += 7.6
            rule(y)
        return y + 8

    c = r.customer
    y = section("Customer", [("Name", c.name), ("Email", c.email), ("Phone", c.phone)], y)
    y = section(
        f"{r.carName}, build {r.buildCode}",
        [(o.label, o.value) for o in r.options],
        y,
    )
    y = section("Price", [(p.label, rupees(p.amount)) for p in r.priceLines], y)

    y -= 5
    balance = max(0, r.total - r.paid)
    for label, amount, bold in [
        ("Total price", r.total, False),
        ("Booking amount paid" if r.plan == "booking" else "Paid in full", r.paid, True),
        ("Balance", balance, False),
    ]:
        write(LEFT, y, label, 11, BLUE if bold else INK, bold, width=100)
        write(LEFT + 100, y, rupees(amount), 11, BLUE if bold else INK, bold, "R", WIDTH - 100)
        y += 7

    rule(278)
    note = "This is not a tax invoice."
    write(LEFT, 281, f"{note} The cars are fictional and prices are illustrative." if r.demo else note, 8.5, GREY)
    return bytes(pdf.output())
