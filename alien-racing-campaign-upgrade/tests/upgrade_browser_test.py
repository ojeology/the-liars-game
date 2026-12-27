"""
ALIEN RACING - upgrade browser acceptance test.
Drives the REAL RaceView/GameWorld in Chromium via tests/campaignHarness.tsx:
duplicate-start guard, save migration, all-four collection+activation, AI
power-up use, Earth Shockwave once-per-race, assisted drift, ramp jumps.
Usage: python3 tests/upgrade_browser_test.py   (needs dist/index.html built)
"""
import http.server, functools, json, os, pathlib, re, subprocess, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "deliverables" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)
PG = pathlib.Path("/tmp/pgtest2"); PG.mkdir(exist_ok=True)
bundle = subprocess.run([
    "npx", "esbuild", "tests/campaignHarness.tsx", "--bundle", "--format=iife", "--jsx=automatic",
    "--outfile=/tmp/pgtest2/harness.js", "--log-level=warning",
    "--alias:three=./node_modules/three", "--alias:react=./node_modules/react", "--alias:react-dom=./node_modules/react-dom",
    "--define:process.env.NODE_ENV=\"production\"",
], cwd=str(ROOT), capture_output=True, text=True)
if bundle.returncode != 0:
    print("harness bundle failed:\n", bundle.stderr[-2000:]); sys.exit(1)
html = (ROOT / "dist" / "index.html").read_text()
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
    print(("PASS " if ok else "FAIL ") + name, detail if detail != "" else "")

# Legacy save: Race 1 completed, NO beginner flag -> must migrate on load.
LEGACY = {"version": 1, "techParts": 77, "styleTokens": 0,
          "upgrades": {"engine": 0, "energy": 0, "shield": 0, "recovery": 0},
          "cosmetics": {"owned": ["paint-magenta", "outfit-vanguard", "trail-cyan"],
                        "equipped": {"paint": "paint-magenta", "outfit": "outfit-vanguard", "trail": "trail-cyan"}},
          "characters": ["hero"], "selectedCharacter": "hero",
          "races": {"race1": {"stars": 1, "completed": True, "bestTimeMs": 80000, "bestPosition": 1, "firstClear": True, "podiumRewarded": False, "thirdStarRewarded": False}},
          "bossDefeated": False, "stageCompleted": False}

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.add_init_script(f"try{{localStorage.setItem('{KEY}', {json.dumps(json.dumps(LEGACY))})}}catch(e){{}}")
    page.goto(URL + "?race=race2")
    page.wait_for_function("window.__w !== null && window.__w !== undefined", timeout=60000)
    page.wait_for_timeout(600)

    def ev(expr):
        return page.evaluate(expr)

    starts = ev("window.__worldStarts || 0")
    report("Race starts exactly once (no duplicate world)", starts == 1, f"worldStarts={starts}")
    hud = ev("window.__w.getHud()")
    report("Legacy save migrates: beginner four unlocked in live race", hud.get("beginnerUnlocked") is True, str(hud.get("beginnerUnlocked")))
    report("Earth Shockwave ready at race start (separate from slot)", hud.get("shockwaveReady") is True and hud.get("shockwaveUsed") is False)

    # --- collect a power-up through the real green gate, then activate it manually
    # (reach GO first: teleporting during the intro lets the kart coast away)
    ev("window.__harness.step(520, () => window.__harness.autoInput())")
    ev("window.__w.powerGates.gates.forEach(g => { g.cooldownRemaining = 0; g.inside.clear(); })")
    ev("window.__harness.placePlayer(124, 0, 20)")
    ev("window.__harness.step(300, () => ({ steer: 0, brake: false }))")  # straight through gate at 134
    st = ev("({phase: window.__w.getHud().phase, stats: window.__w.stats, held: window.__w.getHud().heldPowerUp})")
    report("Player collects an ordinary power-up from a green gate", st["stats"]["gateCollections"] >= 1, json.dumps(st))
    held_before = st["held"]
    act = ev("window.__w.activatePowerUp()")
    after = ev("({held: window.__w.getHud().heldPowerUp, stats: window.__w.stats})")
    report("Player manually activates the collected power-up", act is True and held_before in ("energyBlast", "pulseMine", "plasmaShield", "voltSurge", "doubleStrike") and after["held"] is None, f"held={held_before} act={act}")

    # --- Earth Shockwave: once per race only
    sw1 = ev("window.__w.activateShockwave()")
    sw2 = ev("window.__w.activateShockwave()")
    hud2 = ev("window.__w.getHud()")
    report("Earth Shockwave fires once and refuses a second use", sw1 is True and sw2 is False and hud2.get("shockwaveUsed") is True and hud2.get("shockwaveReady") is False)
    ev("window.__harness.drawNow()")
    page.screenshot(path=str(OUT / "upgrade-shockwave.png"))

    # --- AI opponents collect + use power-ups during a driven minute
    ev("for (let c = 0; c < 10; c++) { window.__harness.step(360, () => window.__harness.autoInput()); }")
    ai = ev("""(() => { const w = window.__w; const f = w.opponentField.entries.map(e => ({
        held: e.racer.heldPowerUp, shielded: e.racer.shielded, volt: e.racer.voltRemaining > 0 }));
        return { used: w.stats.aiPowerUpsUsed, field: f, phase: w.getHud().phase }; })()""")
    report("AI opponents use power-ups (situational brain fired)", ai["used"] >= 1, json.dumps(ai))
    page.screenshot(path=str(OUT / "upgrade-race2-ai.png"))

    # --- player-led automatic drift: no DRIFT button, but neutral steering must NOT drive the kart
    seen = ev("""(() => { const w = window.__w, t = w.track, wrap = (i) => ((i % t.count) + t.count) % t.count;
        const dOf = (i) => { let d = t.headings[wrap(i + 34)] - t.headings[wrap(i)];
          while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
        const sign = dOf(408) < 0 ? 1 : -1;
        // Neutral steering through the corner: no drift, no assist (the game does not play itself).
        window.__harness.placePlayer(408, 0, 34);
        let driftedOff = false, assistedOff = false;
        for (let c = 0; c < 40; c++) {
          window.__harness.step(6, () => ({ steer: 0, brake: false }));
          const h = w.getHud(); driftedOff = driftedOff || h.drifting; assistedOff = assistedOff || h.assistedDrift;
        }
        // Steering INTO the corner (still no drift button): drift + meter charge engage.
        window.__harness.placePlayer(408, 0, 34);
        let drifted = false, assisted = false, charged = false;
        for (let c = 0; c < 40; c++) {
          window.__harness.step(6, () => ({ steer: 0.8 * sign, brake: false }));
          const h = w.getHud(); drifted = drifted || h.drifting; assisted = assisted || h.assistedDrift; charged = charged || h.nitroMeter > 0.01;
          if (drifted && assisted && charged) break;
        }
        return { driftedOff, assistedOff, drifted, assisted, charged, speed: Math.round(w.getHud().speedKph) }; })()""")
    report("Player-led drift: neutral steering never auto-drifts; steering into the corner does",
           not seen["driftedOff"] and not seen["assistedOff"] and seen["drifted"] and seen["assisted"] and seen["charged"], json.dumps(seen))
    ev("window.__harness.drawNow()")
    page.screenshot(path=str(OUT / "upgrade-assisted-drift.png"))

    # --- ramp jump: place before ramp 1 (148) at speed and drive over it
    jump = ev("""(() => { const w = window.__w; window.__harness.placePlayer(138, 0, 38);
        let air = false, peak = 0, landed = false;
        for (let c = 0; c < 60; c++) {
          window.__harness.step(6, () => window.__harness.autoInput());
          const s = w.physics.state; peak = Math.max(peak, s.airHeight || 0);
          if (s.airborne) air = true; if (air && !s.airborne) landed = true;
          if (landed) break;
        }
        return { air, peak: +peak.toFixed(2), landed }; })()""")
    report("Ramp launches the kart airborne and it lands", jump["air"] and jump["peak"] > 0.4 and jump["landed"], json.dumps(jump))
    page.screenshot(path=str(OUT / "upgrade-ramp.png"))

    # --- duplicate finish guard: cross the line twice in race1, finish must fire once
    page.goto(URL + "?race=race1")
    page.wait_for_function("window.__w !== null && window.__w !== undefined", timeout=60000)
    page.wait_for_timeout(400)
    starts2 = ev("window.__worldStarts || 0")
    ev("window.__harness.step(520, () => window.__harness.autoInput())")  # reach GO in race1 first
    ev("window.__harness.placePlayer(880, 0, 30)")
    ev("for (let c = 0; c < 40; c++) { if (window.__w.getHud().phase === 'finished') break; window.__harness.step(30, () => window.__harness.autoInput()); }")
    mid = ev("({phase: window.__w.getHud().phase, lap: window.__w.getHud().lap})")
    # drive the second lap the same way (teleport near the line again is just debug positioning)
    if mid["phase"] != "finished":
        ev("window.__harness.placePlayer(880, 0, 30)")
        ev("for (let c = 0; c < 140; c++) { if (window.__w.getHud().phase === 'finished') break; window.__harness.step(30, () => window.__harness.autoInput()); }")  # full final lap by autopilot (budget generous post auto-drift)
    fin = ev("({phase: window.__w.getHud().phase, starts: window.__worldStarts})")
    ev("window.__harness.step(600, () => window.__harness.autoInput())")
    fin2 = ev("({phase: window.__w.getHud().phase, starts: window.__worldStarts})")
    report("Finish fires once; extra driving creates no second race", fin["phase"] == "finished" and fin2["phase"] == "finished" and fin2["starts"] == starts2 == 1, f"{fin} -> {fin2}")
    page.screenshot(path=str(OUT / "upgrade-finish.png"))
    report("No JavaScript errors during upgrade run", not errors, "; ".join(errors[:3]))
    browser.close()

print(f"\n================ UPGRADE BROWSER CHECKS: {sum(results)}/{len(results)} passed ================")
sys.exit(0 if all(results) else 1)
