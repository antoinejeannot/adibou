// npm run build, start the Vite data server on 8737, then node tools/remaster-proof.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { webkit } from "playwright";
import { PNG } from "playwright-core/lib/utilsBundle";
import { productionRoutes, webkitMemory } from "./benchmark-webkit.mjs";
import { installSilentAudio, runReplay, straight, tunnelCase } from "./replay-native.mjs";

const dir = "screenshots/R1b";
mkdirSync(dir, { recursive: true });
const viewport = { width: 1024, height: 768 };
const url = "http://127.0.0.1:8737/game.html";
const command = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8" }).trim();
const results = process.argv[2] && existsSync(`${dir}/report.json`) ?
  JSON.parse(readFileSync(`${dir}/report.json`, "utf8")) : {};
const save = () => writeFileSync(`${dir}/report.json`, JSON.stringify(results, null, 2));
const errors = [];
function observe(page) {
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => { if (e.type() === "error") errors.push(e.text().slice(0, 900)); });
}

async function profile() {
  const server = await webkit.launchServer();
  try {
    const browser = await webkit.connect(server.wsEndpoint());
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
    observe(page);
    await productionRoutes(page);
    await page.addInitScript(installSilentAudio, false);
    await page.goto(`${url}?mode=remaster`);
    await page.waitForFunction(() => window.carbou?.renderer.info.render.frame > 4, null, { timeout: 90000 });
    assert.deepEqual(errors.slice(0, 2), []);
    const rows = command("ps", "-axo", "pid=,ppid=,comm=").split("\n").map(line => {
      const [, pid, parent, path] = line.match(/^\s*(\d+)\s+(\d+)\s+(.+)$/);
      return { pid: +pid, parent: +parent, path };
    });
    const ids = webkitMemory(server.process().pid, rows).processes;
    const gpu = ids.find(p => p.role === "GPU").pid;
    const web = ids.find(p => p.role === "WebContent").pid;
    const cpu = pid => {
      const [m, s] = command("ps", "-p", String(pid), "-o", "time=").split(":");
      return (+m * 60 + +s) * 1000;
    };
    const samples = [];
    async function sample(label) {
      const summary = command("footprint", "--format", "bytes", "-p", String(gpu));
      const gpuMiB = +summary.match(/Footprint:\s+(\d+) B/)[1] / 2 ** 20;
      const state = await page.evaluate(() => {
        const { renderer, state } = carbou, el = renderer.domElement;
        return { width: el.width, height: el.height, quality: el.dataset.quality, distance: state.distance,
          shadows: renderer.shadowMap.enabled, glError: renderer.getContext().getError() };
      });
      assert.equal(state.glError, 0);
      samples.push({ label, gpuMiB, ...state });
    }
    await sample("initial");
    await page.evaluate(() => {
      window.drawn = 0;
      const frame = () => { drawn++; requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    });
    const laps = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.down("ArrowUp");
      const start = await page.evaluate(() => drawn);
      const wc = cpu(web), gc = cpu(gpu);
      await page.waitForTimeout(790);
      await page.keyboard.up("ArrowRight");
      await page.waitForTimeout(5900);
      const frames = await page.evaluate(() => drawn) - start;
      laps.push({ frames, webContentMs: (cpu(web)-wc)/frames, gpuProcessMs: (cpu(gpu)-gc)/frames });
      await page.keyboard.up("ArrowUp");
      await sample(`drive ${i+1}`);
      await page.evaluate(() => carbou.placeAtSlot(1));
      await page.waitForTimeout(1200);
      await sample(`return ${i+1}`);
    }
    results.performance = { browser: browser.version(), samples, peakMiB: Math.max(...samples.map(s => s.gpuMiB)), laps };
    console.log(JSON.stringify(results.performance));
    save();
  } finally { await server.close(); }
}

async function pairs() {
  const browser = await webkit.launch();
  const images = new Map();
  try {
    for (const [scenario, spots] of [
      [straight, { 0: "Envi", 30: "Cockpit" }],
      [tunnelCase(), { 110: "Road", 230: "Tunnel", 247: "Storm" }],
      [{ ...straight, name: "ville", before: straight.before ?? "[DEV]\r\nLieu=3\r\nEssence=10000\r\n[CONDUITE]\r\n" }, { 1: "Ville" }],
    ]) {
      let original;
      for (const mode of ["original", "remaster"]) {
        const proxy = {
          version: () => browser.version(),
          async newPage(options) {
            const page = await browser.newPage(options);
            observe(page);
            const goto = page.goto.bind(page);
            page.goto = async target => {
              const response = await goto(`${target}&mode=${mode}`);
              await page.waitForFunction(() => window.carbou, null, { polling: 50, timeout: 90000 });
              assert.deepEqual(errors.slice(0, 2), []);
              assert.equal(await page.locator("#remaster").getAttribute("aria-pressed"), String(mode === "remaster"));
              // Two presentation frames per fixed step, as in the real WebKit drive.
              await page.evaluate(() => {
                const draw = replay.draw.bind(replay);
                replay.draw = (advance, phase) => {
                  if (advance) draw(false, 33);
                  draw(advance, phase);
                };
              });
              return response;
            };
            const evaluate = page.evaluate.bind(page);
            page.evaluate = async (fn, arg) => {
              const value = await evaluate(fn, arg);
              if (value?.drivingFrame in spots && value.keys && !value.ask) {
                const spot = spots[value.drivingFrame];
                const pic = PNG.sync.read(await page.screenshot());
                if (mode === "original") images.set(spot, pic);
                else {
                  const pair = new PNG({ width: pic.width*2, height: pic.height });
                  PNG.bitblt(images.get(spot), pair, 0, 0, pic.width, pic.height, 0, 0);
                  PNG.bitblt(pic, pair, 0, 0, pic.width, pic.height, pic.width, 0);
                  writeFileSync(`${dir}/${spot}.png`, PNG.sync.write(pair));
                }
              }
              return value;
            };
            return page;
          },
        };
        const report = await runReplay(proxy, scenario);
        assert.deepEqual(errors.slice(0, 2), []);
        if (!original) original = report;
        else {
          assert.deepEqual(report.ticks, original.ticks);
          assert.deepEqual(report.exit.pho, original.exit.pho);
          results[scenario.name] = { bundle: report.productionScripts, identicalSamples: report.ticks.length,
            identicalBytes: Buffer.byteLength(report.exit.pho) };
          console.log(scenario.name, results[scenario.name]);
          save();
        }
      }
    }
    assert.equal(images.size, 6);
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
    observe(page);
    await productionRoutes(page);
    await page.addInitScript(installSilentAudio, false);
    await page.goto(url);
    await page.waitForFunction(() => window.carbou);
    await page.evaluate(() => { window.initialCar = carbou.car3; });
    await page.locator("#remaster").click();
    await page.waitForFunction(() => carbou.renderer.domElement.width === 2048);
    await page.setViewportSize({ width: 900, height: 600 });
    await page.waitForFunction(() => carbou.renderer.domElement.width === 1600);
    await page.mouse.click(90, 35);
    await page.waitForFunction(() => !carbou.state.inside && carbou.renderer.domElement.height === 1200);
    await page.mouse.click(90, 35);
    await page.waitForFunction(() => carbou.state.inside && carbou.renderer.domElement.height === 720);
    await page.setViewportSize(viewport);
    await page.waitForFunction(() => carbou.renderer.domElement.width === 2048);
    await page.evaluate(() => {
      const raf = requestAnimationFrame;
      let now = performance.now();
      window.requestAnimationFrame = fn => raf(() => fn(now += 60));
    });
    await page.waitForFunction(() => carbou.renderer.domElement.dataset.quality === "0");
    assert.deepEqual(await page.evaluate(() => [carbou.renderer.domElement.width, carbou.renderer.shadowMap.enabled]), [1024, false]);
    await page.locator("#remaster").click();
    await page.waitForFunction(() => carbou.renderer.domElement.width === 640);
    assert.ok(await page.evaluate(() => initialCar === carbou.car3 && document.querySelector("#cockpit").width === 640));
    assert.deepEqual(errors.slice(0, 2), []);
    results.switching = "2048 → 1024 (slow frames, shadows off) → 640 Original, same car";
    save();
  } finally { await browser.close(); }
}

if (process.argv[2] !== "perf") await pairs();
if (process.argv[2] !== "pairs") await profile();
