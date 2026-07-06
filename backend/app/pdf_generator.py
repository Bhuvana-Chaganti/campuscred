"""
Generates a one-page "verified portfolio" PDF: student summary, contributions
grouped by category, and a QR code per contribution linking to its public
verification page. This is what a recruiter receives as an attachment;
the QR code is what they actually trust, not the PDF text itself.
"""

import io
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfgen import canvas
import qrcode

VERIFY_BASE_URL = "https://campuscred.app/verify"  # replace with real deployed domain


def _qr_image(verification_code: str) -> io.BytesIO:
    qr = qrcode.QRCode(box_size=4, border=1)
    qr.add_data(f"{VERIFY_BASE_URL}/{verification_code}")
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1B2A22", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def build_portfolio_pdf(student: dict, contributions: list[dict]) -> bytes:
    """
    student: {"name", "email", "program", "cohort_year"}
    contributions: list of dicts with keys:
        title, description, category, semester, status,
        verification_code, approver_name, approver_role
    Only status == "approved" items should be passed in.
    """
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=LETTER)
    width, height = LETTER
    margin = 20 * mm
    y = height - margin

    ink = colors.HexColor("#1B2A22")
    gold = colors.HexColor("#B08D2B")
    grey = colors.HexColor("#5B6259")

    c.setFillColor(ink)
    c.setFont("Helvetica-Bold", 20)
    c.drawString(margin, y, "Verified Contribution Portfolio")
    y -= 8 * mm

    c.setStrokeColor(gold)
    c.setLineWidth(1.2)
    c.line(margin, y, width - margin, y)
    y -= 10 * mm

    c.setFillColor(ink)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(margin, y, student["name"])
    y -= 6 * mm
    c.setFont("Helvetica", 10)
    c.setFillColor(grey)
    c.drawString(margin, y, f"{student['program']} · Cohort {student['cohort_year']} · {student['email']}")
    y -= 12 * mm

    grouped: dict[str, list[dict]] = {}
    for item in contributions:
        grouped.setdefault(item["category"], []).append(item)

    for category, items in grouped.items():
        if y < 50 * mm:
            c.showPage()
            y = height - margin
        c.setFillColor(gold)
        c.setFont("Helvetica-Bold", 12)
        c.drawString(margin, y, category.upper())
        y -= 7 * mm

        for item in items:
            if y < 45 * mm:
                c.showPage()
                y = height - margin

            qr_buf = _qr_image(item["verification_code"])
            from reportlab.lib.utils import ImageReader
            c.drawImage(ImageReader(qr_buf), width - margin - 20 * mm, y - 18 * mm,
                        width=18 * mm, height=18 * mm)

            c.setFillColor(ink)
            c.setFont("Helvetica-Bold", 11)
            c.drawString(margin, y, item["title"])
            y -= 5 * mm

            c.setFont("Helvetica", 9)
            c.setFillColor(grey)
            desc = item["description"]
            if len(desc) > 100:
                desc = desc[:97] + "..."
            c.drawString(margin, y, desc)
            y -= 5 * mm

            c.drawString(
                margin, y,
                f"{item['semester']}  ·  Attested by {item['approver_name']} "
                f"({item['approver_role']})  ·  {item['verification_code']}"
            )
            y -= 12 * mm

        y -= 4 * mm

    c.setFont("Helvetica-Oblique", 8)
    c.setFillColor(grey)
    c.drawString(margin, margin, "Scan any QR code above to independently verify that contribution's signature.")

    c.save()
    buf.seek(0)
    return buf.read()
