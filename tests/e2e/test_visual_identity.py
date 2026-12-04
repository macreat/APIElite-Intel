"""specs/visual-identity: the Elite Intel design system in the commerce frontend."""

import pytest
from playwright.sync_api import Page, expect

from conftest import BASE_URL, shot, skip_first_visit

CUSTOMER_PAGES = ["/", "/recargas", "/impresiones", "/tienda", "/carrito", "/cuenta"]


def skip_tour(page: Page) -> None:
    page.goto(f"{BASE_URL}/")
    page.evaluate("localStorage.setItem('elite:tour:seen', 'true')")


def staff_login(page: Page) -> None:
    page.goto(f"{BASE_URL}/admin/login")
    page.get_by_label("Correo").fill("admin@elite.local")
    page.get_by_label("Contraseña").fill("admin1234")
    page.get_by_role("button", name="Entrar").click()
    expect(page.get_by_role("heading", name="Pedidos", exact=True)).to_be_visible()


def test_shared_brand_shell(page: Page):
    skip_tour(page)
    for path in CUSTOMER_PAGES:
        page.goto(f"{BASE_URL}{path}")
        expect(page.get_by_role("link", name="Elite Intel Tienda, inicio")).to_be_visible()
    staff_login(page)
    expect(page.get_by_role("link", name="Elite Intel Mostrador, inicio")).to_be_visible()
    expect(page.get_by_role("navigation", name="Mostrador").get_by_role("link", name="Pedidos")).to_be_visible()


def test_third_party_stand_in_stays_neutral(page: Page):
    page.goto(f"{BASE_URL}/sandbox/bimovil")
    expect(page.get_by_role("heading", name="Recargas")).to_be_visible()
    expect(page.locator(".brand")).to_have_count(0)
    expect(page.get_by_text("ELITE")).to_have_count(0)


def test_track_from_home(page: Page):
    skip_tour(page)
    page.goto(f"{BASE_URL}/")
    box = page.get_by_label("Código de seguimiento")
    box.fill("k7m4q")
    page.get_by_role("button", name="Ver pedido").click()
    expect(page.get_by_role("alert")).to_contain_text("6 letras y números")
    box.fill("k7m4qx")
    page.get_by_role("button", name="Ver pedido").click()
    expect(page).to_have_url(f"{BASE_URL}/pedido/K7M4QX")
    # This code does not exist: the page must say so. The browser logs the API's 404, which is expected here.
    expect(page.get_by_role("alert")).to_be_visible()
    page.errors[:] = [e for e in page.errors if "404" not in e]


def test_amounts_hidden_on_the_staff_console(page: Page):
    staff_login(page)
    sales = page.locator(".kpi", has_text="Ventas de hoy")
    expect(sales).to_contain_text("$")
    page.get_by_role("button", name="Ocultar montos").click()
    expect(sales.locator("strong")).to_have_text("••••••")
    expect(page.locator(".admin-table")).not_to_contain_text("$")
    shot(page, "console-amounts-hidden")
    page.reload()
    expect(page.get_by_role("button", name="Mostrar montos")).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".kpi", has_text="Ventas de hoy").locator("strong")).to_have_text("••••••")
    page.get_by_role("button", name="Mostrar montos").click()


@pytest.fixture
def phone(browser):
    context = browser.new_context(viewport={"width": 390, "height": 844}, locale="es-CO")
    skip_first_visit(context)
    yield context.new_page()
    context.close()


def test_bottom_navigation_on_phones(phone: Page):
    skip_tour(phone)
    phone.goto(f"{BASE_URL}/impresiones")
    tabs = phone.get_by_role("navigation", name="Secciones")
    expect(tabs).to_be_visible()
    expect(tabs.get_by_role("link", name="Imprimir")).to_have_class("active")
    expect(tabs.get_by_role("link")).to_have_count(6)
    tabs.get_by_role("link", name="Tienda").click()
    expect(phone).to_have_url(f"{BASE_URL}/tienda")


def test_no_horizontal_scroll_at_360(browser):
    context = browser.new_context(viewport={"width": 360, "height": 740}, locale="es-CO")
    skip_first_visit(context)
    page = context.new_page()
    skip_tour(page)
    for path in [*CUSTOMER_PAGES, "/pedido/K7M4QX", "/admin/login"]:
        page.goto(f"{BASE_URL}{path}")
        page.wait_for_load_state("networkidle")
        width = page.evaluate("document.documentElement.scrollWidth")
        assert width <= 360, f"{path} is {width}px wide at 360px"
    context.close()
