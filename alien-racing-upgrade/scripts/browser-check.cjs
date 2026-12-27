#!/usr/bin/env node
/**
 * Headless browser smoke test + screenshot capture for the Alien Racing web prototype.
 *
 * Setup (once):
 *   mkdir -p /tmp/pw && cd /tmp/pw && npm init -y && npm i playwright && npx playwright install chromium
 * Run from the project root:
 *   npm run build && NODE_PATH=/tmp/pw/node_modules node scripts/browser-check.cjs .shots
 *
 * Loads dist/index.html?debug=1 in Chromium with software WebGL, then drives the real build:
 * menu -> countdown -> racing -> drift -> nitro -> every track section -> finish -> restart -> menu.
 * Saves JPEG screenshots to the output folder and prints console/page errors and checks.
 * This validates rendering and UI flow in a desktop headless browser. It is NOT an Android device test.
 */
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const out = path.resolve(process.argv[2] || ".shots");
const file = "file://" + path.resolve(process.argv[3] || "dist/index.html") + "?debug=1";
fs.mkdirSync(out, { recursive: true });
const errors = [];
const notes = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const INSTALL_BOT = (useDrift) => {
  const g = window.__alienRacingDebug;
  const track = g.track, kart = g.kart, input = g.input;
  const N = track.samples.length;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const state = { mode: "bot" };
  window.__mode = (m) => { state.mode = m; };
  window.__stats = { maxMeter: 0, boosts: 0, boostSpeed: 0, driftSteps: 0, slipMax: 0, wasBoosting: false };
  Object.defineProperty(input, "state", {
    configurable: true,
    get: () => {
      if (g.race.state !== "racing" || state.mode !== "bot") {
        return state.mode === "drift" ? { steer: 0.6, drift: true, brake: false } : { steer: 0, drift: false, brake: false };
      }
      const idx = Math.max(0, kart.queryIndex);
      const look = track.samples[(idx + 16) % N].pos;
      const desired = Math.atan2(look.x - kart.position.x, look.z - kart.position.z);
      const err = wrap(desired - kart.yaw);
      const steer = clamp(-err * 2.4, -1, 1);
      const absTurn = Math.abs(wrap(track.yawAt((idx + 34) % N) - track.yawAt((idx + 6) % N)));
      const nearTurn = Math.abs(wrap(track.yawAt((idx + 22) % N) - track.yawAt((idx + 4) % N)));
      let brake = absTurn > 0.9 && kart.telemetry.speed > 24;
      let drift = false;
      if (useDrift && kart.telemetry.speed > 22 && kart.grounded) {
        const keep = kart.drifting && nearTurn > 0.35 && Math.abs(err) < 0.7;
        if (keep || (!kart.drifting && nearTurn > 0.6 && nearTurn < 2.0)) { drift = true; brake = false; }
      }
      if (kart.telemetry.nitroReady && !kart.drifting && absTurn < 0.3) input.pressNitro();
      // Closed-loop drift/nitro statistics, sampled once per simulation step.
      const st = window.__stats;
      const t = kart.telemetry;
      st.maxMeter = Math.max(st.maxMeter, kart.nitroMeter);
      if (t.boosting) st.boostSpeed = Math.max(st.boostSpeed, t.speed);
      if (t.boosting && !st.wasBoosting) st.boosts++;
      st.wasBoosting = t.boosting;
      if (t.drifting) {
        st.driftSteps++;
        st.slipMax = Math.max(st.slipMax, Math.abs(t.lateralSpeed));
      }
      return { steer, drift, brake };
    },
  });
};

/** Advance the simulation without rendering, then re-sync the chase camera. */
const FF = ({ seconds, ignoreState }) => {
  const g = window.__alienRacingDebug;
  const render = g.renderer.render;
  g.renderer.render = () => {};
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    if (!ignoreState && g.race.state !== "racing") break;
    g.update(1 / 60);
  }
  g.renderer.render = render;
  g.cameraRig.snap(g.kart, g.track, "chase");
  return g.race.state;
};

const FF_TO = (target) => {
  const g = window.__alienRacingDebug;
  const render = g.renderer.render;
  g.renderer.render = () => {};
  let guard = 0;
  let p = 0;
  for (; guard < 60 * 240; guard++) {
    if (g.race.state !== "racing") break;
    g.update(1 / 60);
    p = g.track.query(g.kart.position, g.kart.queryIndex).progress;
    if (p >= target && p < target + 0.08) break;
  }
  g.renderer.render = render;
  g.cameraRig.snap(g.kart, g.track, "chase");
  return p;
};

/** Fast-forward (no rendering) until a telemetry flag becomes true, e.g. the next nitro boost. */
const FF_UNTIL = ({ key, max }) => {
  const g = window.__alienRacingDebug;
  const render = g.renderer.render;
  g.renderer.render = () => {};
  let steps = 0;
  for (; steps < max; steps++) {
    if (g.race.state !== "racing") break;
    if (g.kart.telemetry[key]) break;
    g.update(1 / 60);
  }
  g.renderer.render = render;
  g.cameraRig.snap(g.kart, g.track, "chase");
  return { steps, hit: !!g.kart.telemetry[key] };
};

const STATE = () => {
  const g = window.__alienRacingDebug;
  return { state: g.race.state, lap: g.race.lap, laps: g.race.lapTimes.slice(), best: g.race.bestLap, speed: g.kart.telemetry.speed };
};

(async () => {
  const browser = await chromium.launch({
    args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
  });
  let failed = 0;
  const check = (ok, msg) => {
    if (!ok) failed++;
    notes.push((ok ? "PASS  " : "FAIL  ") + msg);
  };

  // ---------------- desktop / landscape run
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.goto(file);
  await sleep(3000);
  const shot = async (label) => page.screenshot({ path: `${out}/${label}.jpg`, type: "jpeg", quality: 72 });
  await shot("01-menu");
  const gl = await page.evaluate(() => !!window.__alienRacingDebug && !!document.querySelector("canvas"));
  check(gl, "WebGL canvas and game instance exist");
  const fps = await page.evaluate(
    () =>
      new Promise((res) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => {
          n++;
          if (performance.now() - t0 > 1500) res(Math.round((n / (performance.now() - t0)) * 1000));
          else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
  );
  notes.push(`INFO  headless software-GL frame rate at 1280x720: ~${fps} fps (not representative of any real GPU)`);

  await page.getByRole("button", { name: /start race/i }).click();
  await sleep(1500);
  await shot("02-countdown");
  check((await page.evaluate(STATE)).state === "countdown", "START RACE enters the countdown");
  await page.waitForFunction(() => !document.querySelector(".count"), null, { timeout: 120000 });
  check((await page.evaluate(STATE)).state === "racing", "countdown hands over to racing");

  await page.evaluate(INSTALL_BOT, false);
  await page.evaluate(FF_TO, 0.03);
  await sleep(900);
  await shot("03-straight");
  const renderInfo = await page.evaluate(() => {
    const r = window.__alienRacingDebug.renderer.info.render;
    return { calls: r.calls, tris: r.triangles };
  });
  notes.push(`INFO  last rendered frame: ${renderInfo.calls} draw calls, ${renderInfo.tris} triangles (chase view)`);
  // Visual check only: hold a drift into the first sweeping right-hand corner.
  await page.evaluate(FF_TO, 0.1);
  await page.evaluate(() => window.__mode("drift"));
  await page.evaluate(FF, { seconds: 0.4 });
  await sleep(450);
  await shot("04-drift");
  const driftInfo = await page.evaluate(() => {
    const g = window.__alienRacingDebug;
    return { meter: g.kart.nitroMeter, slip: g.kart.telemetry.lateralSpeed };
  });
  check(driftInfo.meter > 0.1, `drifting charges nitro in the browser build (meter ${driftInfo.meter.toFixed(2)})`);
  check(Math.abs(driftInfo.slip) > 2, `kart is sliding while drifting (lateral speed ${driftInfo.slip.toFixed(1)} u/s)`);
  await page.evaluate(() => window.__mode("bot"));

  await page.evaluate(() => window.__mode("bot"));
  for (const [target, label] of [[0.27, "06-arches"], [0.49, "07-hairpin-climb"], [0.6, "08-crest-downhill"], [0.73, "09-skybound"], [0.9, "10-esses"]]) {
    await page.evaluate(FF_TO, target);
    await sleep(700);
    await shot(label);
  }
  await page.evaluate(FF, { seconds: 240 });
  await page.evaluate(FF, { seconds: 4, ignoreState: true });
  await sleep(1500);
  await shot("11-results");
  const fin = await page.evaluate(STATE);
  check(fin.state === "finished" && fin.laps.length === 3, `race finishes with 3 recorded laps (${fin.laps.map((x) => x.toFixed(2)).join(" / ")} s)`);
  const stored = await page.evaluate(() => window.localStorage.getItem("alienRacing.bestLap.v1"));
  check(stored !== null && Math.abs(Number(stored) - Math.min(...fin.laps)) < 1e-6, `best lap persisted to localStorage (${Number(stored).toFixed(2)} s)`);

  await page.getByRole("button", { name: /race again/i }).click();
  await sleep(600);
  const again = await page.evaluate(STATE);
  check(again.state === "countdown" && again.lap === 1 && again.laps.length === 0, "RACE AGAIN restarts cleanly at lap 1 without reloading");
  await page.waitForFunction(() => !document.querySelector(".count"), null, { timeout: 120000 });
  await page.evaluate(INSTALL_BOT, true);
  // Stop at the first live nitro boost to capture flames, puffs and the speed effect.
  const untilBoost = await page.evaluate(FF_UNTIL, { key: "boosting", max: 60 * 90 });
  await page.evaluate(FF, { seconds: 0.2 });
  await sleep(450);
  await shot("05-nitro");
  check(untilBoost.hit, "a drift-charged nitro boost fires during the second race");
  const st = await page.evaluate(FF, { seconds: 240 });
  await page.evaluate(FF, { seconds: 4, ignoreState: true });
  const fin2 = await page.evaluate(STATE);
  const stats = await page.evaluate(() => window.__stats);
  console.log(
    `INFO  drift bot in browser: max nitro meter ${stats.maxMeter.toFixed(2)}, boosts ${stats.boosts}, top speed under boost ${stats.boostSpeed.toFixed(1)} u/s, peak slide ${stats.slipMax.toFixed(1)} u/s, drift time ${(stats.driftSteps / 60).toFixed(1)} s`,
  );
  check(st === "finished" && fin2.laps.length === 3, `second race (drift bot) also finishes 3 laps (${fin2.laps.map((x) => x.toFixed(2)).join(" / ")} s)`);
  check(stats.maxMeter >= 0.3 && stats.boosts >= 1, "drifting charges the meter and triggers nitro in the browser build");
  check(stats.boostSpeed > 45, `nitro raises speed above the normal top speed (${stats.boostSpeed.toFixed(1)} u/s)`);
  check(stats.slipMax > 3, `the kart visibly slides while drifting (peak lateral speed ${stats.slipMax.toFixed(1)} u/s)`);
  await page.getByRole("button", { name: /main menu/i }).click();
  await sleep(1200);
  await shot("12-menu-after-race");
  check((await page.evaluate(STATE)).state === "menu", "MAIN MENU returns to the start screen");
  await ctx.close();

  // ---------------- phone-sized landscape run (touch)
  const phone = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const pp = await phone.newPage();
  pp.on("console", (m) => {
    if (m.type() === "error") errors.push("phone console: " + m.text());
  });
  pp.on("pageerror", (e) => errors.push("phone pageerror: " + e.message));
  await pp.goto(file);
  await sleep(3500);
  await pp.screenshot({ path: `${out}/p1-menu.jpg`, type: "jpeg", quality: 72 });
  await pp.getByRole("button", { name: /start race/i }).tap();
  await pp.waitForFunction(() => !document.querySelector(".count"), null, { timeout: 120000 });
  await pp.evaluate(INSTALL_BOT, false);
  await pp.evaluate(FF_TO, 0.03);
  await sleep(900);
  await pp.screenshot({ path: `${out}/p2-racing.jpg`, type: "jpeg", quality: 72 });
  // Give the on-screen buttons real control again (remove the autopilot's input override).
  await pp.evaluate(() => {
    delete window.__alienRacingDebug.input.state;
  });
  // Real multi-touch: hold RIGHT + DRIFT with two fingers via CDP touch points.
  const right = await pp.getByRole("button", { name: "RIGHT" }).boundingBox();
  const drift = await pp.getByRole("button", { name: "DRIFT" }).boundingBox();
  const cdp = await phone.newCDPSession(pp);
  const pt = (b, id) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2, id, radiusX: 8, radiusY: 8, force: 1 });
  const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  await touch("touchStart", [pt(right, 1)]);
  await sleep(60);
  await touch("touchStart", [pt(right, 1), pt(drift, 2)]);
  await sleep(1600);
  await pp.screenshot({ path: `${out}/p3-touch-drift.jpg`, type: "jpeg", quality: 72 });
  const held = await pp.evaluate(() => {
    const g = window.__alienRacingDebug;
    return { drifting: g.kart.drifting, meter: g.kart.nitroMeter };
  });
  check(held.drifting === true, "two-finger touch (RIGHT + DRIFT) is registered by the on-screen buttons");
  await touch("touchEnd", []);
  // Software rendering may take longer than 300 ms per frame. Check input release
  // separately, then wait for the game simulation to observe it.
  await pp.waitForFunction(() => !window.__alienRacingDebug.input.state.drift, null, { timeout: 10000 });
  let released = false;
  try {
    await pp.waitForFunction(() => !window.__alienRacingDebug.kart.drifting, null, { timeout: 10000 });
    released = true;
  } catch { /* report a failed check instead of masking it */ }
  check(released, "releasing the fingers ends the drift");
  const overflow = await pp.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight }));
  check(overflow.sw <= overflow.cw && overflow.sh <= overflow.ch, "no page scroll or overflow in phone landscape");
  await phone.close();

  // ---------------- phone-sized portrait run (rotate notice)
  const portrait = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const pq = await portrait.newPage();
  pq.on("pageerror", (e) => errors.push("portrait pageerror: " + e.message));
  await pq.goto(file);
  await sleep(3000);
  await pq.screenshot({ path: `${out}/p4-portrait.jpg`, type: "jpeg", quality: 70 });
  const rotateVisible = await pq.evaluate(() => {
    const el = document.querySelector(".rotate-notice");
    return !!el && getComputedStyle(el).display !== "none";
  });
  check(rotateVisible, "portrait phones are asked to rotate to landscape");
  await portrait.close();

  await browser.close();
  for (const n of notes) console.log(n);
  console.log(`\nConsole/page errors: ${errors.length}`);
  for (const e of errors.slice(0, 20)) console.log("  " + e);
  const failedChecks = notes.filter((n) => n.startsWith("FAIL")).length;
  console.log(`\nRESULT: ${notes.filter((n) => n.startsWith("PASS")).length} passed, ${failedChecks} failed`);
  process.exit(failedChecks === 0 && errors.length === 0 ? 0 : 1);
})().catch((err) => {
  for (const n of notes) console.log(n);
  console.error("BROWSER CHECK CRASHED:", err && err.message ? err.message : err);
  for (const e of errors.slice(0, 20)) console.log("  " + e);
  process.exit(2);
});
