// Open the served build in Chromium, capture console + screenshots into proof/.
// Usage: node tools/prove.mjs <url> <outdir> [seconds] [--keep-storage-dir=<dir>] [--touch]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:8642/';
const out = process.argv[3] || 'proof';
const seconds = Number(process.argv[4] || 90);
const userDataArg = process.argv.find(a => a.startsWith('--user-data-dir='));
const touch = process.argv.includes('--touch');
const clicksArg = process.argv.find(a => a.startsWith('--clicks='));
// --clicks=t:x:y,t:x:y   (t = second, x/y = fraction of viewport)
const typeArg = process.argv.find(a => a.startsWith('--type='));
// --type=t:TEXT,t:Enter
const types = typeArg ? typeArg.slice(7).split(',').map(s => { const i = s.indexOf(':'); return [Number(s.slice(0, i)), s.slice(i + 1)]; }) : [];
const clicks = clicksArg ? clicksArg.slice(9).split(',').map(s => s.split(':').map(Number)) : [];
fs.mkdirSync(out, { recursive: true });
const log = fs.createWriteStream(path.join(out, 'console.log'), { flags: 'a' });
const L = (s) => { log.write(s + '\n'); };

const opts = {
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  viewport: { width: 1024, height: 768 },
  hasTouch: touch, isMobile: false,
};
const ctx = userDataArg
  ? await chromium.launchPersistentContext(userDataArg.split('=')[1], opts)
  : await (await chromium.launch(opts)).newContext(opts);
const page = ctx.pages()[0] || await ctx.newPage();
page.on('console', m => L(`[${m.type()}] ${m.text()}`));
page.on('pageerror', e => L(`[pageerror] ${e.message}`));
page.on('requestfailed', r => L(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
L(`=== ${new Date().toISOString()} open ${url}`);
await page.goto(url);
for (let t = 1; t <= seconds; t++) {
  await page.waitForTimeout(1000);
  for (const [ct, fx, fy] of clicks) {
    if (ct === t) {
      const x = Math.round(fx * 1024), y = Math.round(fy * 768);
      if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y, { delay: 150 });
      L(`--- ${touch ? 'tap' : 'click'} at ${x},${y} (t=${t}s)`);
      await page.screenshot({ path: path.join(out, `click-${String(t).padStart(3, '0')}s.png`) });
    }
  }
  for (const [tt, text] of types) {
    if (tt === t) {
      if (['Enter', 'Escape', 'Backspace', 'Tab'].includes(text)) await page.keyboard.press(text, { delay: 120 });
      else for (const ch of text) await page.keyboard.press(ch, { delay: 120 });
      L(`--- typed ${text} (t=${t}s)`);
      await page.screenshot({ path: path.join(out, `type-${String(t).padStart(3, '0')}s.png`) });
    }
  }
  if (t % 10 === 0) await page.screenshot({ path: path.join(out, `t${String(t).padStart(3, '0')}s.png`) });
}
await page.screenshot({ path: path.join(out, 'final.png') });
await ctx.close();
process.exit(0);
