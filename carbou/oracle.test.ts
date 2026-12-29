import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import test, { after, before } from "node:test";
import { webkit, type Browser } from "playwright";
import { createServer as createViteServer } from "vite";
import { parseIni } from "./src/formats/text";
import { cancel, runReplay, straight, straight102, tunnelCase, wall } from "./tools/replay-native.mjs";

function assertPho(actual: string, expected: string, ticks: number) {
  // Only the guest clock includes startup. Keep the entire profile, including the final CRLF.
  const replay = expected.replace(/\r\nTemps=\d+\r\n/, `\r\nTemps=${ticks * 66}\r\n`);
  assert.deepEqual(Buffer.from(actual), Buffer.from(replay));
}

let browser: Browser, dataOrigin: string;
let data: ReturnType<typeof createServer>, vite: Awaited<ReturnType<typeof createViteServer>>;

before(async () => {
  const built = "dist/game.html";
  const inputs = globSync(["src/**/*", "game.html", "index.html", "vite.config.ts", "tsconfig.json", "package-lock.json"]);
  if (!existsSync(built) || inputs.some(path => statSync(path).mtimeMs > statSync(built).mtimeMs)) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }

  vite = await createViteServer({
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  data = createServer(vite.middlewares);
  data.listen(0, "127.0.0.1");
  await once(data, "listening");
  const address = data.address();
  assert.ok(address && typeof address !== "string");

  browser = await webkit.launch();
  dataOrigin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await browser?.close();
  if (data?.listening) await new Promise<void>((resolve, reject) => data.close(error => error ? reject(error) : resolve()));
  await vite?.close();
});

test("WebKit matches the guest PHO after three idle ticks, 30 Up ticks and Door → Oui", { timeout: 120000 }, async () => {
  const { summary } = JSON.parse(readFileSync(".m1b/instrument/exact30.json", "utf8"));
  const { frame, ms, maxSpeed } = summary.firstUp;
  const report = await runReplay(browser, straight, { dataOrigin });
  const [start, ...ticks] = report.ticks;
  assert.ok(ticks.every((row, index) => row.absoluteFrame === index + 1 && row.timeMs === (index + 1) * ms));
  const idle = ticks.slice(0, frame - 1);
  assert.ok(idle.every(row => row.keys.length === 0 && row.speedPerTick === 0 &&
    row.position.x === start.position.x && row.position.z === start.position.z));
  assert.equal((idle.at(-1)!.distance - start.distance).toFixed(2), "0.70"); // 14.50 overall minus 13.80 driven.
  const driving = ticks.filter(row => row.keys.includes("ArrowUp") && !row.ask);
  assert.equal(driving.length, summary.consumedUp);
  assert.ok(driving.every(row => row.keys.length === 1));
  assert.equal(driving[0].absoluteFrame, frame);
  const lastDrive = driving.at(-1)!;
  assert.ok(Math.abs(lastDrive.speedPerTick - maxSpeed) < 1e-6);
  const door = report.actions.find(action => action.tap === "door");
  const oui = report.actions.find(action => action.tap === "oui");
  assert.ok(door && oui);
  assert.equal(door.absoluteFrame, lastDrive.absoluteFrame);
  assert.equal(door.ask?.kind, "quit");
  assert.equal(door.speedPerTick, 0);
  assert.equal(door.exited, false);
  assert.equal(oui.absoluteFrame, door.absoluteFrame + 1);
  assert.equal(oui.distance, lastDrive.distance);
  assert.equal(lastDrive.fuel, Number(parseIni(summary.pho).CONDUITE.Essence));

  assert.ok(report.exit);
  const output = parseIni(report.exit.pho);
  assert.deepEqual(output.DEV, parseIni(report.before).DEV);
  assertPho(report.exit.pho, summary.pho, frame - 1 + summary.consumedUp + summary.ticksAfterDoor);
});

for (const scenario of [wall, straight102]) {
  test(`${scenario.name}: WebKit matches guest wall contact, voice-file opens and exit PHO`, { timeout: 120000 }, async () => {
    const { summary, walls, opens } = JSON.parse(scenario === wall
      ? readFileSync(".m1b/instrument/wall.json", "utf8")
      : readFileSync(".m1b/instrument/straight.json", "utf8"));
    const report = await runReplay(browser, scenario, { dataOrigin });
    const drive = report.ticks.filter(row => row.keys.includes("ArrowUp") && !row.ask);
    assert.equal(drive[0].absoluteFrame, summary.first.frame);
    assert.equal(drive.length, summary.up);
    assert.ok(drive.every((row, index) => row.keys.includes("ArrowRight") === (index < summary.right)));
    assert.equal(drive.find(row => row.wallTicks > 0)?.absoluteFrame, walls[0]);
    const frames = [...report.ticks, ...report.actions];
    const expected = opens.filter(([, path]: [number, string]) => /\/(KORST03|KADQU01)\.S8B$/.test(path))
      .map(([frame, path]: [number, string]) => [path.split("/").at(-1), frame - summary.first.frame + 1]);
    assert.deepEqual(frames.flatMap(row => row.s8bOpens).filter(o => o.drivingFrame > 0)
      .map(o => [o.path.split("/").at(-1), o.drivingFrame]), expected);
    assertPho(report.exit.pho, summary.pho, summary.last.frame + 1);
  });
}

test("Non resumes the drive and the second Door followed by Oui exits", { timeout: 120000 }, async () => {
  const guest = JSON.parse(readFileSync(".m1b/instrument/cancel.json", "utf8"));
  const report = await runReplay(browser, cancel, { dataOrigin });
  const taps = report.actions.filter(a => a.tap);
  assert.deepEqual(taps.map(a => a.tap), ["door", "non", "door", "oui"]);
  assert.equal(taps[1].ask, null);
  assert.equal(taps[1].exited, false);
  assert.equal(taps[3].exited, true);
  const prompt = guest.opens.find(([, path]: [number, string]) => path.endsWith("/KADQU01.S8B"));
  assert.ok(prompt);
  const frames = [...report.ticks, ...report.actions];
  assert.equal(frames.flatMap(row => row.s8bOpens).find(o => o.path.endsWith("/KADQU01.S8B"))?.absoluteFrame, prompt[0]);
  assertPho(report.exit.pho, guest.summary.pho, guest.ticks.length + 2);
});

test("Reversing out of the tunnel restores the saved station and resumes fuel and puncture use", { timeout: 120000 }, async () => {
  const guest = JSON.parse(readFileSync(".m2a/guest/run-zXT4Y7/trace.json", "utf8"));
  const report = await runReplay(browser, tunnelCase(guest), { dataOrigin });
  const rows = guest.state.filter((r: { headlightZ: number | null }) => r.headlightZ != null);
  assert.equal(report.ticks.length, rows.length + 2); // Initial snapshot and final dialog tick.
  for (const [i, row] of rows.entries()) {
    const tick = report.ticks[i + 1];
    assert.deepEqual([tick.absoluteFrame, tick.tunnel, tick.headlightZ, tick.fuel],
      [row.frame, !!row.tunnel, row.headlightZ, row.fuel], `Guest frame ${row.frame}`);
    const station = !row.radioOn ? 0 : row.tunnel ? 7 : row.savedStation;
    assert.equal(tick.radioStation, station, `Station at guest frame ${row.frame}`);
    // The initial puncture distance is random. Compare the direction of change on every tick.
    if (i) {
      assert.equal(Math.sign(tick.punctureDistance - report.ticks[i].punctureDistance),
        Math.sign(row.puncture - rows[i - 1].puncture), `Puncture at ${row.frame}`);
    }
  }
  assert.equal(report.actions.find(action => action.tap === "oui")?.radioStation, 0);
  assertPho(report.exit.pho, guest.pho, guest.ticks.length + 1);
});
