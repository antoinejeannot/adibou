// First run `node tools/oracle-benchmark.mjs original`. After merge, pass `native <original-run-dir>`.
import { chromium, webkit } from "playwright";
import { PNG } from "playwright-core/lib/utilsBundle";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { changedFrameProbe, productionRoutes, webkitMemory } from "./benchmark-webkit.mjs";

const mode = process.argv[2] ?? "original";
const proofDirs = readdirSync("screenshots", { withFileTypes: true })
  .filter(e => e.isDirectory() && /^oracle-envi-[\dT.Z-]+$/.test(e.name)).map(e => join("screenshots", e.name));
const boxedwine = mode === "original" || mode === "idle";
const prefix = mode === "idle" ? "oracle-envi-idle-" : "oracle-envi-";
const dir = boxedwine ? join("screenshots", prefix + new Date().toISOString().replaceAll(":", "-"))
  : proofDirs.find(p => p === process.argv[3]);
if (!dir || !["original", "idle", "native", "pixels"].includes(mode)) throw Error("Use original/idle or native/pixels screenshots/oracle-envi-<timestamp>");
mkdirSync(dir, { recursive: true });
const viewport = { width: 1024, height: 768 };
const guest = "/root/app/drive.zip/home/username/.wine/drive_c/files/TEMP/CARBOU.PHO";
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const ps = () => execFileSync("ps", ["-axo", "pid=,ppid=,rss=,comm="], { encoding: "utf8" })
  .trim().split("\n").map(line => {
    const [, pid, parent, rss, path] = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/);
    return { pid: +pid, parent: +parent, rssKiB: +rss, path };
  });

async function run(native, pho) {
  const name = native ? "native" : "boxedwine";
  const origin = native ? "http://127.0.0.1:8737" : "http://127.0.0.1:8769";
  const existing = new Set(ps().map(p => p.pid));
  const browserType = native ? webkit : chromium;
  const server = await browserType.launchServer(native ? {} : { channel: "chrome" });
  const report = { engine: name, timingMsSinceLaunchAction: {}, console: [], memory: {} };
  const mark = key => report.timingMsSinceLaunchAction[key] = Math.round(performance.now() - start);
  const memory = () => {
    const rows = ps();
    if (native) return webkitMemory(server.process().pid, rows);
    const descendants = new Set([server.process().pid]);
    for (let n = 0; n < 8; n++) for (const p of rows) if (descendants.has(p.parent)) descendants.add(p.pid);
    return rows.filter(p => !existing.has(p.pid) && descendants.has(p.pid));
  };
  let start;
  try {
    const browser = await browserType.connect(server.wsEndpoint());
    report.browserVersion = browser.version();
    const page = await browser.newPage({ viewport, hasTouch: true, deviceScaleFactor: 1 });
    if (native) await productionRoutes(page);
    page.on("console", m => {
      if (/CarBou result|\[carbou\]|KAD|KOR/i.test(m.text())) report.console.push(m.text());
    });
    page.on("pageerror", e => report.console.push(String(e)));
    await page.route(origin + "/oracle-blank", r => r.fulfill({ contentType: "text/html", body: "<title>Blank</title>" }));
    await page.goto(origin + "/oracle-blank");
    await wait(800);
    report.memory.blankSameOrigin = memory();
    if (mode !== "pixels") await page.addInitScript(() => {
      let drawn = false;
      for (const cls of [WebGLRenderingContext, WebGL2RenderingContext]) {
        for (const key of ["drawArrays", "drawElements"]) {
          const fn = cls.prototype[key];
          cls.prototype[key] = function (...args) { drawn = true; return fn.apply(this, args); };
        }
      }
      let sample, previous;
      window.beginSample = () => { sample = { start: performance.now(), drawFrames: 0, cameraMovingFrames: 0 }; };
      window.endSample = () => { const out = { ...sample, end: performance.now() }; sample = null; return out; };
      function frame() {
        const c = window.carbou?.camera;
        const pose = c && [...c.position.toArray(), ...c.quaternion.toArray()].join(",");
        if (sample && drawn) {
          sample.drawFrames++;
          if (pose && pose !== previous) sample.cameraMovingFrames++;
        }
        drawn = false;
        previous = pose;
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    start = performance.now();
    let frame = page;
    if (native) {
      await page.goto(origin + "/game.html?pho=" + encodeURIComponent(pho));
      await page.waitForFunction(() => window.carbou?.renderer.info.render.frame > 1, null, { timeout: 90000 });
      report.before = pho;
      report.startPose = await page.evaluate(() => carbou.car3);
      report.productionScripts = await page.evaluate(() => Array.from(document.scripts, s => s.src));
      if (!report.productionScripts.some(src => new URL(src, origin).pathname.startsWith("/assets/"))) throw Error("Expected production bundle");
      report.memory.loaded = memory();
    } else {
      await page.route(origin + "/drive.html", async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replace("input:[0,1,", "input:[0,666,") });
      });
      await page.goto(origin + "/drive.html");
      start = performance.now();
      await page.locator("#start").press("Enter");
      frame = await page.locator("iframe").elementHandle().then(el => el.contentFrame());
      await frame.waitForFunction(p => window.FS?.analyzePath(p).exists, guest, { timeout: 90000 });
      report.hostArgs = new URL(frame.url()).searchParams.get("args");
      // The blue loading screen does not have the orange roof and red horn of the cockpit.
      for (;;) {
        const png = PNG.sync.read(await page.screenshot());
        const red = (x, y) => png.data.subarray((png.width*y+x)*4, (png.width*y+x)*4+3);
        const [roofR,,roofB] = red(400, 30), [hornR,,hornB] = red(520, 625);
        if (roofR > 140 && roofR > 2*roofB && hornR > 150 && hornR > 2*hornB) break;
        if (performance.now() - start > 90000) throw Error("Dashboard not found");
        await wait(250);
      }
      report.before = await frame.evaluate(() => FS.readFile("/root/app/drive.zip/home/username/.wine/drive_c/files/TEMP/CARBOU.PHO", { encoding: "utf8" }));
      if (!/Lieu=666\b/.test(report.before)) throw Error(`Guest ignored host args ${report.hostArgs}: ${report.before}`);
    }
    mark("readyObserved");
    await wait(4500);
    if (mode === "pixels") {
      const distance = () => page.evaluate(() => carbou.state.distance);
      report.distanceBefore = await distance();
      await page.keyboard.down("ArrowUp");
      try {
        report.pixels = await page.evaluate(changedFrameProbe, { durationMs: 2200 });
      } finally {
        await page.keyboard.up("ArrowUp");
      }
      report.distanceAfter = await distance();
      if (report.distanceAfter <= report.distanceBefore) throw Error("No measured driving distance");
      return report;
    }
    const shot = phase => page.screenshot({ path: join(dir, `${name}-${phase}.png`) });
    await shot("start");
    if (mode === "idle") {
      report.drivingInputs = [];
    } else {
      const nativeState = () => page.evaluate(() => ({ pose: carbou.car3, distance: carbou.state.distance, wallTicks: carbou.state.wallTicks,
        textures: carbou.renderer.info.memory.textures, draws: carbou.renderer.info.render.calls }));
      if (native) report.beforeDrive = await nativeState();
      mark("keysDown");
      await page.keyboard.down("ArrowUp");
      await frame.evaluate(() => beginSample());
      await wait(1100);
      report.memory.driving = memory();
      await wait(Math.max(0, 2200 - (performance.now() - start - report.timingMsSinceLaunchAction.keysDown)));
      report.frames = await frame.evaluate(() => endSample());
      await page.keyboard.up("ArrowUp");
      mark("keysUp");
      if (native) report.afterDrive = await nativeState();
      await shot("move");
      mark("wallInputDown");
      await page.keyboard.down("ArrowUp");
      await wait(5500);
      await shot("wall-early");
      if (native) report.earlyWall = await nativeState();
      await wait(2000);
      await page.keyboard.up("ArrowUp");
      mark("wallInputUp");
      await shot("wall-late");
      if (native) report.afterWall = await nativeState();
    }
    await wait(1000);
    const box = await frame.locator(native ? "#cockpit" : "#canvas").boundingBox();
    await page.touchscreen.tap(box.x + box.width * .88, box.y + box.height * .905);
    mark("doorTapped");
    await wait(4500);
    await shot("door");
    await page.touchscreen.tap(396, 410);
    mark("yesTapped");
    if (native) {
      await page.waitForFunction(() => carbou.state.exited);
      report.after = await page.evaluate(() => carbou.state.exited.pho);
      report.voiceRequests = await page.evaluate(() => performance.getEntriesByType("resource")
        .map(r => r.name).filter(s => /KAD|KOR/i.test(s)));
    } else {
      await page.locator("#result").filter({ hasText: /\S/ }).waitFor();
      report.returnValues = JSON.parse(await page.locator("#result").innerText());
      report.after = report.console.findLast(s => s.startsWith("CarBou result"))?.replace(/^CarBou result\s*/, "");
    }
    mark("exitObserved");
    await shot("exit");
    const result = report.after?.split(/^\[conduite\]\s*$/im).at(-1) ?? "";
    if (!/^QuitteVolontaire\s*=\s*1\s*$/im.test(result) || !/^Lieu\s*=\s*666\s*$/im.test(result)) throw Error("Exit mismatch");
    return report;
  } finally {
    const file = mode === "pixels" ? `native-pixels-${Date.now()}.json` : native ? "native.json" : "boxedwine.json";
    writeFileSync(join(dir, file), JSON.stringify(report, null, 2));
    await server.close();
  }
}

console.log("Proof:", dir);
if (boxedwine) {
  await run(false);
  process.exit(0);
}
const original = JSON.parse(readFileSync(join(dir, "boxedwine.json"), "utf8"));
await run(true, original.before);
if (mode === "pixels") process.exit(0);
for (const stage of ["start", "move", "wall-early", "wall-late", "door", "exit"]) {
  const pair = new PNG({ width: 2048, height: 768 });
  for (const [i, name] of ["boxedwine", "native"].entries()) {
    const src = PNG.sync.read(readFileSync(join(dir, `${name}-${stage}.png`)));
    PNG.bitblt(src, pair, 0, 0, 1024, 768, i * 1024, 0);
  }
  writeFileSync(join(dir, `pair-${stage}.png`), PNG.sync.write(pair));
}
