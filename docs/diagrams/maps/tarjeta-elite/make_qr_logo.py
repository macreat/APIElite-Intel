"""A QR with the ELITE badge in the middle, for the counter and posters.

    python make_qr_logo.py resena-mostrador "https://xn--lit-9lad.com/resena?src=qr-mostrador"

Error correction H keeps the code readable with the badge covering its centre (H tolerates
about 30 % of damage; the badge covers about 7 % of the modules). The ?src= value is counted
in the console (Crecimiento > Visitas > "Escaneo del QR de reseñas"), so every printed piece
can carry its own source. Needs `qrcode[pil]`; run it in a throwaway container:

    docker run --rm -v "$PWD":/w -w /w python:3.12-slim \
      sh -c "pip -q install 'qrcode[pil]' && python make_qr_logo.py <name> <url>"
"""

import sys

import qrcode
from PIL import Image

name, url = sys.argv[1], sys.argv[2]
NAVY = "#0b1222"

qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, box_size=40, border=3)
qr.add_data(url)
qr.make(fit=True)
code = qr.make_image(fill_color=NAVY, back_color="white").convert("RGB")

badge = Image.open("qr-badge.png").convert("RGB")
side = int(code.width * 0.26)
badge = badge.resize((side, side), Image.LANCZOS)
code.paste(badge, ((code.width - side) // 2, (code.height - side) // 2))

code.save(f"qr-{name}.png", dpi=(300, 300))
print(f"qr-{name}.png: {url} (version {qr.version}, {code.width}px)")
