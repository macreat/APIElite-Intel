"""End-to-end journeys against the running compose stack (docker compose --profile agent up -d).

Environment:
  E2E_BASE_URL     default http://localhost:3300
  CHROMIUM_PATH    optional Chromium/headless-shell binary for Playwright
  E2E_SCREENSHOTS  optional folder to save a screenshot at every journey step
"""

import os
import re
from pathlib import Path

import pytest
from playwright.sync_api import Page, sync_playwright

BASE_URL = os.environ.get("E2E_BASE_URL", "http://localhost:3300")
SHOTS = os.environ.get("E2E_SCREENSHOTS")


_SKIP_FIRST_VISIT = """
try {
  if (!localStorage.getItem('elite:consent')) {
    localStorage.setItem('elite:consent', JSON.stringify({ version: 1, functional: true, at: new Date().toISOString() }));
  }
  sessionStorage.setItem('elite:intro:seen', '1');
} catch (e) {}
"""


def skip_first_visit(context) -> None:
    """Behave like a returning visitor: consent already accepted and the home intro already seen.

    Fresh contexts show the cookie dialog (and the home intro) on the first visit, which would cover
    every other journey. The script keeps an existing choice, so tests can still change it."""
    context.add_init_script(_SKIP_FIRST_VISIT)


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        kwargs = {"executable_path": os.environ["CHROMIUM_PATH"]} if os.environ.get("CHROMIUM_PATH") else {}
        browser = p.chromium.launch(**kwargs)
        yield browser
        browser.close()


@pytest.fixture(params=[(390, 844), (1366, 800)], ids=["phone", "desktop"])
def page(browser, request):
    width, height = request.param
    context = browser.new_context(viewport={"width": width, "height": height}, locale="es-CO")
    skip_first_visit(context)
    page = context.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: msg.type == "error" and not _host_network_event(msg.text) and errors.append(msg.text))
    page.errors = errors
    page.viewport_tag = request.node.callspec.id
    yield page
    context.close()
    assert not errors, f"browser errors: {errors}"


def shot(page: Page, name: str) -> None:
    if SHOTS:
        Path(SHOTS).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=f"{SHOTS}/{page.viewport_tag}-{name}.png", full_page=True)


def no_horizontal_scroll(page: Page) -> None:
    width = page.evaluate("document.documentElement.scrollWidth")
    assert width <= page.viewport_size["width"], f"horizontal scroll: {width}px"


def _host_network_event(text: str) -> bool:
    """Chrome reports ERR_NETWORK_CHANGED when Docker re-plumbs host interfaces
    (for example right after `docker compose up` recreates a container). It is an
    event of the machine running the tests, not a defect of the page."""
    return "ERR_NETWORK_CHANGED" in text


TRACKING_RE = re.compile(r"\b[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}\b")
