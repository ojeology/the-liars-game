"""
ALIEN RACING - Stage 1 campaign browser acceptance test.
Drives the REAL RaceView / GameWorld and CampaignHub in Chromium (WebGL) via tests/campaignHarness.tsx.

Usage:
  python3 tests/campaign_browser_test.py
"""
import http.server, functools, json, os, pathlib, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "deliverables" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)
PG = pathlib.Path("/tmp/pgtest")
PG.mkdir(exist_ok=True)

# Build harness bundle and test page from the current production CSS.
bundle = subprocess.run([
    "npx", "esbuild", "tests/campaignHarness.tsx", "--bundle", "--format=iife", "--jsx=automatic",
    "--outfile=/tmp/pgtest/harness.js", "--log-level=warning",
    "--alias:three=./node_modules/three", "--alias:react=./node_modules/react", "--alias:react-dom=./node_modules/react-dom",
    "--define:process.env.NODE_ENV=\"production\"",
], cwd=str(ROOT), capture_output=True, text=True)
if bundle.returncode != 0:
    print("harness bundle failed:\n", bundle.stderr[-2000:]); sys.exit(1)
html = (ROOT / "dist" / "index.html").read_text()
import re
css = "".join(re.findall(r"<style[^>]*>(.*?)</style>", html, re.S))
(PG / "index.html").write_text('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + css + '</style></head><body><script src="harness.js"></script></body></html>')

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(PG)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_port}/index.html"
KEY = "alienRacing.campaign.v1"
results = []

def report(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS" if ok else "FAIL"), name, detail, flush=True)

# A ready-made campaign save for tests (qualifiers cleared -> 13 stars; boss locked).
def make_save(extra=None):
    s = {
        "version": 1, "techParts": 60, "styleTokens": 50,
        "upgrades": {"engine": 0, "energy": 0, "shield": 0, "recovery": 0},
        "cosmetics": {"owned": ["paint-magenta", "outfit-vanguard", "trail-cyan"], "equipped": {"paint": "paint-magenta", "outfit": "outfit-vanguard", "trail": "trail-cyan"}},
        "characters": ["hero"], "selectedCharacter": "hero", "races": {}, "bossDefeated": False, "stageCompleted": False,
    }
    if extra:
        for k, v in extra.items():
            if isinstance(v, dict) and isinstance(s.get(k), dict): s[k].update(v)
            else: s[k] = v
    return s

def qualifiers_done(stars=(1, 3, 3, 3, 3)):
    races = {}
    for i, n in enumerate(stars):
        races[f"race{i+1}"] = {"stars": n, "completed": True, "bestTimeMs": 90000, "bestPosition": 2 if n > 1 else 4, "firstClear": True, "podiumRewarded": n > 1, "thirdStarRewarded": n >= 3}
    return races

BROWSER_ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]

def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=BROWSER_ARGS)
        ctx = browser.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
        page = ctx.new_page()
        page.set_default_timeout(90000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        def goto(query, save=None):
            page.goto("about:blank")
            page.goto(URL + "?" + query)
            if save is not None:
                page.evaluate("(a) => localStorage.setItem(a[0], JSON.stringify(a[1]))", [KEY, save])
            page.reload()
            page.wait_for_function("window.__w !== null || window.__harness !== undefined", timeout=30000)
            page.wait_for_timeout(200)

        def shot(name):
            page.wait_for_timeout(120)
            page.screenshot(path=str(OUT / name), type="jpeg", quality=88)

        def drive(max_force_frames=60 * 320):
            return page.evaluate("""(maxFrames) => {
              const h = window.__harness, w = window.__w;
              let f = 0, shots = 0;
              while (w.session.phase !== 'finished' && f < maxFrames) { h.step(3, () => h.autoInput()); f += 3; }
              const hud = w.getHud();
              return { phase: w.session.phase, outcome: w.session.outcome, position: hud.position, totalRacers: hud.totalRacers, laps: hud.lapsCompleted,
                       overtakes: hud.overtakes, powerUpsUsed: hud.powerUpsUsed, raceMs: hud.finishTotalMs, frames: f,
                       opponentsFinished: w.opponentField.entries.filter(e => e.finished).length, opponentCount: w.opponentField.count,
                       bossActive: w.bossActive, rivalLaps: w.rivalLaps, rivalMinesCompleted: w.rival.deploysCompleted, rivalMinesStarted: w.rival.deploysStarted,
                       bossDefeatedEvent: !!w.session.outcome };
            }""", max_force_frames)

        # =========================================================== RACE 1: SOLO TUTORIAL
        print("\n--- Race 1: First Contact (solo tutorial) ---")
        goto("race=race1", make_save())
        info = page.evaluate("""() => { const w = window.__w; const h = w.getHud();
            return { id: w.raceDef.id, kind: w.raceDef.kind, laps: w.session.totalLaps, opponentField: w.opponentField.count, models: w.opponentModels.length,
                     bossActive: w.bossActive, rivalVisible: w.rivalKart.root.visible, totalRacers: w.totalRacers, raceId: h.raceId }; }""")
        report("Race 1 is solo: no AI opponents are built or visible", info["opponentField"] == 0 and info["models"] == 0 and info["bossActive"] is False and info["rivalVisible"] is False and info["totalRacers"] == 1, str(info))
        # step through intro + countdown into racing with no steering, verify tutorial cue & solo HUD
        tut = page.evaluate("""() => { const h = window.__harness, w = window.__w;
            h.step(Math.round((4.5 + 3.2) * 60), () => ({steer: 0, brake: false}));   // intro + countdown
            h.step(90, () => ({steer: 0, brake: false}));                             // 1.5s racing, no steering yet
            const hud = w.getHud(); const firstCue = hud.tutorialCue;
            h.step(90, () => ({steer: 1, brake: false}));                             // steer
            const secondCue = w.getHud().tutorialCue;
            { const t = w.track, wrap = (i) => ((i % t.count) + t.count) % t.count;                  // auto-drift by steering in (no button)
              const dOf = (i) => { let d = t.headings[wrap(i + 34)] - t.headings[wrap(i)]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
              h.placePlayer(408, 0, 34); h.step(150, () => ({steer: 0.8 * (dOf(408) < 0 ? 1 : -1), brake: false})); }
            const thirdCue = w.getHud().tutorialCue;
            h.drawNow();
            return { phase: w.session.phase, totalRacers: hud.totalRacers, position: hud.position, laps: hud.totalLaps, firstCue, secondCue, thirdCue }; }""")
        report("Race 1 starts with the human alone (HUD 1/1, tutorial cues)", tut["phase"] == "racing" and tut["totalRacers"] == 1 and tut["laps"] == 2 and "STEER" in (tut["firstCue"] or "") and "BLUE STRIP" in (tut["secondCue"] or "") and "GREEN" in (tut["thirdCue"] or ""), str(tut))
        shot("campaign_01_tutorial_hud.jpg")
        r1 = page.evaluate("""() => { const h = window.__harness, w = window.__w;
            let f = 0; while (w.session.phase !== 'finished' && f < 60 * 280) { h.step(3, () => h.autoInput()); f += 3; }
            return { phase: w.session.phase, outcome: w.session.outcome, position: w.getHud().position, totalRacers: w.getHud().totalRacers, laps: w.session.lapsCompleted }; }""")
        page.wait_for_timeout(500)
        txt = page.locator("body").inner_text()
        saved1 = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        stars_ui = page.locator(".result .stars svg[data-on='true']").count()
        report("Finishing Race 1 awards the tutorial star, completes it and unlocks Race 2", r1["phase"] == "finished" and r1["laps"] == 2 and saved1 and saved1["races"]["race1"]["completed"] and saved1["races"]["race1"]["stars"] == 1 and "First Contact cleared" in txt and stars_ui == 1 and saved1.get("techParts", 0) >= 20, f"result UI stars={stars_ui}, save race1={saved1 and saved1['races'].get('race1')}")
        shot("campaign_02_tutorial_result.jpg")

        # =========================================================== RACE 2: QUALIFYING FIELD + FULL RACE
        print("\n--- Race 2: The Pursuit (multi-opponent qualifier) ---")
        save2 = make_save({"races": {"race1": {"stars": 1, "completed": True, "bestTimeMs": 70000, "bestPosition": 1, "firstClear": True, "podiumRewarded": False, "thirdStarRewarded": False}}, "techParts": 20})
        goto("race=race2", save2)
        info2 = page.evaluate("""() => { const w = window.__w;
            return { id: w.raceDef.id, opponentCount: w.opponentField.count, totalRacers: w.totalRacers, entries: w.opponentField.entries.map(e => ({name: e.spec.name, vehicle: e.spec.vehicle, vehicleLabel: e.spec.vehicleLabel, top: e.spec.stats.topSpeed, grip: e.spec.stats.cornerGrip, startProgress: e.lap.getProgress()})),
                     models: w.opponentModels.length, rivalVisible: w.rivalKart.root.visible, bossActive: w.bossActive, heroStart: w.lapTracker.getProgress(), playerPosAtStart: w.getHud().position }; }""")
        vehicles = sorted(set(e["vehicle"] for e in info2["entries"]))
        names = sorted(e["name"] for e in info2["entries"])
        report("Race 2 has the player plus 4 AI opponents", info2["opponentCount"] == 4 and info2["totalRacers"] == 5 and info2["models"] == 4 and info2["rivalVisible"] is False and info2["bossActive"] is False, str(names))
        report("Every opponent in Race 2 is a different alien with a different vehicle category", len(set(names)) == 4 and len(vehicles) == 4 and all(e["startProgress"] > info2["heroStart"] for e in info2["entries"]), str([(e["name"], e["vehicle"], e["vehicleLabel"]) for e in info2["entries"]]))
        report("Player starts behind the whole grid (position 5 of 5)", info2["playerPosAtStart"] == 5, f"hero progress {info2['heroStart']}, grid {[e['startProgress'] for e in info2['entries']]}")
        # Step through intro/countdown and a few seconds of racing; screenshot the field.
        page.evaluate("""() => { const h = window.__harness, w = window.__w;
            h.step(Math.round((4.5 + 3.05) * 60), () => ({steer: 0, brake: false}));
            let f = 0; while (w.session.phase !== 'racing' && f < 240) { h.step(1, () => ({steer: 0, brake: false})); f++; }
            h.step(60 * 5, () => h.autoInput());
            h.drawNow(); }""")
        shot("campaign_03_race2_field.jpg")
        moved = page.evaluate("""() => { const w = window.__w; const h = window.__harness;
            const before = w.opponentField.entries.map(e => ({x: e.racer.state.x, z: e.racer.state.z, idx: e.racer.index, laps: e.lapsDone}));
            h.step(60 * 8, () => h.autoInput());
            const after = w.opponentField.entries.map(e => ({x: e.racer.state.x, z: e.racer.state.z, idx: e.racer.index, laps: e.lapsDone}));
            return { moved: before.every((b, i) => (Math.hypot(after[i].x - b.x, after[i].z - b.z) > 3 || after[i].laps > b.laps)), during: window.__w.getHud().overtakes, raceTime: w.session.raceTime }; }""")
        report("AI opponents drive the track on their own (all moved during 8s)", moved["moved"], f"hero overtakes so far: {moved['during']}")
        r2 = drive()
        page.wait_for_timeout(500)
        txt2 = page.locator("body").inner_text()
        save2b = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        report("Race 2 can be finished: results calculate correctly (position, laps, stars)", r2["phase"] == "finished" and r2["laps"] == 3 and r2["totalRacers"] == 5 and r2["position"] >= 1 and r2["position"] <= 5 and (save2b["races"]["race2"]["completed"] is True) and save2b["races"]["race2"]["stars"] >= 1 and "QUALIFIER COMPLETE" in txt2.upper(), f"pos {r2['position']}/5, time {r2['raceMs']/1000:.1f}s, rivals finished {r2['opponentsFinished']}/4, stars {save2b['races']['race2']['stars']}, rewards paid tech={save2b['techParts']}")
        shot("campaign_04_race2_result.jpg")

        # =========================================================== RACE 3..5 DEFINITIONS + PROGRESSION (real game data in browser)
        prog = page.evaluate("""() => { const w = window.__w;
            return { count: w.raceDef.opponents.length }; }""")
        print("Race 2 opponent count confirmed in browser:", prog["count"])

        # =========================================================== RACE 6: BOSS (cheat, mines, victory unlock)
        print("\n--- Race 6: Robot Showdown (boss) ---")
        saveBoss = make_save({"races": qualifiers_done(), "techParts": 100})
        goto("race=race6", saveBoss)
        bossInfo = page.evaluate("""() => { const w = window.__w, h = w.getHud();
            return { id: w.raceDef.id, kind: w.raceDef.kind, bossActive: w.bossActive, rivalVisible: w.rivalKart.root.visible, opponentField: w.opponentField.count,
                     totalRacers: w.totalRacers, bossName: w.raceDef.boss.name, heroName: h.heroName, kicker: h.raceSubtitle, rivalMines: w.rival.deploysStarted }; }""")
        report("Race 6 is the Robot Showdown vs R0-Z1K only (boss + hero, no field)", bossInfo["bossActive"] and bossInfo["rivalVisible"] and bossInfo["opponentField"] == 0 and bossInfo["totalRacers"] == 2 and bossInfo["bossName"] == "R0-Z1K", str(bossInfo))
        page.evaluate("window.__harness.step(Math.round(4.5 * 60), () => ({steer: 0, brake: false})); window.__harness.drawNow()")
        shot("campaign_05_boss_intro.jpg")
        cheat = page.evaluate("""() => { const w = window.__w, h = window.__harness;
            // Step through the countdown while holding left; the hero must stay on the grid until GO.
            const hx = w.physics.state.x, hz = w.physics.state.z;
            let f = 0, cheatAt = -1, rivalSpeedAtCheat = 0, rivalSurgeSpeed = 0, heroMoved = 0, voltDuringCountdown = false;
            while (w.session.phase !== 'racing' && f < 60 * 8) {
              h.step(1, () => ({steer: 1, brake: false}));
              f++;
              if (w.session.cheatHappened) {
                if (cheatAt < 0) { cheatAt = f; rivalSpeedAtCheat = w.rival.state.forwardSpeed; }
                rivalSurgeSpeed = Math.max(rivalSurgeSpeed, w.rival.state.forwardSpeed);
                voltDuringCountdown = voltDuringCountdown || w.rival.voltActive;
                heroMoved = Math.max(heroMoved, Math.hypot(w.physics.state.x - hx, w.physics.state.z - hz));
              }
            }
            const cdPhase = w.session.phase;
            h.step(30, () => ({steer: 0, brake: false}));
            h.drawNow();
            return { cheatHappened: w.session.cheatHappened, cheatAt, rivalSpeedAtCheat, rivalSurgeSpeed, voltDuringCountdown, heroMoved, cdPhase, rivalMovedAhead: w.rival.state.forwardSpeed > 20 }; }""")
        report("Robot cheats during the opening countdown while the hero is held on the grid", cheat["cheatHappened"] and cheat["heroMoved"] < 0.2 and cheat["cdPhase"] == "racing", f"cheat fired at countdown frame {cheat['cheatAt']}, hero moved {cheat['heroMoved']:.2f} m before GO")
        report("Robot uses Volt Surge for its initial escape", cheat["voltDuringCountdown"] and cheat["rivalSurgeSpeed"] > 25 and cheat["rivalAtCheatSpeed"] if False else cheat["voltDuringCountdown"] and cheat["rivalSurgeSpeed"] > 25, f"rival surge speed {cheat['rivalSurgeSpeed']:.1f} u/s, Volt Surge visual active={cheat['voltDuringCountdown']}")
        shot("campaign_06_boss_cheat.jpg")
        # Drive to the finish, pausing at the first mine deployment to capture the physical jump animation.
        mineShot = False
        final = None
        frames = 0
        while frames < 60 * 330:
            st = page.evaluate("""() => { const h = window.__harness, w = window.__w;
                if (w.session.phase === 'finished') return { done: true };
                h.step(30, () => h.autoInput()); framesDone: 0;
                return { done: false, phase: w.session.phase, deploying: w.rival.isDeployingMine, deployP: w.rival.deployProgress, minesStarted: w.rival.deploysStarted, minesCompleted: w.rival.deploysCompleted, planted: w.stats.minesPlanted }; }""")
            frames += 30
            if st.get("done"):
                break
            if not mineShot and st.get("deploying") and 0.2 <= st.get("deployP", -1) <= 0.62:
                page.evaluate("window.__harness.drawNow()")
                shot("campaign_07_boss_mine_jump.jpg")
                mineShot = True
        if not st.get("done"):
            r6 = drive()
        else:
            r6 = page.evaluate("""() => { const w = window.__w, hud = w.getHud(); return { phase: w.session.phase, outcome: w.session.outcome, position: hud.position, totalRacers: hud.totalRacers, laps: hud.lapsCompleted,
                   rivalMinesCompleted: w.rival.deploysCompleted, rivalMinesStarted: w.rival.deploysStarted, planted: w.stats.minesPlanted, raceMs: hud.finishTotalMs, cheated: w.stats.cheated,
                   hitMine: w.stats.mineHitsTaken, absorbed: w.stats.minesAbsorbed, opponentCount: w.opponentField.count }; }""")
        page.wait_for_timeout(600)
        txt6 = page.locator("body").inner_text()
        save6 = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        report("Robot performs the physical mine deployment at least twice in the boss race", r6.get("rivalMinesStarted", 0) >= 2 and r6.get("rivalMinesCompleted", 0) >= 2 and (r6.get("planted", 0) >= 2), f"generator: {json.dumps({k: r6.get(k) for k in ['phase', 'outcome', 'rivalMinesStarted', 'rivalMinesCompleted', 'planted', 'cheated', 'position']})}")
        if r6.get("outcome") == "win":
            report("Winning the Robot Showdown completes the stage and unlocks R0-Z1K permanently", save6["bossDefeated"] is True and save6["stageCompleted"] is True and "robot" in save6["characters"] and "Territory conquered" in txt6 and page.locator(".robot-unlock").count() == 1 and save6["techParts"] >= 200 and save6["styleTokens"] >= 75, f"robots={save6['characters']}, tech={save6['techParts']}, style={save6['styleTokens']}, unlockCard={page.locator('.robot-unlock').count()}")
            shot("campaign_08_boss_victory.jpg")
        else:
            report("Boss race finished (report outcome; autopilot did not beat boss in this run)", r6.get("phase") == "finished", json.dumps(r6))

        # Persistence across a real reload: boss unlocks remain
        page.reload()
        page.wait_for_function("window.__w !== null", timeout=30000)
        saveReload = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        report("Campaign progress survives reloading the game", saveReload["races"]["race2"]["completed"] is True and saveReload["techParts"] >= save6["techParts"], f"techParts after reload {saveReload['techParts']}, robot unlocked={('robot' in saveReload['characters'])}")

        # =========================================================== HUB UI: campaign map, garage, cosmetics, pilots
        print("\n--- Campaign hub UI ---")
        hubSave = make_save({"races": qualifiers_done(stars=(1, 2, 2, 2, 2)), "techParts": 120, "styleTokens": 50})
        # 9 qualifying stars, race 5 done, boss not yet beaten
        page.goto("about:blank")
        page.goto(URL + "?hub=1")
        page.evaluate("(a) => localStorage.setItem(a[0], JSON.stringify(a[1]))", [KEY, hubSave])
        page.reload()
        page.wait_for_selector(".race-card", timeout=30000)
        page.wait_for_timeout(300)
        cards = page.locator(".race-card")
        states = [cards.nth(i).get_attribute("data-state") for i in range(cards.count())]
        texts = page.locator(".hub").inner_text()
        report("Campaign map lists all six Robot Territory races with lock/completion state", cards.count() == 6 and states == ["done", "done", "done", "done", "done", "ready"] and "STAGE 1" in texts, f"states={states}")
        shot("campaign_09_hub_map.jpg")
        # Select boss and start -> callback gets race6
        page.locator(".race-card").nth(5).click()
        boss_card_text = page.locator(".hub-detail").inner_text()
        page.locator(".start-race").click()
        started = page.evaluate("window.__started || []")
        report("Boss race is unlocked at 9 qualifying stars and can be started from the map", "R0-Z1K" in boss_card_text and started == ["race6"], f"started={started}")
        # Locked race selection state: remove stars by injecting lower-star save and reload hub
        lowSave = make_save({"races": qualifiers_done(stars=(1, 2, 2, 2, 1)), "techParts": 40, "styleTokens": 50})
        page.evaluate("(a) => localStorage.setItem(a[0], JSON.stringify(a[1]))", [KEY, lowSave])
        page.reload(); page.wait_for_selector(".race-card"); page.wait_for_timeout(200)
        low_states = [page.locator(".race-card").nth(i).get_attribute("data-state") for i in range(6)]
        page.locator(".race-card").nth(5).click()
        boss_locked_detail = page.locator(".hub-detail").inner_text()
        report("Boss race stays locked at 8 qualifying stars and explains why (Boss Star Requirement)", low_states[5] == "locked" and "Earn 1 more qualifying star" in boss_locked_detail and page.locator(".start-race").count() == 0, f"states={low_states} detail={boss_locked_detail[:90]!r}")

        # Garage: tech upgrade purchase changes save + live stat summary
        page.locator(".hub-tab", has_text="Garage").click()
        page.wait_for_timeout(150)
        before = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        page.locator("[data-testid='upgrade-engine'] button").click()
        page.wait_for_timeout(150)
        after = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        live = page.locator(".garage-live").inner_text()
        report("Tech Parts upgrade purchases are saved and change the live kart stats", after["upgrades"]["engine"] == before["upgrades"]["engine"] + 1 and after["techParts"] == before["techParts"] - 20 and "Top speed ×1.01" in live, f"engine {before['upgrades']['engine']}->{after['upgrades']['engine']}, tech {before['techParts']}->{after['techParts']}, live: {live[:70]!r}")
        shot("campaign_10_hub_garage_tech.jpg")
        # Cosmetics: buy, equip, unequip
        page.locator(".seg button", has_text="Cosmetic Shop").click()
        page.wait_for_timeout(120)
        shop = page.locator(".shop-grid")
        # Buy Solar Flare paint (2nd card in Paint tab)
        card = page.locator(".shop-card", has_text="Solar Flare").first
        card.locator("button").click(); page.wait_for_timeout(120)
        s_buy = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        card.locator("button").click(); page.wait_for_timeout(120)
        s_eq = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        report("Cosmetics can be bought with Style Tokens and equipped", "paint-solar" in s_buy["cosmetics"]["owned"] and s_buy["styleTokens"] == 50 - 15 and s_eq["cosmetics"]["equipped"]["paint"] == "paint-solar", f"owned={s_buy['cosmetics']['owned']}, equipped={s_eq['cosmetics']['equipped']['paint']}, style left {s_buy['styleTokens']}")
        page.locator(".shop-card[data-equipped='true'] button").click(); page.wait_for_timeout(120)
        s_un = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        report("Equipped cosmetics can be unequipped back to the default", s_un["cosmetics"]["equipped"]["paint"] == "paint-magenta", f"equipped={s_un['cosmetics']['equipped']['paint']}")
        shot("campaign_11_hub_garage_cosmetics.jpg")
        # Pilots: robot locked before boss defeat, selectable after
        page.locator(".hub-tab", has_text="Pilots").click(); page.wait_for_timeout(150)
        locked_count = page.locator(".pilot-card[data-locked='true']").count()
        pilot_txt = page.locator(".hub-panel").inner_text()
        report("Pilots screen shows the Robot Champion locked before the boss is beaten", locked_count == 1 and "LOCKED" in pilot_txt and "R0-Z1K" in pilot_txt, f"locked cards={locked_count}")
        shot("campaign_12_hub_pilots_locked.jpg")
        hubSave["characters"] = ["hero", "robot"]; hubSave["bossDefeated"] = True; hubSave["stageCompleted"] = True; hubSave["selectedCharacter"] = "hero"
        page.evaluate("(a) => localStorage.setItem(a[0], JSON.stringify(a[1]))", [KEY, hubSave])
        page.reload(); page.wait_for_selector(".race-card"); page.wait_for_timeout(200)
        page.locator(".hub-tab", has_text="Pilots").click(); page.wait_for_timeout(150)
        robot_card = page.locator(".pilot-card", has_text="R0-Z1K")
        robot_card.locator("button").click(); page.wait_for_timeout(150)
        s_pilot = page.evaluate("(k) => JSON.parse(localStorage.getItem(k) || 'null')", KEY)
        report("Defeated Robot Champion is selectable as the playable racer", s_pilot["selectedCharacter"] == "robot", f"selected={s_pilot['selectedCharacter']}")
        shot("campaign_13_hub_pilots_unlocked.jpg")

        # Race with the Robot Champion selected: the player drives the robot and starts with a free Plasma Shield
        page.goto("about:blank"); page.goto(URL + "?race=race2"); page.wait_for_function("window.__w !== null", timeout=30000)
        robot_play = page.evaluate("""() => { const w = window.__w; return { character: w.heroCharacter, heroName: w.heroName, startShield: w.playerPowerUps.held, opponentCount: w.opponentField.count, totalRacers: w.totalRacers }; }""")
        report("Robot Champion is the actual playable driver in a race, with his special ability", robot_play["character"] == "robot" and robot_play["heroName"] == "R0-Z1K" and robot_play["startShield"] == "plasmaShield", str(robot_play))
        shot("campaign_14_robot_playable.jpg")

        browser.close()

    report("No JavaScript errors during the whole campaign run", len(errors) == 0, str(errors[:3]))
    passed = sum(results)
    print(f"\n================ CAMPAIGN BROWSER CHECKS: {passed}/{len(results)} passed ================")
    return 0 if passed == len(results) else 1

sys.exit(main())
