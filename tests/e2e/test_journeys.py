"""The three customer journeys, each closed by staff from the live console."""

import io
import re

from playwright.sync_api import Page, expect
from pypdf import PdfWriter

from conftest import BASE_URL, TRACKING_RE, no_horizontal_scroll, shot


def staff_login(page: Page) -> None:
    page.goto(f"{BASE_URL}/admin/login")
    page.fill("#email", "admin@elite.local")
    page.fill("#password", "admin1234")
    page.get_by_role("button", name="Entrar").click()
    expect(page.get_by_role("heading", name="Pedidos", exact=True)).to_be_visible()


def open_order_in_console(page: Page, tracking: str) -> None:
    row = page.locator("tr", has_text=tracking)
    expect(row).to_be_visible(timeout=5000)
    row.get_by_role("button", name="Ver").click()


def act(page: Page, label: str) -> None:
    page.get_by_role("button", name=label).click()


def test_topup_reaches_the_shop_and_the_operator_closes_it(page: Page):
    page.goto(f"{BASE_URL}/recargas")
    page.get_by_role("button", name="Claro").click()
    page.get_by_role("button", name="Continuar").click()
    # Typed key by key, the way a customer enters it, country code included.
    page.locator("#phone").press_sequentially("+57 300 123 4567")
    expect(page.locator("#phone")).to_have_value("300 123 4567")
    page.get_by_role("button", name="Continuar").click()
    page.get_by_role("button", name="Paquete", exact=True).click()
    # Below the $10.000 prepayment threshold, so it can be paid at the counter.
    page.get_by_role("button", name=re.compile(r"^1,4 GB por 6 días .*\$9\.000")).first.click()
    page.get_by_role("button", name="Continuar").click()
    # Pay at the counter: a transfer would wait for staff to confirm the money first.
    page.locator("label.pay-option", has_text="En la tienda").click()
    expect(page.get_by_role("radio", name=re.compile("En la tienda"))).to_be_checked()
    shot(page, "topup-confirm")
    no_horizontal_scroll(page)
    page.get_by_role("button", name="Confirmar recarga").click()

    expect(page.get_by_role("heading", name="Pedido confirmado")).to_be_visible()
    expect(page.locator("body")).to_contain_text("$9.000")
    tracking = page.get_by_test_id("tracking-code").inner_text()
    assert TRACKING_RE.fullmatch(tracking)
    shot(page, "topup-ticket")

    # The dry-run agent acknowledges on its own: the order is being prepared in the shop.
    page.goto(f"{BASE_URL}/pedido/{tracking}")
    expect(page.get_by_text("En preparación").first).to_be_visible(timeout=8000)

    staff_login(page)
    open_order_in_console(page, tracking)
    expect(page.locator(".drawer")).to_contain_text("300 123 4567")
    expect(page.locator(".drawer")).to_contain_text("1,4 GB por 6 días")
    shot(page, "topup-console")
    act(page, "Marcar como completada")
    expect(page.locator(".drawer")).to_contain_text("Completada")

    page.goto(f"{BASE_URL}/pedido/{tracking}")
    expect(page.get_by_text("Recarga exitosa.")).to_be_visible(timeout=5000)
    shot(page, "topup-tracking")


def _pdf(pages: int) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=612, height=792)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def test_print_job_is_priced_before_paying_and_delivered_with_the_code(page: Page):
    page.goto(f"{BASE_URL}/impresiones")
    # The print type is chosen before any file is sent.
    page.get_by_text("Normal", exact=True).click()
    page.set_input_files("input[type=file]", files=[
        {"name": "taller.pdf", "mimeType": "application/pdf", "buffer": _pdf(12)}])
    expect(page.get_by_text("12 páginas").first).to_be_visible(timeout=8000)
    page.get_by_label("Páginas").first.fill("1-10")
    page.get_by_role("button", name="Agregar una copia").first.click()
    expect(page.get_by_role("group", name="Copias").first).to_contain_text("2")
    expect(page.locator("body")).to_contain_text("$6.000", timeout=5000)
    page.get_by_label("Tu nombre").fill("Ana")
    page.get_by_label("Tu celular").fill("3001234567")
    shot(page, "print-quote")
    no_horizontal_scroll(page)
    page.get_by_role("button", name="Enviar a imprimir").click()

    expect(page.get_by_role("heading", name="Pedido confirmado")).to_be_visible()
    code = page.get_by_test_id("pickup-code").inner_text()
    assert code.isdigit() and len(code) == 4
    tracking = page.get_by_test_id("tracking-code").inner_text()
    shot(page, "print-ticket")

    staff_login(page)
    open_order_in_console(page, tracking)
    expect(page.locator(".drawer")).to_contain_text("taller.pdf")
    act(page, "Marcar lista para recoger")
    # The drawer stays open and offers the next step right away.
    page.locator(".drawer").get_by_label("Código de retiro").fill(code)
    act(page, "Marcar como entregada")
    shot(page, "print-delivered")
    expect(page.locator(".drawer")).to_contain_text("Entregada")

    page.goto(f"{BASE_URL}/pedido/{tracking}")
    expect(page.get_by_text("Entregada").first).to_be_visible(timeout=5000)


def test_catalog_order_for_pickup(page: Page):
    page.goto(f"{BASE_URL}/tienda")
    page.get_by_placeholder("Cuaderno, resma, marcador...").fill("cuaderno")
    first = page.locator(".product-card").first
    expect(first).to_be_visible(timeout=5000)
    first.click()
    act(page, "Agregar al carrito")
    page.goto(f"{BASE_URL}/carrito")
    page.get_by_label("Tu nombre").fill("Luis")
    page.get_by_label("Tu celular").fill("3109876543")
    shot(page, "cart")
    no_horizontal_scroll(page)
    act(page, "Confirmar pedido")
    expect(page.get_by_role("heading", name="Pedido confirmado")).to_be_visible()
    expect(page.get_by_test_id("pickup-code")).to_have_text(re.compile(r"^\d{4}$"))
    shot(page, "cart-ticket")
