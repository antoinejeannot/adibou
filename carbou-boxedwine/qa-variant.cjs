const { chromium } = require('../adibou-web/tools/node_modules/playwright');
const { createHash } = require('node:crypto');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
    const [build, setting, label] = process.argv.slice(2);
    if (!['st-jit','small','fast'].includes(build)) throw Error('Specify st-jit or small');
    const options = {final:'', delayed:'', fullroot:'',original:'',boot:'',mute:'sound=false',bpp16:'bpp=16',
      jit:'em-env=%22BOXEDWINE_WASM_FLAG_FORWARD:1;BOXEDWINE_WASM_LAZY_TYPE_DSE:1;BOXEDWINE_WASM_PARITY_FOLD:1%22'};
    if (!(setting in options)) throw Error('Unknown setting');
    const name = 'qa-variant-' + (label || build + '-' + setting);
    await page.route('**/drive.js',async route => {
      const response = await route.fetch();
      const source = await response.text();
      let body = build === 'fast' ? source : source.replace('fast/boxedwine.html?root=compact.zip',build+'/boxedwine.html?root=TinyCore15Wine11.0-web.zip').replace('&soundAtStart=true','');
      if(setting === 'delayed') body = body.replace('&soundAtStart=true','');
      if(setting === 'fullroot') body = body.replace('root=compact.zip','root=TinyCore15Wine11.0-web.zip');
      if(setting === 'original') body = body.replace('&env=%22WINEDLLOVERRIDES:wineboot.exe,services.exe=%22','');
      if(options[setting]) body = body.replace('&rootBase=', '&'+options[setting]+'&rootBase=');
      await route.fulfill({response,body});
    });
    page.on('console', m => {if (/QA canvases|Emulator params|BOXEDWINE_WASM_.* = /.test(m.text())) console.log(m.text());});
    const hashes = [];
    page.on('response', r => {
      if (/\.(wasm|js)(?:\?|$)/.test(r.url())) hashes.push(r.body().then(b => [r.url(), createHash('sha256').update(b).digest('hex')]).catch(() => [r.url(), 'body unavailable']));
    });
    await page.addInitScript(() => {
      window.qaCanvases = new Map();
      let draws = 0, last = 0, active = 0, peak = 0;
      for (const cls of [WebGLRenderingContext, WebGL2RenderingContext]) {
        for (const key of ['drawElements', 'drawArrays']) {
          const original = cls.prototype[key];
          cls.prototype[key] = function (...args) { draws++; qaCanvases.set(this.canvas, (qaCanvases.get(this.canvas)||0)+1); return original.apply(this, args); };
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
    await page.screenshot({path:name+'-before.png'});
    await frame.evaluate(() => {
      const counts = [...qaCanvases.entries()].sort((a,b) => b[1]-a[1]);
      console.log('QA canvases',JSON.stringify(counts.map(([c,n]) => [c.id,c.width,c.height,n])));
      const canvas = counts[0]?.[0] || document.querySelector('#canvas');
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
    await page.screenshot({path:name+'-after.png'});
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
    const received = end.received-start.received, changed = end.changed-start.changed;
    const seconds = (end.t-start.t)/1000;
    console.log(JSON.stringify({seconds, received, changed, changedFPS:changed/seconds, activeRAF:(end.active-start.active)/seconds, start, end}));
    const box = await frame.locator('#canvas').boundingBox();
    const tap = async (x,y) => {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:0}]});
      await page.waitForTimeout(300);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await page.waitForTimeout(1000);
    await tap(box.x+box.width*.88,box.y+box.height*.905);
    await page.waitForTimeout(4500);
    await tap(396,410);
    await page.waitForFunction(() => document.querySelector('#result').textContent.trim(),{},{timeout:13000});
    const result = JSON.parse(await page.locator('#result').innerText());
    console.log(JSON.stringify({result, distance:result[4]}));
    if (!(result[4] > 0) || result[2]>=10000) throw Error('No recorded travel');
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
