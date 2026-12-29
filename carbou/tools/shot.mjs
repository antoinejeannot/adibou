// Screenshot helper: node tools/shot.mjs <out.png> <query string> [browser=chromium|webkit] [w] [h] [waitMs] [keys]
// keys: e.g. "ArrowUp:3000,ArrowLeft+ArrowUp:1500" (drive test), run after load.
import { chromium, webkit } from "playwright";

const [out, qs = "", which = "chromium", w = "1280", h = "800", wait = "1500", keys = ""] = process.argv.slice(2);
const browserType = which === "webkit" ? webkit : chromium;
const browser = await browserType.launch(which === "chromium" ? { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } : {});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`http://127.0.0.1:8737/?${qs}`);
await page.waitForFunction(() => window.carbou !== undefined, null, { timeout: 60000 });
await page.waitForTimeout(+wait);
for (const step of keys ? keys.split(",") : []) {
  const [combo, ms] = step.split(":");
  const ks = combo.split("+");
  for (const k of ks) await page.keyboard.down(k);
  await page.waitForTimeout(+ms);
  for (const k of ks) await page.keyboard.up(k);
}
if (keys) await page.waitForTimeout(400);
await page.screenshot({ path: out });
const hud = await page.textContent("#hud");
console.log(hud);
console.log(logs.filter((l) => !l.includes("[vite]")).join("\n").slice(0, 3000));
await browser.close();
