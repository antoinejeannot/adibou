// usage: node tools/ffprobe.mjs URL OUT.png [seconds]: open URL in Playwright Firefox (no wait for load),
// print console messages and page errors, then take a screenshot.
import { firefox } from 'playwright';
const [url, out, secs = '25'] = process.argv.slice(2);
const b = await firefox.launch({ headless: true });
const p = await (await b.newContext({ viewport: { width: 1024, height: 768 } })).newPage();
p.on('console', m => console.log(`[${m.type()}] ${m.text()}`.slice(0, 400)));
p.on('pageerror', e => console.log(`[pageerror] ${(e.stack || e.message).slice(0, 800)}`));
await p.goto(url, { waitUntil: 'commit' });
await p.waitForTimeout(+secs * 1000);
await p.screenshot({ path: out });
await b.close();
