"""The immersive home: buying from it, and staying usable without motion."""

import re

from playwright.sync_api import Page, expect

from conftest import BASE_URL, no_horizontal_scroll, shot


def open_home(page: Page) -> None:
    page.goto(f"{BASE_URL}/")
    page.evaluate("localStorage.setItem('elite:tour:seen', 'true'); localStorage.removeItem('elite:cart')")
    page.reload()
    expect(page.get_by_role("heading", name=re.compile("Elite Intel"))).to_be_attached()


def test_hero_shows_the_mark(page: Page):
    open_home(page)
    # WebGL draws the 3D mark; without it the SVG mark stands in. Either way the hero has the logo.
    expect(page.locator(".xp-hero__object canvas, .xp-hero__object svg").first).to_be_attached(timeout=10000)
    expect(page.get_by_role("link", name="Hacer un pedido").first).to_be_visible()
    no_horizontal_scroll(page)
    shot(page, "experience-hero")


def test_buy_from_the_card_fan(page: Page):
    open_home(page)
    first_add = page.get_by_role("button", name=re.compile(r"^Agregar .+ al carrito$")).first
    first_add.scroll_into_view_if_needed()
    expect(first_add).to_be_visible(timeout=10000)
    name = first_add.get_attribute("aria-label").removeprefix("Agregar ").removesuffix(" al carrito")
    first_add.click()
    expect(page.get_by_role("link", name="Carrito (1)")).to_be_visible()
    page.get_by_role("link", name="Carrito (1)").click()
    expect(page).to_have_url(f"{BASE_URL}/carrito")
    expect(page.get_by_text(name)).to_be_visible()


def test_every_section_readable_without_motion(browser):
    context = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce", locale="es-CO")
    page = context.new_page()
    page.goto(f"{BASE_URL}/")
    page.evaluate("localStorage.setItem('elite:tour:seen', 'true')")
    page.reload()
    # No preloader, no hidden-by-animation content: the reveal copy and every service are visible.
    expect(page.locator(".preloader")).to_have_count(0)
    for heading in [
        "Tu pedido llega al mostrador antes que tú.",
        "Tu celular, recargado sin hacer fila.",
        "Sube el archivo. Recoge la hoja.",
        "El mostrador, en tu bolsillo.",
        "Pides. Preparamos. Recoges.",
    ]:
        target = page.get_by_role("heading", name=heading)
        target.scroll_into_view_if_needed()
        expect(target).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    context.close()
