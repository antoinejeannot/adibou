const { chromium } = require('../adibou-web/tools/node_modules/playwright');
const { PNG } = require('../adibou-web/tools/node_modules/playwright-core/lib/utilsBundle.js');
const { createHash } = require('node:crypto');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
    const hashes = [];
    page.on('response', r => {
      if (/\.(wasm|js|zip)(?:\?|$)/.test(r.url())) hashes.push(r.body().then(b => [r.url(), createHash('sha256').update(b).digest('hex')]).catch(() => [r.url(), 'body unavailable']));
    });
    await page.addInitScript(() => {
      let draws = 0, last = 0, active = 0, peak = 0;
      for (const cls of [WebGLRenderingContext, WebGL2RenderingContext]) {
        for (const key of ['drawElements', 'drawArrays']) {
          const original = cls.prototype[key];
          cls.prototype[key] = function (...args) { draws++; return original.apply(this, args); };
        }
      }
      requestAnimationFrame(function tick() {
        if (draws !== last) active++;
        last = draws;
        if (typeof HEAPU8 !== 'undefined') peak = Math.max(peak, HEAPU8.byteLength);
        requestAnimationFrame(tick);
      });
      window.qaStats = () => ({ active, draws, peakMiB: peak / 2**20, t: performance.now() });
    });
    await page.goto('http://127.0.0.1:8769/drive.html');
    await page.locator('#start').tap();
    await page.waitForTimeout(26000);
    const frame = page.frames()[1];
    console.log(JSON.stringify({ chrome: browser.version(), url: frame.url(), hashes: await Promise.all(hashes) }));
    const cdp = await page.context().newCDPSession(page);
    const points = await page.locator('nav button').evaluateAll(bs => [bs[1],bs[3]].map((b,id) => {
      const r = b.getBoundingClientRect(); return { x:r.x+25, y:r.y+25, id };
    }));
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:points});
    await page.waitForTimeout(600);
    await page.screenshot({path:'qa-canvas-before.png'});
    await frame.evaluate(() => {
      const canvas = document.querySelector('#boxedwine-webgl-canvas-0');
      const [track] = canvas.captureStream().getVideoTracks();
      const reader = new MediaStreamTrackProcessor({track}).readable.getReader();
      const ctx = new OffscreenCanvas(48,32).getContext('2d',{willReadFrequently:true});
      window.qaCapture = {received:0,changed:0};
      (async () => {
        let last;
        for (;;) {
          const {value:v,done} = await reader.read();
          if (done) break;
          ctx.drawImage(v,v.displayWidth*.3,v.displayHeight*.3,v.displayWidth*.4,v.displayHeight*.35,0,0,48,32);
          v.close();
          const data = ctx.getImageData(0,0,48,32).data;
          if(last && data.some((n,i) => n !== last[i])) qaCapture.changed++;
          qaCapture.received++; last = data;
        }
      })().catch(e => qaCapture.error=String(e));
    });
    const sample = () => frame.evaluate(() => ({...qaStats(), ...qaCapture, epoch:(performance.timeOrigin+performance.now())/1000}));
    const start = await sample();
    await page.waitForTimeout(18000);
    const end = await sample();
    await page.screenshot({path:'qa-canvas-after.png'});
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
    const received = end.received-start.received, changed = end.changed-start.changed;
    const seconds = (end.t-start.t)/1000;
    console.log(JSON.stringify({seconds, received, changed, changedFPS:changed/seconds, activeRAF:(end.active-start.active)/seconds, start, end}));
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
