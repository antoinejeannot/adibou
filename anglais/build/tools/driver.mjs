// Interactive Playwright driver: keeps a browser open and executes commands appended to a file.
// Usage: node tools/driver.mjs <url> <workdir> [--touch] [--user-data-dir=<dir>]
// Commands (one per line, appended to <workdir>/cmd):
//   click X Y [holdMs]   (X,Y in 640x480 game coordinates, mapped onto the canvas)
//   tap X Y              (touchscreen tap, needs --touch)
//   key K                (Playwright key name, e.g. a, Enter)
//   shot NAME            (screenshot to <workdir>/NAME.png)
//   reload | goto URL | quit
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2];
const dir = process.argv[3];
const touch = process.argv.includes('--touch');
const udd = process.argv.find(a => a.startsWith('--user-data-dir='))?.split('=')[1];
fs.mkdirSync(dir, { recursive: true });
const cmdFile = path.join(dir, 'cmd');
fs.writeFileSync(cmdFile, '');
const log = fs.createWriteStream(path.join(dir, 'console.log'), { flags: 'a' });
const L = s => log.write(`${new Date().toISOString().slice(11, 19)} ${s}\n`);
const chrome = process.argv.includes('--chrome');
const headed = process.argv.includes('--headed');
const opts = {
  headless: !headed,
  ...(chrome ? { channel: 'chrome' } : {}),
  args: chrome ? ['--autoplay-policy=no-user-gesture-required'] : ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  viewport: { width: 1024, height: 768 }, hasTouch: touch,
};
// --chromearg=FLAG (repeatable): extra Chrome flags, e.g. a fake microphone fed from a WAV.
opts.args.push(...process.argv.filter(a => a.startsWith('--chromearg=')).map(a => a.slice(12)));
if (process.argv.includes('--mic')) opts.permissions = ['microphone'];
const wk = process.argv.includes('--webkit');
const vpArg = process.argv.find(a => a.startsWith('--viewport='));
if (vpArg) { const [w, h] = vpArg.split('=')[1].split('x').map(Number); opts.viewport = { width: w, height: h }; }
opts.isMobile = process.argv.includes('--mobile');
if (wk) { delete opts.args; delete opts.channel; }
const engine = wk ? webkit : chromium;
const ctx = udd ? await engine.launchPersistentContext(udd, opts) : await (await engine.launch(wk ? { headless: !headed } : opts)).newContext(opts);
const page = ctx.pages()[0] || await ctx.newPage();
page.on('console', m => { const t = m.text(); if (!/GL Driver|Cache hit/.test(t)) L(`[${m.type()}] ${t}`); });
page.on('pageerror', e => L(`[pageerror] ${e.message}`));
await page.goto(url);
L(`opened ${url}`);

// Game is 640x480 (4:3) letterboxed into the canvas; compute the mapping.
async function toPage(x, y) {
  const r = await page.evaluate(() => { const b = document.getElementById('canvas').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; });
  const scale = Math.min(r[2] / 640, r[3] / 480);
  const ox = r[0] + (r[2] - 640 * scale) / 2, oy = r[1] + (r[3] - 480 * scale) / 2;
  return [ox + x * scale, oy + y * scale];
}

let done = 0;
for (;;) {
  const lines = fs.readFileSync(cmdFile, 'utf8').split('\n').filter(Boolean);
  while (done < lines.length) {
    const [c, ...a] = lines[done++].trim().split(/\s+/);
    try {
      if (c === 'click') { const [x, y] = await toPage(+a[0], +a[1]); await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(+(a[2] || 150)); await page.mouse.up(); }
      else if (c === 'rclick') { const [x, y] = await toPage(+a[0], +a[1]); await page.mouse.move(x, y); await page.mouse.down({ button: 'right' }); await page.waitForTimeout(150); await page.mouse.up({ button: 'right' }); }
      else if (c === 'tap') { const [x, y] = await toPage(+a[0], +a[1]); await page.touchscreen.tap(x, y); }
      else if (c === 'ctap') { // ctap SELECTOR: finger tap at the element's client-rect centre, via CDP
        const [x, y] = await page.evaluate(sel => { const b = document.querySelector(sel).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, a[0]);
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await page.waitForTimeout(100);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else if (c === 'insert') await page.keyboard.insertText(a.join(' '));
      else if (c === 'tapsel') { const b = await page.locator(a[0]).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }
      else if (c === 'longtap') { // longtap X Y ms  (finger held ms, via CDP)
        const [x, y] = await toPage(+a[0], +a[1]); const cdp = await ctx.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await page.waitForTimeout(+a[2]);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else if (c === 'drag') { // drag X1 Y1 X2 Y2 (finger, 20 steps, via CDP)
        const [x1, y1] = await toPage(+a[0], +a[1]); const [x2, y2] = await toPage(+a[2], +a[3]); const cdp = await ctx.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
        for (let i = 1; i <= 20; i++) { await page.waitForTimeout(40); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + (x2 - x1) * i / 20, y: y1 + (y2 - y1) * i / 20 }] }); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else if (c === 'mdrag') { // mdrag X1 Y1 X2 Y2 with the mouse
        const [x1, y1] = await toPage(+a[0], +a[1]); const [x2, y2] = await toPage(+a[2], +a[3]);
        await page.mouse.move(x1, y1); await page.mouse.down();
        for (let i = 1; i <= 20; i++) { await page.waitForTimeout(40); await page.mouse.move(x1 + (x2 - x1) * i / 20, y1 + (y2 - y1) * i / 20); }
        await page.mouse.up(); }
      else if (c === 'key') await page.keyboard.press(a[0], { delay: 120 });
      else if (c === 'type') await page.keyboard.type(a.join(' '));
      else if (c === 'wait') await page.waitForTimeout(+a[0]);
      else if (c === 'move') { const [x, y] = await toPage(+a[0], +a[1]); await page.mouse.move(x, y, { steps: 15 }); } // move X Y: mouse hover, no button
      else if (c === 'shot') await page.screenshot({ path: path.join(dir, a[0] + '.png') });
      else if (c === 'reload') await page.reload();
      else if (c === 'clearcache') { const cdp = await page.context().newCDPSession(page); await cdp.send('Network.clearBrowserCache'); }
      else if (c === 'goto') await page.goto(a[0]);
      else if (c === 'eval') L(`[eval] ${JSON.stringify(await page.evaluate(a.join(' ')))}`);
      else if (c === 'quit') { await ctx.close(); process.exit(0); }
      L(`--- ok: ${c} ${a.join(' ')}`);
    } catch (e) { L(`--- FAIL: ${c} ${a.join(' ')}: ${e.message}`); }
  }
  await page.waitForTimeout(250);
}
