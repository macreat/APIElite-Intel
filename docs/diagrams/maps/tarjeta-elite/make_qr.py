"""QR codes for the card and the counter, as SVG (any size) and PNG (print at 300 dpi).

    python make_qr.py web https://xn--lit-9lad.com/
    python make_qr.py resena https://xn--lit-9lad.com/resena M

Needs `qrcode[pil]` (run it in a throwaway container, see the README of this folder).
Error correction defaults to H (survives wear); use M for codes printed very small, like the
9 mm review code on the card, so each module stays big enough for phone cameras.
"""

import sys

import qrcode
import qrcode.image.svg

name, url = sys.argv[1], sys.argv[2]
LEVELS = {"L": qrcode.constants.ERROR_CORRECT_L, "M": qrcode.constants.ERROR_CORRECT_M,
          "Q": qrcode.constants.ERROR_CORRECT_Q, "H": qrcode.constants.ERROR_CORRECT_H}
level = LEVELS[sys.argv[3] if len(sys.argv) > 3 else "H"]

qr = qrcode.QRCode(error_correction=level, box_size=20, border=2)
qr.add_data(url)
qr.make(fit=True)

qr.make_image(fill_color="#0b1222", back_color="white").save(f"qr-{name}.png")
qr.make_image(image_factory=qrcode.image.svg.SvgPathImage).save(f"qr-{name}.svg")
print(f"qr-{name}: {url} ({qr.version=})")
