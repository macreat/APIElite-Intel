"""Build the élité print file: four 34 x 21 cm sheets with bleed and crop marks.

    1. Recargas + Impresiones flyers, 10 x 15 cm each
    2. Facturas y SOAT + Papelería flyers, 10 x 15 cm each
    3. Roll-up (scaled to the sheet height) + the card front, large
    4. The 20 x 20 cm rhombus sign (diagonals of 19.4 cm), marked at its four vertices
    5. The review rhombus: same size and marks, built from the card back (map, Google review QR, NFC)

Usage (needs Pillow; run from anywhere):
    python hojas.py SALIDA.pdf

Inputs live in ../finales: the flyers and roll-up from disenar.py, rombo-20x20.png and
rombo-resena-20x20.png (rendered from the HTML of the same name at 2.5x: 20 cm canvas with
3 mm bleed) and
tarjeta-frente-grande.png (the card front without the NFC hint, rendered at 1200 dpi
from the card's print PDF, 91 x 60 mm including its 3 mm bleed).
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

FIN = Path(__file__).resolve().parent.parent / "finales"
DPI = 300
SHEET = (34.0, 21.0)
BLEED = 0.3
GAP = 1.0


def px(cm: float) -> int:
    return round(cm / 2.54 * DPI)


def bleed_piece(img: Image.Image, w: int, h: int, b: int) -> Image.Image:
    art = img.convert("RGB").resize((w, h), Image.LANCZOS)
    return ImageOps.expand(art, border=b, fill=art.getpixel((2, 2)))


def marks(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, b: int) -> None:
    off, ln, wd = b + 8, px(0.4), max(1, px(0.02))
    for cx in (x, x + w):
        for cy, s in ((y, -1), (y + h, 1)):
            draw.line([(cx, cy + s * off), (cx, cy + s * (off + ln))], fill="black", width=wd)
    for cy in (y, y + h):
        for cx, s in ((x, -1), (x + w, 1)):
            draw.line([(cx + s * off, cy), (cx + s * (off + ln), cy)], fill="black", width=wd)


def sheet() -> tuple[Image.Image, ImageDraw.ImageDraw]:
    im = Image.new("RGB", (px(SHEET[0]), px(SHEET[1])), "white")
    return im, ImageDraw.Draw(im)


def place(page, draw, img, x_cm, y_cm, w_cm, h_cm, card=False):
    x, y, w, h, b = px(x_cm), px(y_cm), px(w_cm), px(h_cm), px(BLEED)
    piece = card_piece(img, w, h, b) if card else bleed_piece(img, w, h, b)
    page.paste(piece, (x - b, y - b))
    marks(draw, x, y, w, h, b)


def card_piece(img: Image.Image, w: int, h: int, b: int) -> Image.Image:
    # The render carries 3 mm of real bleed around the 85 x 54 mm trim; keep just as much
    # of it as the 3 mm bleed needs at the enlarged size.
    ppm = img.width / 91.0
    keep = BLEED * 10 * 85.0 / (w / DPI * 25.4)  # card millimetres of bleed to keep
    left = (3 - keep) * ppm
    crop = img.convert("RGB").crop((round(left), round(left), round(img.width - left), round(img.height - left)))
    return crop.resize((w + 2 * b, h + 2 * b), Image.LANCZOS)


def two_flyers(a: str, b: str) -> Image.Image:
    page, draw = sheet()
    w, h = 10.0, 15.0
    x0 = (SHEET[0] - (2 * w + GAP + 2 * BLEED)) / 2 + BLEED
    y0 = (SHEET[1] - h) / 2
    for i, name in enumerate((a, b)):
        place(page, draw, Image.open(FIN / f"{name}.png"), x0 + i * (w + GAP + 2 * BLEED), y0, w, h)
    return page


def rollup_and_card() -> Image.Image:
    page, draw = sheet()
    margin = 0.8
    ph = SHEET[1] - 2 * margin - 2 * BLEED
    pw = ph * 0.4  # the roll-up is 80 x 200 cm
    cw = SHEET[0] - 2 * margin - 4 * BLEED - GAP - pw
    ch = cw * 54 / 85
    x0 = margin + BLEED
    place(page, draw, Image.open(FIN / "pendon-roll-up-80x200.png"), x0, margin + BLEED, pw, ph)
    place(page, draw, Image.open(FIN / "tarjeta-frente-grande.png"), x0 + pw + GAP + 2 * BLEED,
          (SHEET[1] - ch) / 2, cw, ch, card=True)
    return page


def rhombus(name: str) -> Image.Image:
    page, draw = sheet()
    canvas = 20.0  # cm, the diamond's 19.4 cm diagonals plus 3 mm bleed on each side
    art = Image.open(FIN / f"{name}.png").convert("RGB").resize((px(canvas), px(canvas)), Image.LANCZOS)
    x, y = (page.width - art.width) // 2, (page.height - art.height) // 2
    page.paste(art, (x, y))
    cx, cy, r = page.width // 2, page.height // 2, px((canvas - 2 * BLEED) / 2)
    ln, wd, off = px(0.5), max(1, px(0.02)), px(BLEED) + 8
    # Left and right vertices: a mark along the diagonal. Top and bottom: marks beside the vertex.
    draw.line([(cx - r - off - ln, cy), (cx - r - off, cy)], fill="black", width=wd)
    draw.line([(cx + r + off, cy), (cx + r + off + ln, cy)], fill="black", width=wd)
    for vy in (cy - r, cy + r):
        draw.line([(cx - off - ln, vy), (cx - off, vy)], fill="black", width=wd)
        draw.line([(cx + off, vy), (cx + off + ln, vy)], fill="black", width=wd)
    return page


def main(out: str) -> None:
    pages = [
        two_flyers("panfleto-recargas", "panfleto-impresiones-remotas"),
        two_flyers("panfleto-pago-servicios", "panfleto-papeleria-accesorios"),
        rollup_and_card(),
        rhombus("rombo-20x20"),
        rhombus("rombo-resena-20x20"),
    ]
    pages[0].save(out, "PDF", resolution=DPI, save_all=True, append_images=pages[1:])
    print(f"{out}: {len(pages)} hojas de {SHEET[0]:g} x {SHEET[1]:g} cm")


if __name__ == "__main__":
    main(sys.argv[1])
