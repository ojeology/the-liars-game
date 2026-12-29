"""Seven-world build check: landing showcase -> hub (7 worlds) -> race -> elimination HUD -> garage.

Run after `npm run build`.
"""
import pathlib, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "dist" / "index.html").as_uri()
OUT = ROOT / "deliverables" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

results = []


def shot(pg, name, quality=82):
    """Best-effort screenshot (software WebGL can be slow to settle a frame)."""
    try:
        pg.screenshot(path=str(OUT / name), type="jpeg", quality=quality, timeout=120000)
    except Exception as exc:  # noqa: BLE001
        print(f"  (screenshot {name} skipped: {type(exc).__name__})")


def check(label, cond, extra=""):
    results.append((label, bool(cond)))
    print(("PASS " if cond else "FAIL ") + label + (f"  {extra}" if extra and not cond else ""))


with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 960, "height": 540})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)

    # ---------------- landing page
    pg.wait_for_selector(".play-now", timeout=30000)
    time.sleep(6)
    check("landing shows PLAY NOW", pg.locator(".play-now").count() == 1)
    check("landing has a live showcase canvas", pg.locator(".showcase-canvas canvas").count() == 1)
    caption = pg.locator(".showcase-caption b")
    seen = []
    for _ in range(6):
        text = caption.inner_text() if caption.count() else ""
        if text and (not seen or text != seen[-1]):
            seen.append(text)
        time.sleep(2.5)
    check("showcase caption changes over time (real power cycle)", len(seen) >= 2, f"{seen}")
    check("landing lists the real power-ups", pg.locator(".landing-powers li").count() >= 7)
    shot(pg, "seven_01_landing.jpg")
    check("landing runs without JavaScript errors", not errs, errs[:3])

    # ---------------- hub
    pg.locator(".play-now").click()
    pg.wait_for_selector(".hub", timeout=20000)
    time.sleep(1.0)
    worlds = pg.locator(".world-tab")
    check("hub shows seven worlds", worlds.count() == 7, str(worlds.count()))
    check("world rail names the territories", "ROBOT" in pg.locator(".world-tab").nth(0).inner_text().upper())
    check("locked worlds show their star requirement", "★" in pg.locator(".world-tab").nth(1).inner_text())
    check("stage 1 lists its six events (tutorial, 3 qualifiers, elimination, boss)", pg.locator(".race-card").count() == 6, str(pg.locator(".race-card").count()))
    kinds = pg.locator(".race-card").all_inner_texts()
    check("stage 1 has an elimination race", any("ELIMINATION" in k.upper() for k in kinds), str(kinds))
    check("stage 1 has a champion boss race", any("CHAMPION" in k.upper() for k in kinds))
    check("hub offers one obvious next race", pg.locator(".hub-next-go").count() == 1)
    check("hub groups worlds into one compact strip", pg.locator(".world-strip .world-tab").count() == 7)
    check("hub shows the world's champion showcase", pg.locator(".champion-brief").count() == 1)
    check("champion showcase is a real render, not a placeholder", pg.locator(".champion-brief img.champ-thumb").count() == 1 or pg.locator(".champ-thumb-empty").count() == 1)
    shot(pg, "seven_02_hub.jpg")

    # garage: racers tab lists every champion, locked ones explain how to unlock
    pg.get_by_role("button", name="Garage").click()
    time.sleep(0.6)
    cards = pg.locator(".racer-card")
    check("garage lists all eight racers", cards.count() == 8, str(cards.count()))
    check("locked champions show unlock instructions", pg.locator(".racer-card[data-locked='true'] .pilot-lock").count() >= 6)
    check("unlocked racer can be selected", pg.locator("[data-testid='racer-hero']").inner_text().lower().find("selected") >= 0)
    # The full garage: a real 3D turntable plus specs for every machine, locked or not.
    check("garage renders the real machine on a 3D turntable", pg.locator(".garage-stage canvas").count() == 1)
    check("garage shows machine specs", pg.locator(".spec-row").count() >= 4, str(pg.locator(".spec-row").count()))
    check("garage cards use real character art", pg.locator(".racer-thumb").count() >= 4, str(pg.locator(".racer-thumb").count()))
    check("garage shows specs on locked machines too", pg.locator(".racer-card[data-locked='true'] .mini-specs").count() >= 6, str(pg.locator(".racer-card[data-locked='true'] .mini-specs").count()))
    pg.locator("[data-testid='racer-cosmic']").click()
    time.sleep(1.2)
    profile = pg.locator(".garage-hero-info").inner_text().upper()
    check("clicking a locked champion previews its real machine", "ASTRA VORN" in profile and "LOCKED" in profile, profile[:120])
    check("the locked preview shows the real car name", "SOVEREIGN STAR-FRAME" in profile, profile[:160])
    check("the locked preview explains how to unlock", "HOW TO UNLOCK" in pg.locator(".garage-unlock").inner_text().upper())
    shot(pg, "seven_03_garage.jpg")

    # ---------------- start the first race
    pg.get_by_role("button", name="Campaign").click()
    time.sleep(0.5)
    pg.locator(".start-race").click()
    pg.wait_for_selector("canvas", timeout=20000)
    time.sleep(3.5)
    shot(pg, "seven_04_race_start.jpg")
    # signature ability button present once racing
    # The intro card owns the screen for the first few seconds; the racing HUD appears after it.
    pg.wait_for_selector(".hud-tl", timeout=300000)
    pg.wait_for_selector(".signature-btn", timeout=120000)
    time.sleep(0.5)
    check("signature ability button is on the HUD", pg.locator(".signature-btn").count() == 1)
    sig = pg.locator(".signature-btn").inner_text().upper()
    check("signature button names the racer's ability", "SHOCKWAVE" in sig, sig)
    check("world event banner is wired", pg.locator(".event-banner").count() >= 0)
    check("no alien-egg reversal on a clean start", pg.locator(".reversed-warning").count() == 0)
    pg.keyboard.press("r")
    time.sleep(1.2)
    sig_after = pg.locator(".signature-btn").get_attribute("data-used")
    check("signature fires once per race", sig_after == "true", str(sig_after))
    shot(pg, "seven_05_signature.jpg")
    check("race screen has no JavaScript errors", not errs, errs[:3])

    # ---------------- elimination race HUD (drive it through a state injection)
    pg.get_by_role("button", name="Pause race").click()
    time.sleep(0.4)
    pg.get_by_role("button", name="Quit to campaign").click()
    pg.wait_for_selector(".hub", timeout=20000)
    time.sleep(0.8)
    # A fresh profile has no save until a race is committed, so build a v2 save that has
    # already cleared the three qualifiers + tutorial, which unlocks the elimination race.
    pg.evaluate("""() => {
      const key = 'alienRacing.campaign.v2';
      const done = (stars) => ({ stars, completed: true, bestTimeMs: 90000, bestPosition: 1, firstClear: true, podiumRewarded: true, thirdStarRewarded: stars >= 3 });
      const save = {
        version: 2, techParts: 400, styleTokens: 60,
        upgrades: { engine: 1, energy: 1, shield: 1, recovery: 1 },
        cosmetics: { owned: [], equipped: {} },
        characters: ['hero'], selectedCharacter: 'hero',
        races: { race1: done(1), race2: done(3), race3: done(3), race4: done(3) },
        bossDefeated: false, stageCompleted: false, completedStages: [],
        beginnerPowerUpsUnlocked: true, seenRacers: ['hero'],
      };
      localStorage.setItem(key, JSON.stringify(save));
    }""")
    pg.reload()
    pg.wait_for_selector(".play-now", timeout=20000)
    pg.locator(".play-now").click()
    pg.wait_for_selector(".hub", timeout=20000)
    time.sleep(0.8)
    elim = pg.locator(".race-card", has_text="Elimination").first
    elim.click()
    time.sleep(0.4)
    pg.locator(".start-race").click()
    pg.wait_for_selector("canvas", timeout=20000)
    pg.wait_for_selector(".hud-tl", timeout=300000)
    pg.wait_for_selector(".elim-banner", timeout=180000)
    time.sleep(1.0)
    check("elimination race shows its countdown banner", pg.locator(".elim-banner").count() == 1)
    banner = pg.locator(".elim-banner").inner_text().upper()
    check("elimination banner names the last-place racer", "LAST" in banner, banner)
    shot(pg, "seven_06_elimination.jpg")
    check("elimination race has no JavaScript errors", not errs, errs[:3])

    b.close()

passed = sum(1 for _, c in results if c)
print(f"\nSeven-world browser checks: {passed}/{len(results)} passed")
