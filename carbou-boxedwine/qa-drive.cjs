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
    await page.screenshot({path:'qa-drive-before.png'});
    const events = [];
    cdp.on('Page.screencastFrame', e => {
      cdp.send('Page.screencastFrameAck', {sessionId:e.sessionId}).catch(() => {});
      events.push(e);
    });
    await cdp.send('Page.startScreencast', {format:'png', maxWidth:256, maxHeight:192, everyNthFrame:1});
    const sample = () => frame.evaluate(() => ({...qaStats(), epoch:(performance.timeOrigin+performance.now())/1000}));
    const start = await sample();
    await page.waitForTimeout(18000);
    const end = await sample();
    await cdp.send('Page.stopScreencast');
    await page.screenshot({path:'qa-drive-after.png'});
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
    let last, changed = 0, received = 0;
    for (const e of events) {
      if (e.metadata.timestamp < start.epoch || e.metadata.timestamp > end.epoch) continue;
      const {width:w, height:h, data} = PNG.sync.read(Buffer.from(e.data,'base64'));
      const rows = [];
      for (let y = Math.floor(h*.3); y < h*.65; y++) rows.push(data.subarray((y*w+Math.floor(w*.3))*4,(y*w+Math.floor(w*.7))*4));
      const crop = Buffer.concat(rows);
      if(last && !last.equals(crop)) changed++;
      last = crop; received++;
    }
    const seconds = (end.t-start.t)/1000;
    console.log(JSON.stringify({seconds, received, changed, changedFPS:changed/seconds, activeRAF:(end.active-start.active)/seconds, start, end}));
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
