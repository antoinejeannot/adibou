import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { PNG } from "playwright-core/lib/utilsBundle";

const engine = process.argv[2];
assert.ok(["native", "original"].includes(engine), "Use native or original");
const original = engine === "original";
const output = "screenshots/m1b-voices";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  await page.addInitScript({ path: "tools/voice-probe.js" });
  // Smoke-test clock. The oracle runner supplies its own frame counter.
  await page.addInitScript(() => {
    window.oracleFrame = 0;
    requestAnimationFrame(function tick() { window.oracleFrame++; requestAnimationFrame(tick); });
  });
  if (!original) {
    await page.route(/\/src\/game\/audio\.ts(?:\?|$)/, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: await response.text() + "\nwindow.oracleHookVoice(Audio.prototype);\n" });
    });
  }
  await page.goto(original ? "http://localhost:8769/drive.html" : "http://127.0.0.1:8737/game.html");
  let guest = page;
  if (original) {
    await page.locator("#start").press("Enter");
    guest = await (await page.locator("iframe").elementHandle()).contentFrame();
  }
  await guest.waitForFunction(() => oracleVoices.some(e => /^KADIT/.test(e.name)), null, { timeout: 90000 });
  if (original) {
    const deadline = Date.now() + 90000;
    for (;;) {
      const { data, width } = PNG.sync.read(await page.screenshot());
      const red = (x, y) => {
        const i = (width * y + x) * 4;
        return data[i] > 140 && data[i] > 2 * data[i + 2];
      };
      if (red(400, 30) && red(520, 625)) break;
      assert.ok(Date.now() < deadline, "Cockpit did not appear");
      await page.waitForTimeout(250);
    }
  }
  const door = await guest.locator(original ? "#canvas" : "#cockpit").boundingBox();
  await page.waitForTimeout(1500);
  const inputFrame = await guest.evaluate(() => oracleFrame);
  await page.touchscreen.tap(door.x + door.width * .88, door.y + door.height * .905);
  await guest.waitForFunction(() => oracleVoices.some(e => e.name === "KADQU01.S8B"));
  const events = await guest.evaluate(() => oracleVoices);
  const quit = events.filter(e => e.name === "KADQU01.S8B");
  assert.deepEqual(quit.map(e => e.kind), original ? ["S8B_OPEN"] : ["AUDIO_VOICE", "S8B_REQUEST"]);
  assert.ok(quit.every(e => e.frame >= inputFrame));
  await page.screenshot({ path: `${output}/${engine}-door.png` });
  const result = { engine, clock: "document requestAnimationFrame", inputFrame, events };
  await writeFile(`${output}/${engine}.json`, JSON.stringify(result, null, 2) + "\n");
  console.log(result);
} finally {
  await browser.close();
}
