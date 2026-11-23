"""QR codes for the card and the counter, as SVG (any size) and PNG (print at 300 dpi).

    python make_qr.py web https://xn--lit-9lad.com/
    python make_qr.py resena https://xn--lit-9lad.com/resena

Needs `qrcode[pil]` (run it in a throwaway container, see the README of this folder).
High error correction (H) so the code still reads when printed small or slightly damaged.
"""

import sys

import qrcode
import qrcode.image.svg

name, url = sys.argv[1], sys.argv[2]

qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, box_size=20, border=2)
qr.add_data(url)
qr.make(fit=True)

qr.make_image(fill_color="#0b1222", back_color="white").save(f"qr-{name}.png")
qr.make_image(image_factory=qrcode.image.svg.SvgPathImage).save(f"qr-{name}.svg")
print(f"qr-{name}: {url} ({qr.version=})")
