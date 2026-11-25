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
# CSS pixels per millimetre and the scale that turns them into 300 dpi.
PX_PER_MM = 96 / 25.4
DPI_SCALE = 300 / 96
BLEED_MM = 3


def build() -> str:
    # The QR codes (qr-tarjeta-web.png, qr-tarjeta-resena.png, made with make_qr_logo.py)
    # sit next to the template, so the copy loads them by relative path.
    BUILT.write_text(TEMPLATE.read_text(encoding="utf-8"), encoding="utf-8")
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
