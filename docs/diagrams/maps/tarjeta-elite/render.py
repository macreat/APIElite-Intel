"""Render tarjeta-elite.html into the print PDF (with bleed) and 300 dpi PNG previews (trim).

    CHROMIUM_PATH=/path/to/chrome python render.py

Uses the Playwright install from tests/e2e (tests/e2e/.venv/bin/python render.py).
"""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE / "tarjeta-elite.html"
BUILT = HERE / ".tarjeta-elite.build.html"
STORE_MAP = HERE.parents[3] / "app" / "frontend" / "src" / "experience" / "store-map.svg"
# The card's map strip is 91 x 43 mm (2.1:1): a window a little south of the shop, so the
# three landmarks people use (Los Pinos, La Normal, San Felipe) fit on it.
CARD_VIEWBOX = "-35 78 470 222"
# CSS pixels per millimetre and the scale that turns them into 300 dpi.
PX_PER_MM = 96 / 25.4
DPI_SCALE = 300 / 96
BLEED_MM = 3


def build() -> str:
    svg = STORE_MAP.read_text(encoding="utf-8")
    svg = svg.replace('viewBox="-20 0 440 300" class="store-map"', f'viewBox="{CARD_VIEWBOX}" class="map" preserveAspectRatio="xMidYMid slice"')
    svg = svg[svg.index("<svg"):]
    qr = (HERE / "qr-resena.svg").read_text(encoding="utf-8")
    qr = qr[qr.index("<svg"):]
    html = TEMPLATE.read_text(encoding="utf-8").replace("<!--STORE_MAP-->", svg).replace("<!--REVIEW_QR-->", qr)
    BUILT.write_text(html, encoding="utf-8")
    return BUILT.as_uri()


def main() -> None:
    source = build()
    with sync_playwright() as p:
        launch = {"executable_path": os.environ["CHROMIUM_PATH"]} if os.environ.get("CHROMIUM_PATH") else {}
        browser = p.chromium.launch(**launch)

        page = browser.new_page()
        page.goto(source)
        page.evaluate("document.fonts.ready")
        page.pdf(
            path=str(HERE / "tarjeta-elite-imprenta.pdf"),
            width="91mm",
            height="60mm",
            print_background=True,
            prefer_css_page_size=True,
        )

        shot = browser.new_page(device_scale_factor=DPI_SCALE, viewport={"width": 400, "height": 600})
        shot.goto(source)
        shot.evaluate("document.fonts.ready")
        for face in ("front", "back"):
            box = shot.locator(f"#{face}").bounding_box()
            bleed = BLEED_MM * PX_PER_MM
            shot.screenshot(
                path=str(HERE / f"tarjeta-elite-{'frente' if face == 'front' else 'reverso'}.png"),
                clip={
                    "x": box["x"] + bleed,
                    "y": box["y"] + bleed,
                    "width": 85 * PX_PER_MM,
                    "height": 54 * PX_PER_MM,
                },
            )
        browser.close()
    BUILT.unlink(missing_ok=True)
    print("ok")


if __name__ == "__main__":
    main()
