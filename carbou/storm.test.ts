import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { webkit, type Browser } from "playwright";
import { createServer as createViteServer } from "vite";
import { runReplay, tunnelCase } from "./tools/replay-native.mjs";

const guest = JSON.parse(readFileSync(".m2a/guest/run-wziHn6/trace.json", "utf8"));

function probeBrowser(browser: Browser) {
  return {
    version: () => browser.version(),
    async newPage(options: Parameters<Browser["newPage"]>[0]) {
      const page = await browser.newPage(options);
      const goto = page.goto.bind(page);
      page.goto = async url => {
        const response = await goto(url);
        await page.waitForFunction(() => window.carbou, null, { polling: 50 });
        await page.evaluate(() => {
          const { carbou, replay } = window;
          const { scene, renderer } = carbou;
          const storm = scene.getObjectByName("TheStorm");
          const bolt = scene.getObjectByName("x3ds_s-storm");
          const gl = renderer.getContext();
          const compile = gl.compileShader.bind(gl);
          let shaderCompiles = 0;
          gl.compileShader = shader => { shaderCompiles++; compile(shader); };
          const sample = replay.sample;
          replay.sample = () => ({
            ...sample(), lightAttached: storm.visible, color: storm.color.toArray(),
            boltVisible: bolt.visible, shaderCompiles,
          });
        });
        return response;
      };
      return page;
    },
  };
}

test("Ferme flashes match the guest without recompiling shaders on the first flash", { timeout: 120000 }, async () => {
  const vite = await createViteServer({ configLoader: "runner", server: { middlewareMode: true, ws: false, watch: null } });
  const data = createServer(vite.middlewares);
  let browser: Browser | undefined;
  try {
    data.listen(0, "127.0.0.1");
    await once(data, "listening");
    const address = data.address();
    assert.ok(address && typeof address !== "string");
    const dataOrigin = `http://127.0.0.1:${address.port}`;
    browser = await webkit.launch();
    const scenario = tunnelCase(guest);
    const report = await runReplay(probeBrowser(browser), scenario, { dataOrigin });
    const expected = guest.stormCalls.filter(call => call.modulus === 5).map(call => call.frame - guest.first + 1);
    assert.deepEqual(expected, [247, 249, 251, 253, 255]);
    assert.deepEqual(report.ticks.filter(row => row.stormVisible).map(row => row.drivingFrame), expected);
    assert.ok(report.ticks.every(row => row.lightAttached && row.boltVisible === row.stormVisible));
    for (const row of report.ticks) assert.deepEqual(row.color, Array(3).fill(Number(row.stormVisible)));
    const firstFlash = report.ticks.findIndex(row => row.stormVisible);
    assert.equal(report.ticks[firstFlash].shaderCompiles, report.ticks[firstFlash - 1].shaderCompiles);
  } finally {
    await browser?.close();
    if (data.listening) await new Promise<void>((resolve, reject) => data.close(error => error ? reject(error) : resolve()));
    await vite.close();
  }
});
