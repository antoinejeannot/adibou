// node tools/eval-shot.mjs <out.png> <query> <js expression run in page after load> [browser] [w] [h]
import { chromium, webkit } from "playwright";
const [out, qs, js, which = "chromium", w = "1280", h = "800"] = process.argv.slice(2);
const bt = which === "webkit" ? webkit : chromium;
const browser = await bt.launch(which === "chromium" ? { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } : {});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(`http://127.0.0.1:8737/${qs}`);
await page.waitForFunction(() => window.carbou !== undefined, null, { timeout: 60000 });
await page.waitForTimeout(800);
const r = await page.evaluate(js);
await page.waitForTimeout(500);
await page.screenshot({ path: out });
console.log(JSON.stringify(r)?.slice(0, 4000));
await browser.close();
