"""
ALIEN RACING - Milestone 3 browser acceptance test.
Drives the REAL RaceView/GameWorld in Chromium via tests/campaignHarness.tsx:
red-gate Pulse Mine + Marcus physical deployment, universal AI deployment,
button-free drift strips + automatic corner drift, Double Strike (ahead/behind/
no-target/AI), boss deployment preserved, mobile HUD without a DRIFT button.
Usage: python3 tests/milestone3_browser_test.py   (needs dist/index.html built)
"""
import http.server, functools, json, os, pathlib, re, subprocess, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "deliverables" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)
PG = pathlib.Path("/tmp/pgtest3"); PG.mkdir(exist_ok=True)
bundle = subprocess.run([
    "npx", "esbuild", "tests/campaignHarness.tsx", "--bundle", "--format=iife", "--jsx=automatic",
    "--outfile=/tmp/pgtest3/harness.js", "--log-level=warning",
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

def make_save():
    races = {f"race{i}": {"stars": 3, "completed": True, "bestTimeMs": 80000, "bestPosition": 1, "firstClear": True, "podiumRewarded": False, "thirdStarRewarded": False} for i in range(1, 6)}
    return {"version": 1, "techParts": 77, "styleTokens": 0,
            "upgrades": {"engine": 0, "energy": 0, "shield": 0, "recovery": 0},
            "cosmetics": {"owned": ["paint-magenta", "outfit-vanguard", "trail-cyan"],
                          "equipped": {"paint": "paint-magenta", "outfit": "outfit-vanguard", "trail": "trail-cyan"}},
            "characters": ["hero"], "selectedCharacter": "hero", "races": races,
            "bossDefeated": False, "stageCompleted": False}

SAVE_JSON = json.dumps(make_save())

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.add_init_script(f"try{{localStorage.setItem('{KEY}', {json.dumps(SAVE_JSON)})}}catch(e){{}}")
    page.goto(URL + "?race=race5")
    page.wait_for_function("window.__w !== null && window.__w !== undefined", timeout=60000)
    page.wait_for_timeout(600)

    def ev(expr):
        return page.evaluate(expr)

    starts = ev("window.__worldStarts || 0")
    report("Race starts exactly once (no duplicate world)", starts == 1, f"worldStarts={starts}")
    hud0 = ev("window.__w.getHud()")
    report("Beginner collection unlocked (5 powers incl Double Strike pool)", hud0.get("beginnerUnlocked") is True)

    # --- HUD: no DRIFT button anywhere
    drift_buttons = ev("""(() => { const btns = [...document.querySelectorAll('button')];
        return btns.filter(b => (b.textContent || '').trim().toUpperCase() === 'DRIFT' || (b.getAttribute('aria-label') || '').toLowerCase() === 'drift').length; })()""")
    report("No DRIFT button exists in the HUD", drift_buttons == 0, f"driftButtons={drift_buttons}")

    # --- reach racing phase, instrument rocket launches
    ev("""() => { const w = window.__w, h = window.__harness;
        let f = 0; while (w.getHud().phase !== 'racing' && f < 1200) { h.step(10, () => h.autoInput()); f += 10; }
        window.__rockets = [];
        const orig = w.fireRocket.bind(w);
        w.fireRocket = (o, from, t, n) => { window.__rockets.push({ o, t: t ? 'set' : 'none', n }); return orig(o, from, t, n); };
        w.powerGates.gates.forEach(g => { g.cooldownRemaining = 0; g.inside.clear(); });
    }""")
    phase = ev("window.__w.getHud().phase")
    report("Racing phase reached", phase == "racing", str(phase))

    # --- RED GATE beta: Marcus collects a Pulse Mine by driving through it
    ev("""() => { const w = window.__w;
        window.__laneFollow = (lat) => () => {
          const st = w.physics.state;
          const j = (w.kartIndex + 14) % w.track.count;
          const p = w.track.points[j];
          const tx = p.x + w.track.rightX[j] * lat, tz = p.z + w.track.rightZ[j] * lat;
          let e = Math.atan2(tx - st.x, tz - st.z) - st.heading;
          while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
          return { steer: Math.max(-1, Math.min(1, -e * 3.4)), brake: false };
        };
        w.powerGates.gates.forEach(g => { g.cooldownRemaining = 0; g.inside.clear(); });
        w.playerPowerUps.held = null;
        window.__harness.placePlayer(184, 6.3, 20);
    }""")
    got = ev("""() => { const w = window.__w, h = window.__harness;
        for (let c = 0; c < 40; c++) {
          h.step(6, window.__laneFollow(6.3));
          if (w.getHud().heldPowerUp) break;
        }
        return w.getHud().heldPowerUp; }""")
    report("Marcus collects Pulse Mine from the RED gate (beta)", got == "pulseMine", str(got))

    # --- Marcus physically deploys it: jump-out, plant, jump back in
    ev("""() => { const w = window.__w, h = window.__harness;
        window.__dep = { minesBefore: w.stats.minesPlanted, act: w.activatePowerUp(),
          deployingAtStart: w.getHud().deployingMine, maxHip: 0, planted: false, minSpeed: 999, propSeen: false, frames: 0 };
        const d = window.__dep;
        while (w.getHud().deployingMine && d.frames < 300) {
          h.step(3, () => ({ steer: 0, brake: false }));
          d.frames += 3;
          const hip = w.kart.driver ? w.kart.driver.hipFromSeat : 0;
          if (hip > d.maxHip) d.maxHip = hip;
          if (w.heroHandMineProp.visible) d.propSeen = true;
          if (w.stats.minesPlanted > d.minesBefore) d.planted = true;
          const sp = w.physics.state.forwardSpeed;
          if (sp > 1 && sp < d.minSpeed) d.minSpeed = sp;
          if (hip > 1.1 && w.playerDeploy && w.playerDeploy.t > 0.28) { h.drawNow(); break; }
        }
    }""")
    page.screenshot(path=str(OUT / "m3-player-deploy.png"))
    dep = ev("""() => { const w = window.__w, h = window.__harness; const d = window.__dep;
        while (w.getHud().deployingMine && d.frames < 300) {
          h.step(3, () => ({ steer: 0, brake: false }));
          d.frames += 3;
          const hip = w.kart.driver ? w.kart.driver.hipFromSeat : 0;
          if (hip > d.maxHip) d.maxHip = hip;
          if (w.heroHandMineProp.visible) d.propSeen = true;
          if (w.stats.minesPlanted > d.minesBefore) d.planted = true;
          const sp = w.physics.state.forwardSpeed;
          if (sp > 1 && sp < d.minSpeed) d.minSpeed = sp;
        }
        return { act: d.act, deployingAtStart: d.deployingAtStart, maxHip: +d.maxHip.toFixed(2), planted: d.planted, minSpeed: Math.round(d.minSpeed), propSeen: d.propSeen, frames: d.frames }; }""")
    report("Marcus jump-out deployment: leaves seat, plants mine, hands mine visible",
           dep["act"] is True and dep["deployingAtStart"] and dep["maxHip"] > 1.0 and dep["planted"] and dep["propSeen"], json.dumps(dep))
    report("Kart keeps rolling during deployment (never stops)", dep["minSpeed"] > 4, str(dep["minSpeed"]))

    # --- Drift strip approach screenshot + automatic drift through the hairpin
    ev("window.__harness.placePlayer(384, 0, 24)")
    ev("window.__harness.step(10, () => window.__laneFollow(0)())")
    ev("window.__harness.drawNow()")
    page.screenshot(path=str(OUT / "m3-drift-strip.png"))
    drift = ev("""() => { const w = window.__w, h = window.__harness;
        w.powerGates.gates.forEach(g => { g.cooldownRemaining = 0; });
        h.placePlayer(398, 0, 36);
        let onStrip = false, drifted = false, maxMeter = 0, boosted = false;
        for (let c = 0; c < 60; c++) {
          h.step(6, () => h.autoInput());
          const hud = w.getHud();
          onStrip = onStrip || hud.onDriftStrip;
          drifted = drifted || hud.drifting;
          maxMeter = Math.max(maxMeter, hud.nitroMeter);
          if (hud.nitroState === 'active') boosted = true;
          if (drifted && boosted) break;
        }
        return { onStrip, drifted, maxMeter: +maxMeter.toFixed(2), boosted }; }""")
    report("Blue strip charges meter; kart drifts the corner automatically",
           drift["onStrip"] and drift["drifted"] and drift["maxMeter"] > 0.05, json.dumps(drift))
    straight = ev("""() => { const w = window.__w, h = window.__harness;
        h.placePlayer(30, 0, 36);
        let drifted = false;
        for (let c = 0; c < 20; c++) { h.step(6, () => h.autoInput()); if (w.getHud().drifting) drifted = true; }
        return drifted; }""")
    report("No drifting on the start straight", straight is False)

    # --- DOUBLE STRIKE ahead: weapon sequence, two rockets, auto-drive, smooth return
    dsAhead = ev("""() => { const w = window.__w, h = window.__harness;
        const e0 = w.opponentField.entries[0];
        window.__rockets.length = 0;
        w.opponentField.entries.forEach(e => { e.racer.shieldRemaining = 0; });
        w.rival.shieldRemaining = 0;
        const hitsBefore = w.stats.doubleStrikeHits;
        h.placePlayer(e0.racer.index - 9, e0.racer.lateral, 30);
        w.playerPowerUps.held = 'doubleStrike';
        const act = w.activatePowerUp();
        let targetId = null, minSpeed = 999, activeSeen = false, frames = 0, shotDone = false;
        while (w.getHud().doubleStrikeActive && frames < 400) {
          h.step(3, () => ({ steer: 0, brake: false }));
          frames += 3;
          activeSeen = true;
          if (w.playerStrike) targetId = w.playerStrike.targetId;
          const sp = w.physics.state.forwardSpeed;
          if (sp > 1 && sp < minSpeed) minSpeed = sp;
          const mine = window.__rockets.filter(r => r.o === 'player').length;
          if (!shotDone && mine >= 1) { h.drawNow(); shotDone = true; }
        }
        return { act, targetId, minSpeed: Math.round(minSpeed), activeSeen,
                 playerRockets: window.__rockets.filter(r => r.o === 'player').length, frames,
                 hits: w.stats.doubleStrikeHits - hitsBefore }; }""")
    page.screenshot(path=str(OUT / "m3-double-strike.png"))
    report("Double Strike vs rival ahead: locks on (nearest ahead), fires two rockets, kart keeps moving",
           dsAhead["act"] is True and isinstance(dsAhead["targetId"], str) and dsAhead["playerRockets"] == 2 and dsAhead["minSpeed"] > 6 and dsAhead["hits"] >= 1,
           json.dumps(dsAhead))

    # --- DOUBLE STRIKE behind: valid nearby rival behind is engaged
    dsBehind = ev("""() => { const w = window.__w, h = window.__harness;
        const e0 = w.opponentField.entries[0];
        window.__rockets.length = 0;
        // isolate the behind-target case: everyone else half a lap away
        const n = w.track.count;
        w.opponentField.entries.forEach((e, i) => { if (i !== 0) { e.racer.s = ((e0.racer.index + 450) % n + n) % n; e.racer.lateral = 0; e.racer.applyState(); } });
        h.placePlayer(e0.racer.index + 9, e0.racer.lateral, 30);
        w.playerPowerUps.held = 'doubleStrike';
        const act = w.activatePowerUp();
        let targetId = null, behind = false, frames = 0;
        while (w.getHud().doubleStrikeActive && frames < 400) {
          h.step(3, () => ({ steer: 0, brake: false }));
          frames += 3;
          if (w.playerStrike && targetId === null) {
            targetId = w.playerStrike.targetId;
            const ts = targetId === 'boss' ? w.rival.state : w.opponentField.entries[Number(targetId.split('-')[1])].racer.state;
            const st = w.physics.state;
            behind = w.relativeOffsets(w.kartIndex, st.x, st.z, ts.x, ts.z).along < -2;
          }
        }
        return { act, targetId, behind, playerRockets: window.__rockets.filter(r => r.o === 'player').length }; }""")
    report("Double Strike vs rival BEHIND: engages the chaser with two rockets",
           dsBehind["act"] is True and dsBehind.get("behind") is True and dsBehind["playerRockets"] == 2, json.dumps(dsBehind))

    # --- DOUBLE STRIKE with no target: refuses, slot kept
    dsNone = ev("""() => { const w = window.__w, h = window.__harness;
        const n = w.track.count;
        const pi = w.kartIndex;
        w.opponentField.entries.forEach(e => { e.racer.s = ((pi + 450) % n + n) % n; e.racer.lateral = 0; e.racer.applyState(); });
        w.playerPowerUps.held = 'doubleStrike';
        const act = w.activatePowerUp();
        return { act, held: w.playerPowerUps.held }; }""")
    report("Double Strike refuses without a valid target (slot kept, nothing fired)",
           dsNone["act"] is False and dsNone["held"] == "doubleStrike", json.dumps(dsNone))
    ev("window.__w.playerPowerUps.held = null")

    # --- UNIVERSAL AI deployment: every opponent physically plants a mine
    uni = ev("""() => { const w = window.__w, h = window.__harness;
        const kinds = w.opponentField.entries.map(e => e.spec.vehicle);
        // stage opp-0 on a calm straight with the player trailing, for the screenshot
        const e0 = w.opponentField.entries[0];
        e0.racer.s = 60; e0.racer.lateral = 0; e0.racer.applyState();
        h.placePlayer(53, 0, 14);
        e0.racer.strikeElapsed = -1; e0.racer.mineDeployT = -1;
        w.startAiMineDeploy('opp-0', e0.racer);
        let shot = false;
        for (let c = 0; c < 30 && !shot; c++) {
          h.step(2, window.__laneFollow(0));
          const m0 = w.opponentModels[0];
          const hip0 = m0 && m0.driver ? m0.driver.hipFromSeat : 0;
          if (hip0 > 1.2) { h.drawNow(); shot = true; }
        }
        const before = w.opponentField.entries.map(e => e.racer.deploysCompleted);
        const maxHip = w.opponentField.entries.map(() => 0);
        const started = w.opponentField.entries.map((e, i) => { if (e.racer.isDeployingMine) return true; e.racer.strikeElapsed = -1; e.racer.mineDeployT = -1; return w.startAiMineDeploy(`opp-${i}`, e.racer); });
        for (let c = 0; c < 40; c++) {
          h.step(3, () => h.autoInput());
          w.opponentField.entries.forEach((e, i) => {
            const m = w.opponentModels[i];
            const hip = m && m.driver ? m.driver.hipFromSeat : 0;
            if (hip > maxHip[i]) maxHip[i] = hip;
          });
          if (!shot && maxHip[0] > 0.8) { h.drawNow(); shot = true; }
        }
        const done = w.opponentField.entries.map((e, i) => e.racer.deploysCompleted > before[i]);
        return { kinds, started, done, maxHip: maxHip.map(v => +v.toFixed(2)) }; }""")
    page.screenshot(path=str(OUT / "m3-ai-deploy.png"))
    report("Every AI opponent physically deploys (leaves seat, plants, returns)",
           all(uni["started"]) and all(uni["done"]) and all(v > 0.5 for v in uni["maxHip"]), json.dumps(uni))

    # --- AI DOUBLE STRIKE: brain fires at the player ahead, two rockets, own animation
    aiDs = ev("""() => { const w = window.__w, h = window.__harness;
        const e0 = w.opponentField.entries[0];
        window.__rockets.length = 0;
        e0.racer.heldPowerUp = 'doubleStrike';
        e0.racer.aiCooldown = 0;
        e0.racer.strikeElapsed = -1;
        e0.racer.mineDeployT = -1;
        h.placePlayer(e0.racer.index - 4, e0.racer.lateral, 38);
        let sawStrike = false, frames = 0;
        while (frames < 160) {
          h.step(6, () => h.autoInput());
          frames += 6;
          if (e0.racer.isStriking) { sawStrike = true; h.drawNow(); break; }
        }
        window.__aiDsSaw = sawStrike;
    }""")
    page.screenshot(path=str(OUT / "m3-ai-double-strike.png"))
    aiDs = ev("""() => { const w = window.__w, h = window.__harness;
        const e0 = w.opponentField.entries[0];
        let frames = 0;
        while (e0.racer.isStriking && frames < 400) { h.step(6, () => h.autoInput()); frames += 6; }
        return { sawStrike: window.__aiDsSaw, rockets: window.__rockets.filter(r => r.o === 'opp-0').length }; }""")
    report("AI opponent uses Double Strike with its own weapon sequence (2 rockets)",
           aiDs["sawStrike"] and aiDs["rockets"] == 2, json.dumps(aiDs))

    # --- Earth Shockwave still separate, hero-only, once per race
    sw = ev("""() => { const w = window.__w;
        w.playerStrike = null; w.playerDeploy = null;
        const a = w.activateShockwave(); const b = w.activateShockwave();
        return { a, b, used: w.stats.shockwavesUsed }; }""")
    report("Earth Shockwave unchanged: fires once, second use refused", sw["a"] is True and sw["b"] is False and sw["used"] == 1, json.dumps(sw))

    # --- Mobile viewport: HUD readable, slot in view, still no DRIFT button
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_timeout(400)
    ev("window.__harness.step(30, () => window.__harness.autoInput()); window.__harness.drawNow()")
    page.screenshot(path=str(OUT / "m3-mobile.png"))
    mob = ev("""(() => { const slot = document.querySelector('.powerup-slot');
        const r = slot ? slot.getBoundingClientRect() : null;
        const btns = [...document.querySelectorAll('button')].map(b => (b.textContent || '').trim().toUpperCase());
        return { inView: !!r && r.left >= 0 && r.top >= 0 && r.right <= 844 && r.bottom <= 390,
                 hasDrift: btns.includes('DRIFT'), slotW: r ? Math.round(r.width) : 0 }; })()""")
    report("Mobile 844x390: power-up slot visible, no DRIFT button", mob["inView"] and not mob["hasDrift"], json.dumps(mob))

    # =========================================================== BOSS RACE: approved animation preserved
    page.set_viewport_size({"width": 1280, "height": 720})
    page.add_init_script(f"try{{localStorage.setItem('{KEY}', {json.dumps(SAVE_JSON)})}}catch(e){{}}")
    page.goto(URL + "?race=race6")
    page.wait_for_function("window.__w !== null && window.__w !== undefined", timeout=60000)
    page.wait_for_timeout(500)
    ev("""() => { const w = window.__w, h = window.__harness;
        let f = 0; while (w.getHud().phase !== 'racing' && f < 1200) { h.step(10, () => h.autoInput()); f += 10; }
        window.__boss = { before: w.rival.deploysCompleted, maxHip: 0, started: false };
        const b = window.__boss;
        h.placePlayer(w.rival.index - 6, w.rival.lateral, 24);
        b.started = w.startRivalMineDeploy();
        for (let c = 0; c < 40; c++) {
          h.step(3, () => h.autoInput());
          const hip = w.rivalKart.driver ? w.rivalKart.driver.hipFromSeat : 0;
          if (hip > b.maxHip) b.maxHip = hip;
          if (hip > 1.3) { h.drawNow(); break; }
        }
    }""")
    page.screenshot(path=str(OUT / "m3-boss-deploy.png"))
    boss = ev("""() => { const w = window.__w, h = window.__harness; const b = window.__boss;
        for (let c = 0; c < 60 && w.rival.isDeployingMine; c++) {
          h.step(3, () => h.autoInput());
          const hip = w.rivalKart.driver ? w.rivalKart.driver.hipFromSeat : 0;
          if (hip > b.maxHip) b.maxHip = hip;
        }
        return { started: b.started, maxHip: +b.maxHip.toFixed(2), completed: w.rival.deploysCompleted > b.before }; }""")
    report("Robot Champion boss deployment preserved (jump-out, plant, return)",
           boss["started"] and boss["maxHip"] > 1.0 and boss["completed"], json.dumps(boss))

    report("Zero JS page errors in browser tests", len(errors) == 0, "; ".join(errors[:4]))
    browser.close()

print(f"\n{sum(results)}/{len(results)} checks passed")
sys.exit(0 if all(results) else 1)
