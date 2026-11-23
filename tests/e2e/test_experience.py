"""The immersive home: buying from it, and staying usable without motion."""

import re

import pytest
from playwright.sync_api import Page, expect

from conftest import BASE_URL, no_horizontal_scroll, shot, skip_first_visit

SIZES = [pytest.param((390, 844), id="phone"), pytest.param((1366, 800), id="desktop")]


def watched_page(browser, size, *, first_visit=False, reduced=False):
    """A page in its own context that reports browser errors; `first_visit` keeps the intro and the consent dialog."""
    context = browser.new_context(
        viewport={"width": size[0], "height": size[1]},
        locale="es-CO",
        reduced_motion="reduce" if reduced else "no-preference",
    )
    if not first_visit:
        skip_first_visit(context)
    page = context.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: msg.type == "error" and "ERR_NETWORK_CHANGED" not in msg.text and errors.append(msg.text))
    page.errors = errors
    return context, page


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


def test_home_shows_only_the_six_product_groups(page: Page):
    open_home(page)
    grid = page.locator(".xp-prods__grid")
    grid.scroll_into_view_if_needed()
    expect(grid.locator(".xp-prod")).to_have_count(6)
    for name in ["Bolígrafos", "Resmas de papel", "Sobres de manila", "Accesorios para celular", "Tecnología", "Regalos y tarjetas"]:
        expect(grid.get_by_text(name, exact=True)).to_be_visible()
    grid.get_by_role("link", name=re.compile("Sobres de manila")).click()
    expect(page).to_have_url(re.compile(r"/tienda\?q=sobre"))
    expect(page.get_by_text("Sobre Manila Carta")).to_be_visible(timeout=8000)


def test_recarga_casa_conocenos_and_location(page: Page):
    open_home(page)
    casa = page.get_by_role("heading", name=re.compile("Recarga sin salir de casa"))
    casa.scroll_into_view_if_needed()
    expect(casa).to_be_visible()
    expect(page.get_by_role("link", name=re.compile("Conoce todos nuestros servicios Bemóvil"))).to_be_visible()
    about = page.get_by_role("heading", name=re.compile("Una papelería de barrio"))
    about.scroll_into_view_if_needed()
    expect(about).to_be_visible()
    location = page.locator("#ubicacion")
    location.scroll_into_view_if_needed()
    expect(location.get_by_text("Lunes a viernes, 8:00 a. m. a 6:00 p. m. · Sábados y festivos, 8:00 a. m. a 3:00 p. m.")).to_be_visible()
    expect(location.get_by_text("Cra 32 # 10-48, Barrio La Aurora, Pasto, Nariño")).to_be_visible()
    directions = location.get_by_role("link", name=re.compile("Cómo llegar"))
    assert "google.com/maps/dir" in directions.get_attribute("href")
    no_horizontal_scroll(page)


@pytest.mark.parametrize("size", SIZES)
def test_conocenos_photo_opens_the_virtual_tour(browser, size):
    context, page = watched_page(browser, size)
    open_home(page)
    about = page.locator("#conocenos")
    about.scroll_into_view_if_needed()
    # The real shop: the photo with its spots and the portrait of who attends.
    expect(about.locator("img[src*='/conocenos/tienda']")).to_be_visible()
    expect(about.get_by_text("Vitrina")).to_be_visible()
    expect(about.locator("img[src*='/conocenos/personal']")).to_be_visible()
    about.get_by_role("link", name=re.compile("recorrido virtual")).click()
    expect(page).to_have_url(re.compile(r"/conocenos$"))

    # The walk is downloaded first, then the scroll drives it: silent, from the street to the counter.
    expect(page.locator(".tour-loading")).to_have_count(0, timeout=60000)
    video = page.locator(".tour-video")
    assert video.evaluate("v => v.muted") is True
    expect(page.locator(".tour-caption.is-active")).to_contain_text("Barrio La Aurora")
    walk = page.locator(".tour-walk")
    end = walk.evaluate("w => w.getBoundingClientRect().top + scrollY + w.offsetHeight - innerHeight")
    page.evaluate(f"window.scrollTo(0, {end})")
    expect(page.locator(".tour-caption.is-active")).to_contain_text("Te atendemos", timeout=10000)
    page.wait_for_function("() => { const v = document.querySelector('.tour-video'); return v.duration - v.currentTime < 0.3; }", timeout=10000)

    # Then the person in the last frame introduces herself.
    meet = page.locator(".tour-meet")
    meet.scroll_into_view_if_needed()
    expect(meet.get_by_text("Conoce a quien te atiende")).to_be_visible()
    expect(meet.locator(".tour-meet__photo")).to_be_visible()
    expect(meet.get_by_role("link", name=re.compile("Cómo llegar"))).to_be_visible()
    no_horizontal_scroll(page)
    assert page.errors == []
    context.close()


def test_conocenos_without_motion_is_a_plain_video(browser):
    context, page = watched_page(browser, (390, 844), reduced=True)
    page.goto(f"{BASE_URL}/conocenos")
    video = page.locator(".tour-still__video")
    expect(video).to_be_visible()
    assert video.evaluate("v => v.muted && v.controls") is True
    expect(page.locator(".tour-walk")).to_have_count(0)
    expect(page.get_by_text("Conoce a quien te atiende")).to_be_visible()
    assert page.errors == []
    context.close()


def test_every_section_readable_without_motion(browser):
    context = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce", locale="es-CO")
    page = context.new_page()
    page.goto(f"{BASE_URL}/")
    page.evaluate("localStorage.setItem('elite:tour:seen', 'true')")
    page.reload()
    # No intro, no hidden-by-animation content: the reveal copy and every service are visible.
    expect(page.locator(".intro")).to_have_count(0)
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


@pytest.mark.parametrize("size", SIZES)
def test_intro_plays_once_and_can_be_skipped(browser, size):
    context, page = watched_page(browser, size, first_visit=True)
    page.goto(f"{BASE_URL}/")
    intro = page.locator(".intro")
    expect(intro).to_be_visible()
    page.get_by_role("button", name="Saltar intro").click()
    expect(intro).to_have_count(0, timeout=5000)
    expect(page.get_by_role("heading", name=re.compile("Elite Intel"))).to_be_attached()
    # Seen for this session: it does not come back.
    page.reload()
    expect(page.get_by_role("heading", name=re.compile("Elite Intel"))).to_be_attached()
    page.wait_for_timeout(600)
    expect(intro).to_have_count(0)
    context.close()
    assert not page.errors, f"browser errors: {page.errors}"


def test_intro_skips_with_escape(browser):
    context, page = watched_page(browser, (1366, 800), first_visit=True)
    page.goto(f"{BASE_URL}/")
    expect(page.locator(".intro")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".intro")).to_have_count(0, timeout=5000)
    context.close()


def test_operator_dial_opens_recargas_on_the_chosen_operator(page: Page):
    open_home(page)
    movistar = page.get_by_role("radio", name="Movistar")
    movistar.scroll_into_view_if_needed()
    movistar.click()
    expect(movistar).to_have_attribute("aria-checked", "true")
    expect(page.get_by_role("radio", name="Claro")).to_have_attribute("aria-checked", "false")
    cta = page.get_by_role("link", name="Recargar con Movistar")
    expect(cta).to_be_visible()
    cta.click()
    expect(page).to_have_url(f"{BASE_URL}/recargas?operador=movistar", timeout=8000)


def test_printer_scene_opens_impresiones(page: Page):
    open_home(page)
    cta = page.get_by_role("link", name="Subir un archivo")
    cta.scroll_into_view_if_needed()
    cta.click()
    expect(page).to_have_url(f"{BASE_URL}/impresiones", timeout=8000)


def test_stationery_scene_opens_the_shop(page: Page):
    open_home(page)
    cta = page.get_by_role("link", name="Ver la papelería")
    cta.scroll_into_view_if_needed()
    cta.click()
    expect(page).to_have_url(f"{BASE_URL}/tienda", timeout=8000)


@pytest.mark.parametrize("size", SIZES)
def test_service_ctas_work_without_motion(browser, size):
    context, page = watched_page(browser, size, reduced=True)
    page.goto(f"{BASE_URL}/")
    page.evaluate("localStorage.setItem('elite:tour:seen', 'true')")
    page.reload()
    expect(page.locator(".intro")).to_have_count(0)

    # Recargas: the list picks the operator and the CTA goes straight to the flow.
    wom = page.get_by_role("radio", name="WOM")
    wom.scroll_into_view_if_needed()
    expect(wom).to_be_visible()
    wom.click()
    expect(wom).to_have_attribute("aria-checked", "true")
    expect(page.get_by_role("link", name="Recargar con WOM")).to_be_visible()

    # The scenes are in their finished state: printed text drawn, three items in the bag.
    printed = page.locator(".xp-printed-line").first
    printed.scroll_into_view_if_needed()
    assert page.evaluate("(el) => getComputedStyle(el).strokeDashoffset", printed.element_handle()) in ("0px", "0")
    assert page.locator(".xp-bag__count").text_content() == "3"
    assert page.evaluate("document.documentElement.scrollWidth") <= size[0]

    page.get_by_role("link", name="Recargar con WOM").click()
    expect(page).to_have_url(f"{BASE_URL}/recargas?operador=wom", timeout=5000)
    for link, url in [("Subir un archivo", "/impresiones"), ("Ver la papelería", "/tienda")]:
        page.goto(f"{BASE_URL}/")
        target = page.get_by_role("link", name=link)
        target.scroll_into_view_if_needed()
        target.click()
        expect(page).to_have_url(f"{BASE_URL}{url}", timeout=5000)
    context.close()
    assert not page.errors, f"browser errors: {page.errors}"


def test_no_horizontal_scroll_at_390_through_the_whole_home(browser):
    context, page = watched_page(browser, (390, 844))
    page.goto(f"{BASE_URL}/")
    page.evaluate("localStorage.setItem('elite:tour:seen', 'true')")
    page.reload()
    expect(page.get_by_role("heading", name=re.compile("Elite Intel"))).to_be_attached()
    height = page.evaluate("document.documentElement.scrollHeight")
    for y in range(0, height, 700):
        page.evaluate(f"window.scrollTo(0, {y})")
        page.wait_for_timeout(60)
        assert page.evaluate("document.documentElement.scrollWidth") <= 390, f"horizontal scroll at y={y}"
    context.close()
    assert not page.errors, f"browser errors: {page.errors}"
