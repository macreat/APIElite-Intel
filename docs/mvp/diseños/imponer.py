"""Lay out flyers N per sheet for print, with bleed and crop marks.

Built for the élité acrylic signs (laminated "habladores" clipped to the shop window):
three flyers on a sheet of about 21 x 34 cm, each cut to the same exact size.

Each flyer keeps its proportions. The script picks the sheet orientation that gives
the biggest flyer, adds bleed by extending the flyer's edge color (the designs have a
plain navy edge) and draws crop marks outside the bleed.

Usage (needs Pillow):
    python imponer.py SALIDA.pdf FLYER1.png FLYER2.png ... [opciones]

Options:
    --hoja 21x34        sheet size in cm, either orientation (default 21x34)
    --por-hoja 3        flyers per sheet (default 3)
    --ancho 10          force the trimmed flyer width in cm (to match an acrylic holder)
    --margen 0.8        unprintable margin of the printer, cm (default 0.8)
    --sangrado 0.3      bleed per side, cm (default 0.3)
    --dpi 300
    --sangrado-incluido the images already carry the bleed (for example a card rendered
                        from its print PDF); needs --ancho, the trimmed width

When there are more slots than flyers on the last sheet, the list repeats from the start.
"""
from __future__ import annotations

import argparse
import math
import sys

from PIL import Image, ImageDraw, ImageOps

CM_PER_INCH = 2.54


def px(cm: float, dpi: int) -> int:
    return round(cm / CM_PER_INCH * dpi)


def layout(sheet_w: float, sheet_h: float, n: int, aspect: float, margin: float, bleed: float, gap: float):
    """Best grid (cols x rows = n) for this sheet orientation: returns (trim_w, cols, rows).

    The gap between pieces already holds both inner bleeds, so only the outer bleed is subtracted.
    """
    best = None
    for cols in range(1, n + 1):
        rows = math.ceil(n / cols)
        avail_w = sheet_w - 2 * margin - (cols - 1) * gap - 2 * bleed
        avail_h = sheet_h - 2 * margin - (rows - 1) * gap - 2 * bleed
        if avail_w <= 0 or avail_h <= 0:
            continue
        w = min(avail_w / cols, avail_h / rows * aspect)
        if best is None or w > best[0]:
            best = (w, cols, rows)
    return best


def with_bleed(img: Image.Image, trim_w: int, trim_h: int, bleed: int, included: bool = False) -> Image.Image:
    if included:
        return img.convert("RGB").resize((trim_w + 2 * bleed, trim_h + 2 * bleed), Image.LANCZOS)
    art = img.convert("RGB").resize((trim_w, trim_h), Image.LANCZOS)
    edge = art.getpixel((2, 2))
    return ImageOps.expand(art, border=bleed, fill=edge)


def crop_marks(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, bleed: int, length: int, width: int) -> None:
    off = bleed + width * 2
    for cx in (x, x + w):
        for cy, sign in ((y, -1), (y + h, 1)):
            draw.line([(cx, cy + sign * off), (cx, cy + sign * (off + length))], fill="black", width=width)
    for cy in (y, y + h):
        for cx, sign in ((x, -1), (x + w, 1)):
            draw.line([(cx + sign * off, cy), (cx + sign * (off + length), cy)], fill="black", width=width)


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("salida")
    ap.add_argument("flyers", nargs="+")
    ap.add_argument("--hoja", default="21x34")
    ap.add_argument("--por-hoja", type=int, default=3)
    ap.add_argument("--ancho", type=float)
    ap.add_argument("--margen", type=float, default=0.8)
    ap.add_argument("--sangrado", type=float, default=0.3)
    ap.add_argument("--dpi", type=int, default=300)
    ap.add_argument("--sangrado-incluido", action="store_true")
    a = ap.parse_args(argv)

    images = [Image.open(f) for f in a.flyers]
    if a.sangrado_incluido and not a.ancho:
        ap.error("--sangrado-incluido necesita --ancho")
    if a.sangrado_incluido:
        # The image spans the trim plus the bleed on both sides; recover the trim proportions.
        px_cm = images[0].width / (a.ancho + 2 * a.sangrado)
        aspect = a.ancho / (images[0].height / px_cm - 2 * a.sangrado)
    else:
        aspect = images[0].width / images[0].height
    ratio = images[0].width / images[0].height
    if any(abs(im.width / im.height - ratio) > 0.01 for im in images):
        ap.error("todos los panfletos deben tener la misma proporción")

    s1, s2 = (float(v) for v in a.hoja.lower().split("x"))
    gap = 2 * a.sangrado + 0.4  # room for both bleeds plus the crop marks between pieces
    options = []
    for sw, sh in ((s1, s2), (s2, s1)):
        fit = layout(sw, sh, a.por_hoja, aspect, a.margen, a.sangrado, gap)
        if fit:
            options.append((fit, sw, sh))
    if not options:
        ap.error("los panfletos no caben en la hoja")
    (trim_w_cm, cols, rows), sheet_w, sheet_h = max(options, key=lambda o: o[0][0])
    if a.ancho:
        if a.ancho > trim_w_cm + 1e-6:
            ap.error(f"--ancho {a.ancho} cm no cabe; el máximo en esta hoja es {trim_w_cm:.2f} cm")
        trim_w_cm = a.ancho
    trim_h_cm = trim_w_cm / aspect

    dpi = a.dpi
    W, H = px(sheet_w, dpi), px(sheet_h, dpi)
    tw, th, b = px(trim_w_cm, dpi), px(trim_h_cm, dpi), px(a.sangrado, dpi)
    g = px(gap, dpi)
    block_w = cols * tw + (cols - 1) * g
    block_h = rows * th + (rows - 1) * g
    x0, y0 = (W - block_w) // 2, (H - block_h) // 2

    pieces = [with_bleed(im, tw, th, b, a.sangrado_incluido) for im in images]
    total = math.ceil(len(pieces) / a.por_hoja) * a.por_hoja
    order = [pieces[i % len(pieces)] for i in range(total)]

    sheets = []
    for start in range(0, total, a.por_hoja):
        sheet = Image.new("RGB", (W, H), "white")
        draw = ImageDraw.Draw(sheet)
        for k, piece in enumerate(order[start:start + a.por_hoja]):
            c, r = k % cols, k // cols
            x, y = x0 + c * (tw + g), y0 + r * (th + g)
            sheet.paste(piece, (x - b, y - b))
            crop_marks(draw, x, y, tw, th, b, px(0.4, dpi), max(1, px(0.02, dpi)))
        sheets.append(sheet)

    sheets[0].save(a.salida, "PDF", resolution=dpi, save_all=True, append_images=sheets[1:])
    print(
        f"{a.salida}: {len(sheets)} hoja(s) de {sheet_w:g} x {sheet_h:g} cm, {cols} x {rows} por hoja; "
        f"corte de cada panfleto {trim_w_cm:.2f} x {trim_h_cm:.2f} cm, sangrado {a.sangrado * 10:.0f} mm, "
        f"{min(im.width for im in images) / ((trim_w_cm + (2 * a.sangrado if a.sangrado_incluido else 0)) / CM_PER_INCH):.0f} dpi efectivos"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
