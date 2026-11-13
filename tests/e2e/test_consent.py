"""Cookie consent dialog and the recargas deep link, as a first-time visitor sees them."""

import re

import pytest
from playwright.sync_api import Browser, Page, expect

from conftest import BASE_URL, skip_first_visit


@pytest.fixture(params=[(390, 844), (1366, 800)], ids=["phone", "desktop"])
def fresh(browser: Browser, request):
    """A brand new visitor: no stored consent, intro not seen. Deliberately no skip_first_visit."""
    width, height = request.param
    context = browser.new_context(viewport={"width": width, "height": height}, locale="es-CO")
    page = context.new_page()
    yield page
    context.close()


def dialog(page: Page):
    return page.get_by_role("dialog", name="Tu privacidad")


def test_dialog_opens_on_first_visit_and_remembers_the_choice(fresh: Page):
    fresh.goto(f"{BASE_URL}/tienda")
    expect(dialog(fresh)).to_be_visible()
    expect(dialog(fresh)).to_have_attribute("aria-modal", "true")
    # Focus moved inside; Escape does not dismiss a first-time choice.
    assert fresh.evaluate("document.querySelector('.consent__card').contains(document.activeElement)")
    fresh.keyboard.press("Escape")
    expect(dialog(fresh)).to_be_visible()

    dialog(fresh).get_by_role("button", name="Solo necesarias").click()
    expect(dialog(fresh)).to_have_count(0)
    stored = fresh.evaluate("JSON.parse(localStorage.getItem('elite:consent'))")
    assert stored["version"] == 1 and stored["functional"] is False

    fresh.reload()
    fresh.get_by_role("heading", name=re.compile("tienda|papelería", re.I)).first.wait_for()
    expect(dialog(fresh)).to_have_count(0)


def test_reopen_from_footer_shows_both_switches(fresh: Page):
    fresh.goto(f"{BASE_URL}/tienda")
    dialog(fresh).get_by_role("button", name="Aceptar todas").click()
    expect(dialog(fresh)).to_have_count(0)

    fresh.get_by_role("button", name="Preferencias de cookies").click()
    expect(dialog(fresh)).to_be_visible()
    dialog(fresh).get_by_role("button", name="Preferencias", exact=True).click()
    necessary = dialog(fresh).get_by_role("switch", name="Cookies necesarias")
    functional = dialog(fresh).get_by_role("switch", name="Cookies funcionales")
    expect(necessary).to_be_disabled()
    expect(functional).to_have_attribute("aria-checked", "true")
    functional.click()
    expect(functional).to_have_attribute("aria-checked", "false")
    dialog(fresh).get_by_role("button", name="Guardar preferencias").click()
    expect(dialog(fresh)).to_have_count(0)
    assert fresh.evaluate("JSON.parse(localStorage.getItem('elite:consent')).functional") is False

    # A reopened dialog can be dismissed with Escape.
    fresh.get_by_role("button", name="Preferencias de cookies").click()
    expect(dialog(fresh)).to_be_visible()
    fresh.keyboard.press("Escape")
    expect(dialog(fresh)).to_have_count(0)


def test_declining_functional_keeps_the_tour_out_of_storage(fresh: Page):
    fresh.goto(f"{BASE_URL}/tienda")
    dialog(fresh).get_by_role("button", name="Solo necesarias").click()
    fresh.evaluate("localStorage.setItem('elite:tour:seen', 'true')")
    fresh.get_by_role("button", name="Preferencias de cookies").click()
    dialog(fresh).get_by_role("button", name="Preferencias", exact=True).click()
    dialog(fresh).get_by_role("button", name="Guardar preferencias").click()
    assert fresh.evaluate("localStorage.getItem('elite:tour:seen')") is None


def test_signature_links_to_github(fresh: Page):
    fresh.goto(f"{BASE_URL}/tienda")
    link = dialog(fresh).get_by_role("link", name="Macreat")
    expect(link).to_be_visible()
    expect(link).to_have_attribute("href", "https://github.com/Macreat")
    expect(link).to_have_attribute("target", "_blank")
    expect(link).to_have_attribute("rel", "noopener noreferrer")
    assert fresh.evaluate("document.querySelector('.consent__sign img').complete")
    assert fresh.evaluate("document.querySelector('.consent__sign img').naturalWidth") > 0


def test_policy_page_lists_every_key(fresh: Page):
    fresh.goto(f"{BASE_URL}/cookies")
    dialog(fresh).get_by_role("link", name="Política de cookies").click()
    expect(dialog(fresh)).to_have_count(0)
    expect(fresh.get_by_role("heading", name="Política de cookies", level=1)).to_be_visible()
    for key in ["elite:cart", "elite:consent", "elite:tour:seen", "elite:amounts:hidden", "elite:intro:seen"]:
        expect(fresh.locator("code", has_text=key).first).to_be_visible()


def test_home_waits_for_the_intro(fresh: Page):
    fresh.goto(f"{BASE_URL}/")
    expect(dialog(fresh)).to_be_visible(timeout=8000)
    # The intro (when it exists) is gone by the time the dialog shows.
    assert fresh.locator(".intro").count() == 0 or not fresh.locator(".intro").first.is_visible()


def test_returning_visitor_is_not_interrupted(browser: Browser):
    context = browser.new_context(viewport={"width": 390, "height": 844}, locale="es-CO")
    skip_first_visit(context)
    page = context.new_page()
    page.goto(f"{BASE_URL}/tienda")
    page.get_by_role("heading", name=re.compile("tienda|papelería", re.I)).first.wait_for()
    expect(dialog(page)).to_have_count(0)
    context.close()


def test_recargas_deep_link_lands_on_the_number_step(page: Page):
    page.goto(f"{BASE_URL}/recargas?operador=movistar")
    expect(page.get_by_role("heading", name="Número a recargar")).to_be_visible()
    # Going back keeps Movistar chosen.
    page.get_by_role("button", name="Atrás").click()
    expect(page.get_by_role("button", name="Movistar")).to_have_class(re.compile("operator-tile--selected"))


def test_recargas_unknown_operator_stays_on_the_operator_step(page: Page):
    page.goto(f"{BASE_URL}/recargas?operador=nadie")
    expect(page.get_by_role("heading", name="Elige el operador")).to_be_visible()
    expect(page.locator(".operator-tile--selected")).to_have_count(0)
    expect(page.get_by_role("button", name="Continuar")).to_be_disabled()


def test_impresiones_offers_whatsapp_only_when_a_number_is_set(page: Page):
    page.route(
        "**/api/v1/store/contact",
        lambda route: route.fulfill(json={"whatsapp": "573001234567"}),
    )
    page.goto(f"{BASE_URL}/impresiones")
    link = page.get_by_role("link", name="Enviar por WhatsApp")
    expect(link).to_be_visible()
    expect(link).to_have_attribute("href", re.compile(r"^https://wa\.me/573001234567\?text=Hola%2C"))
    expect(link).to_have_attribute("target", "_blank")
    expect(link).to_have_attribute("rel", "noopener noreferrer")
    expect(page.get_by_text("¿Prefieres WhatsApp? Envíanos el archivo y lo dejamos listo.")).to_be_visible()


def test_impresiones_hides_whatsapp_without_a_number(page: Page):
    page.route("**/api/v1/store/contact", lambda route: route.fulfill(json={"whatsapp": None}))
    page.goto(f"{BASE_URL}/impresiones")
    expect(page.get_by_role("heading", name="Imprime tus documentos")).to_be_visible()
    expect(page.get_by_role("link", name="Enviar por WhatsApp")).to_have_count(0)
