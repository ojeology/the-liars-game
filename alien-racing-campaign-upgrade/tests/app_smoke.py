"""Smoke test of the real built app: cinematic -> campaign hub -> start Race 1."""
import pathlib, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "dist" / "index.html").as_uri()
OUT = ROOT / "deliverables" / "screenshots"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_selector("text=TAP TO BEGIN", timeout=30000)
    pg.get_by_text("TAP TO BEGIN").click()
    time.sleep(1.2)
    pg.get_by_label("Skip introduction").click()
    pg.wait_for_selector(".hub", timeout=20000)
    time.sleep(1.2)
    pg.screenshot(path=str(OUT / "app_01_hub_fresh.jpg"), type="jpeg", quality=88)
    cards = pg.locator(".race-card")
    first = cards.nth(0)
    print("PASS" if ("First Contact" in first.inner_text() and "NEXT" in first.inner_text() and first.get_attribute("data-state") == "ready") else "FAIL",
          "fresh hub: Race 1 is NEXT and ready")
    print("PASS" if pg.locator(".race-card[data-state='locked']").count() == 5 else "FAIL", "fresh hub: the other five races are locked")
    pg.locator(".start-race").click()
    pg.wait_for_selector("canvas", timeout=20000)
    time.sleep(4.2)
    pg.screenshot(path=str(OUT / "app_02_race1_started.jpg"), type="jpeg", quality=88)
    print("PASS" if pg.locator("canvas").count() > 0 and not errs else "FAIL", "Race 1 launches with no JavaScript errors", errs[:2])
    b.close()
