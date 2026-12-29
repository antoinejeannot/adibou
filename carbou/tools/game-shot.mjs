// Drive the game page with Playwright. node tools/game-shot.mjs <out.png> <query> <script.json|-> [browser] [w] [h]
// script: list of steps: {"keys":"ArrowUp+ArrowLeft","ms":1500} | {"eval":"js"} | {"click":[x,y]} (640x480 stage coords)
//         | {"wait":ms} | {"shot":"file.png"} | {"until":"js expr","timeout":ms}
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
const [out, qs = "", scriptArg = "-", which = "chromium", w = "1024", h = "768"] = process.argv.slice(2);
const steps = scriptArg === "-" ? [] : JSON.parse(scriptArg.trim().startsWith("[") ? scriptArg : readFileSync(scriptArg, "utf8"));
const bt = which === "webkit" ? webkit : chromium;
const browser = await bt.launch(which === "chromium" ? { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] } : {});
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DPR ?? 1), recordVideo: process.env.VIDEO ? { dir: process.env.VIDEO, size: { width: +w, height: +h } } : undefined });
const page = await ctx.newPage();
const logs = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`http://127.0.0.1:8737/game.html?${qs}`);
await page.waitForFunction(() => window.carbou !== undefined, null, { timeout: 90000 });
await page.waitForTimeout(800);
const stageXY = async (x, y) => {
  const r = await page.locator("#cockpit").boundingBox();
  return [r.x + (x * r.width) / 640, r.y + (y * r.height) / 480];
};
for (const s of steps) {
  if (s.keys) {
    const ks = s.keys.split("+");
    for (const k of ks) await page.keyboard.down(k);
    await page.waitForTimeout(s.ms ?? 500);
    for (const k of ks) await page.keyboard.up(k);
  } else if (s.eval) console.log("eval:", JSON.stringify(await page.evaluate(s.eval)));
  else if (s.click) { const [x, y] = await stageXY(...s.click); await page.mouse.click(x, y); }
  else if (s.wait) await page.waitForTimeout(s.wait);
  else if (s.shot) await page.screenshot({ path: s.shot });
  else if (s.until) await page.waitForFunction(s.until, null, { timeout: s.timeout ?? 30000, polling: 100 });
}
await page.screenshot({ path: out });
console.log(logs.filter((l) => !l.includes("[vite]")).join("\n").slice(0, 6000));
await ctx.close();
await browser.close();
