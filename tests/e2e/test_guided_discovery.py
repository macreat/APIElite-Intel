"""specs/guided-discovery: the immersive proposal and the storefront discovery tour."""

from pathlib import Path

from playwright.sync_api import Page, expect

from conftest import BASE_URL, no_horizontal_scroll, shot

DEMO = (Path(__file__).resolve().parents[2] / "docs" / "demo.html").as_uri()
JOURNEY = ["today", "customer", "cloud", "shop", "result"]


def active_scene(page: Page) -> str:
    return page.evaluate("document.querySelector('.scene.is-active').dataset.scene")


def test_demo_first_visit_shows_only_the_entry(page: Page):
    page.goto(DEMO)
    assert active_scene(page) == "entry"
    expect(page.locator("#btnStart")).to_be_visible()
    expect(page.locator(".dock")).to_be_hidden()
    expect(page.locator("#btnMap")).to_be_hidden()


def test_demo_can_be_finished_with_the_dock_alone_and_unlocks_the_map(page: Page):
    page.goto(DEMO)
    page.locator("#btnStart").click()
    visited: list[str] = []
    for _ in range(90):
        scene = active_scene(page)
        if not visited or visited[-1] != scene:
            visited.append(scene)
            shot(page, f"demo-{len(visited):02d}-{scene}")
            no_horizontal_scroll(page)
        if scene == "close" and page.locator("#dockNext").inner_text() == "Volver al mapa":
            break
        button = page.locator("#dockNext")
        if button.is_disabled():
            page.wait_for_timeout(300)
            continue
        button.click()
        page.wait_for_timeout(250)
    assert visited[: len(JOURNEY)] == JOURNEY
    assert "map" in visited and visited[-1] == "close"
    assert len(set(visited)) == 16, visited  # 5 scenes, the map, 9 stations and the close


def test_demo_top_up_is_played_by_hand(page: Page):
    page.goto(DEMO)
    page.locator("#btnStart").click()
    page.keyboard.press("Enter")  # the keyboard drives the dock too
    while active_scene(page) == "today":
        page.locator("#dockNext").click()
    page.wait_for_timeout(500)  # scene transition
    page.get_by_role("button", name="Movistar").click()
    page.fill("#num", "+57 310 987 6543")
    expect(page.locator("#numMsg")).to_have_text("Número válido")
    page.locator("#numNext").click()
    page.get_by_role("button", name="Paquete 30 días").click()
    page.locator('[data-pay="store"]').click()
    expect(page.locator("#btnToShop")).to_be_enabled(timeout=6000)
    page.locator("#dockNext").click()
    expect(page.locator("#fNum")).to_have_text("310 987 6543", timeout=6000)
    page.locator("#btnExec").click()
    page.locator("#btnDone").click()
    assert active_scene(page) == "result"
    expect(page.locator("#resultLede")).to_contain_text("310 987 6543")


def test_storefront_tour_skip_is_remembered(page: Page):
    page.goto(f"{BASE_URL}/")
    tour = page.get_by_role("dialog", name="Descubre cómo funciona")
    expect(tour).to_be_visible()
    tour.get_by_role("button", name="Saltar").click()
    expect(tour).to_be_hidden()
    page.reload()
    page.wait_for_load_state("networkidle")
    expect(tour).to_be_hidden()
    page.get_by_role("button", name="Descubre cómo funciona").click()
    expect(tour).to_be_visible()
