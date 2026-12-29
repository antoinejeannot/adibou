// usage: node tools/ffhost.mjs BASEURL OUT.png: in Playwright Firefox, open the game page, call runCarBou like
// Gob 501 does after a click, and print every console message, page error and frame message.
import { firefox } from 'playwright';
const [base, out] = process.argv.slice(2);
const b = await firefox.launch({ headless: true, firefoxUserPrefs: { 'media.autoplay.default': 1, 'media.autoplay.blocking_policy': 0 } });
const p = await (await b.newContext({ viewport: { width: 1677, height: 1043 }, deviceScaleFactor: 2 })).newPage();
p.on('console', m => console.log(`[${m.type()}] ${m.text()}`.slice(0, 500)));
p.on('pageerror', e => console.log(`[pageerror] ${(e.stack || e.message).slice(0, 800)}`));
p.on('frameattached', () => console.log('[frame attached]'));
await p.goto(base, { waitUntil: 'commit' });
await p.waitForTimeout(8000);
await p.evaluate(() => {
  addEventListener('message', e => console.log('MSG ' + JSON.stringify(e.data).slice(0, 200)));
  document.body.addEventListener('click', () => {
    const pho = "[DEV]\r\nFirstTime=0\r\nLieu=0\r\nEssence=-1\r\nKlaxon=1\r\nCouleurVoiture=-1\r\nEtatVoiture=-1\r\nMaquette=0\r\nNiveau=1\r\n[CONDUITE]\r\n";
    window.runCarBou(pho).then(r => console.log('RESULT ' + JSON.stringify(r)));
  }, { once: true });
});
await p.mouse.click(500, 300);
await p.waitForTimeout(15000);
console.log('frames: ' + p.frames().length);
await p.screenshot({ path: out });
await b.close();
