// node tools/perf-webkit.mjs [bundle-directory]
// Pass PERF_EVICTION=1 only for a bundle that releases idle textures.
// Pass PERF_ONE_TICK=1 to measure CPU per tick + render.
// Pass PERF_SCALE=2 for the 1280×960 HD buffer.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { webkit } from "playwright";
import { createServer } from "vite";
import { webkitMemory } from "./benchmark-webkit.mjs";

const port = 8744;
const origin = `http://127.0.0.1:${port}`;
const viewport = { width: 1024, height: 768 };
const dpr = 2;
const scale = Number(process.env.PERF_SCALE ?? 1);
assert.ok(scale === 1 || scale === 2, "PERF_SCALE must be 1 or 2");
const dist = process.argv[2] ?? "dist";
const resident = process.env.PERF_EVICTION !== "1";
const oneTick = process.env.PERF_ONE_TICK === "1";
const turnTicks = 12, routeTicks = 102; // Envi wall replay: right + gas, then gas alone.
const command = (name, args) => execFileSync(name, args, { encoding: "utf8", timeout: 15_000 }).trim();
const processes = () => command("ps", ["-axo", "pid=,ppid=,rss=,comm="]).split("\n").map(line => {
  const [, pid, parent, rss, path] = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/);
  return { pid: +pid, parent: +parent, rssKiB: +rss, path };
});

function installProbe({ oneTick, turnTicks, routeTicks }) {
  const gl = WebGL2RenderingContext.prototype;
  const textures = new Map();
  const uploadedSources = new WeakSet();
  let bytes = 0, peakBytes = 0, peakCount = 0, uploads = 0, releases = 0;
  let newTexture, identifiedUploads = 0, reuploads = 0;
  function wrap(name, observe) {
    const original = gl[name];
    gl[name] = function (...args) {
      observe(this, ...args);
      return original.apply(this, args);
    };
  }
  // The scene uploads unsigned-byte RGBA data through texStorage2D. Sum every
  // allocated mip level, including the 1x1 tail and non-square dimensions.
  wrap("texStorage2D", (context, target, levels, format, width, height) => {
    if (target !== context.TEXTURE_2D || ![context.RGBA8, context.SRGB8_ALPHA8].includes(format)) return;
    const texture = context.getParameter(context.TEXTURE_BINDING_2D);
    newTexture = texture;
    let size = 0;
    for (let level = 0; level < levels; level++) {
      size += width * height * 4;
      width = Math.max(1, Math.floor(width / 2));
      height = Math.max(1, Math.floor(height / 2));
    }
    textures.set(texture, size);
    bytes += size;
    uploads++;
    peakBytes = Math.max(peakBytes, bytes);
    peakCount = Math.max(peakCount, textures.size);
  });
  wrap("texSubImage2D", (context, target, level, _x, _y, _width, _height, _format, _type, pixels) => {
    if (!newTexture || target !== context.TEXTURE_2D || level !== 0 || !ArrayBuffer.isView(pixels)) return;
    if (context.getParameter(context.TEXTURE_BINDING_2D) !== newTexture) return;
    newTexture = null;
    identifiedUploads++;
    if (uploadedSources.has(pixels)) reuploads++;
    uploadedSources.add(pixels);
  });
  wrap("deleteTexture", (_context, texture) => {
    if (!textures.has(texture)) return;
    bytes -= textures.get(texture);
    textures.delete(texture);
    releases++;
  });

  let sample, gameTime, lastRaf, driveTicks;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => raf(timestamp => {
    if (oneTick && timestamp !== lastRaf) {
      // Keep game time monotonic when the sample switches back to real frame intervals.
      gameTime = gameTime === undefined ? Math.round(timestamp)
        : gameTime + (sample ? 66 : Math.round(timestamp) - Math.round(lastRaf));
      lastRaf = timestamp;
    }
    const time = oneTick ? gameTime : timestamp;
    if (!sample || !window.carbou) return callback(time);
    const { info } = window.carbou.renderer;
    const frame = info.render.frame;
    const ticksBefore = sample.ticks;
    const start = performance.now();
    callback(time);
    if (info.render.frame === frame) return;
    if (oneTick && sample.ticks - ticksBefore !== 1) sample.badTickFrames++;
    sample.wallMs += performance.now() - start;
    sample.frames++;
  });
  window.perfProbe = {
    textureStats: () => ({ count: textures.size, bytes, peakCount, peakBytes, uploads, identifiedUploads, reuploads, releases }),
    armDrive() {
      driveTicks = 0;
      addEventListener("keydown", () => carbou.keys.add("ArrowRight"), { once: true });
    },
    get driveTicks() { return driveTicks; },
    begin() { sample = { frames: 0, ticks: 0, badTickFrames: 0, wallMs: 0 }; },
    end() {
      const { frames, ticks, badTickFrames, wallMs } = sample;
      sample = undefined;
      return { frames, ticks, loopWallMsPerFrame: wallMs / frames, ...(oneTick ? { badTickFrames } : {}) };
    },
    markTick() {
      if (sample) sample.ticks++;
      if (driveTicks === undefined || driveTicks >= routeTicks || !carbou.keys.has("ArrowUp")) return;
      driveTicks++;
      if (driveTicks === turnTicks) carbou.keys.delete("ArrowRight");
      if (driveTicks === routeTicks) carbou.keys.delete("ArrowUp");
    },
  };
}

function cpuMs(pids) {
  const entries = command("ps", ["-p", pids.join(","), "-o", "pid=,time="]).split("\n").map(line => {
    const [, pid, minutes, seconds] = line.trim().match(/^(\d+)\s+(\d+):(\d+\.\d+)$/);
    return [+pid, (+minutes * 60 + +seconds) * 1000];
  });
  assert.equal(entries.length, pids.length, "A WebKit process exited during the CPU sample");
  return Object.fromEntries(entries);
}

function footprint(pid) {
  const summary = command("footprint", ["--format", "bytes", "-p", String(pid)]);
  const value = summary.match(/Footprint:\s+(\d+) B \(\d+ bytes per page\)/)?.[1];
  assert.ok(value, `footprint did not report a physical footprint for PID ${pid}`);
  return +value;
}

const vite = await createServer({
  cacheDir: ".m2a/perf/vite-cache",
  configLoader: "runner",
  optimizeDeps: { noDiscovery: true },
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false, watch: null },
});
let server;
try {
  await vite.listen();
  server = await webkit.launchServer();
  const browser = await webkit.connect(server.wsEndpoint());
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route(url => url.origin === origin && url.pathname === "/game.html",
    route => route.fulfill({ path: join(dist, "game.html") }));
  for (const asset of readdirSync(join(dist, "assets")).filter(name => name.endsWith(".js"))) {
    await page.route(origin + "/assets/" + asset, route => route.fulfill({
      path: join(dist, "assets", asset), contentType: "application/javascript",
    }));
  }
  await page.addInitScript(installProbe, { oneTick, turnTicks, routeTicks });
  await page.goto(`${origin}/game.html?scale=${scale}`);
  await page.waitForFunction(() => window.carbou?.renderer.info.render.frame >= 120, null, { timeout: 90_000 });
  const setup = await page.evaluate(() => {
    const { corridor, renderer } = carbou;
    const step = corridor.step;
    corridor.step = function (...args) {
      perfProbe.markTick();
      return step.apply(this, args);
    };
    const gl = renderer.getContext();
    const cockpit = document.getElementById("cockpit");
    return { dpr: devicePixelRatio, buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      cockpit: [cockpit.width, cockpit.height], antialias: gl.getContextAttributes().antialias,
      scripts: Array.from(document.scripts, script => new URL(script.src).pathname) };
  });
  assert.equal(setup.dpr, dpr);
  assert.deepEqual(setup.buffer, resident ? [640 * scale, 480 * scale] : [viewport.width * dpr, viewport.height * dpr]);
  assert.deepEqual(setup.cockpit, [640, 480]);
  if (resident) assert.equal(setup.antialias, false);
  assert.ok(setup.scripts.some(path => /^\/assets\/game-.*\.js$/.test(path)), "Expected a production bundle");
  const ids = webkitMemory(server.process().pid, processes());
  const targets = ids.processes.filter(process => ["WebContent", "GPU"].includes(process.role));
  assert.deepEqual(targets.map(process => process.role).sort(), ["GPU", "WebContent"]);
  const pids = targets.map(process => process.pid);
  const snapshot = async () => {
    const game = await page.evaluate(() => {
      const { renderer, state, scene, car3 } = carbou;
      const gl = renderer.getContext();
      const buffers = new Set();
      scene.traverse(object => {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          const data = material?.map?.image?.data;
          if (data) buffers.add(data);
        }
      });
      return { ...perfProbe.textureStats(), threeTextureCount: renderer.info.memory.textures,
        sceneDecodedCount: buffers.size, sceneDecodedBytes: [...buffers].reduce((sum, data) => sum + data.byteLength, 0),
        distance: state.distance, wallTicks: state.wallTicks, heading: car3.h, frozen: state.frozen,
        glError: gl.getError(), contextLost: gl.isContextLost() };
    });
    assert.equal(game.count, game.threeTextureCount, "The probe must cover every Three.js texture");
    assert.equal(game.identifiedUploads, game.uploads, "All allocations must have an identified pixel source");
    assert.equal(game.glError, 0);
    assert.equal(game.contextLost, false);
    assert.equal(game.frozen, false);
    return { ...game, physicalFootprintBytes: Object.fromEntries(targets.map(
      ({ role, pid }) => [role, footprint(pid)],
    )) };
  };
  const drive = async () => {
    await page.evaluate(() => perfProbe.armDrive());
    await page.keyboard.down("ArrowUp");
    try {
      await page.waitForFunction(ticks => perfProbe.driveTicks === ticks, routeTicks, { polling: 50, timeout: 25_000 });
    } finally {
      await page.keyboard.up("ArrowUp");
    }
  };
  const report = {
    resident, origin, viewport, ...(resident ? { scale } : {}), ...setup,
    browser: browser.version(), uiDomain: ids.uiDomain, targets,
    route: { steering: "ArrowRight", turnTicks, routeTicks },
    ...(oneTick ? { gameFrameStepMs: 66 } : {}),
    start: await snapshot(), laps: [],
    units: {
      textureBytes: "WebGL RGBA8 and SRGB8_ALPHA8 mip payload; excludes driver padding and CPU copies",
      reuploads: "New WebGL allocation fed by a previously uploaded pixel array; excludes updates to resident textures",
      footprint: "macOS footprint --format bytes -p; includes non-texture memory",
      peakPhysicalGpuFootprintBytes: "Max GPU footprint at start (settled), driven (after drive), and returned (after settling) for all laps",
      cpu: "macOS ps process CPU delta divided by rendered frames; ticks and all other process work included",
      wall: "performance.now() inside each render-loop callback; not CPU or GPU execution time",
    },
  };
  if (!resident) {
    assert.ok(report.start.bytes <= 1024 * 1024,
      `Settled Envi texture budget is 1 MiB; got ${report.start.bytes} bytes`);
  }
  for (let lap = 0; lap < 3; lap++) {
    const before = lap === 0 ? report.start : report.laps[lap - 1].returned;
    await page.evaluate(() => perfProbe.begin());
    const startCpu = cpuMs(pids);
    await drive();
    const endCpu = cpuMs(pids);
    const timing = await page.evaluate(() => perfProbe.end());
    assert.ok(timing.frames >= routeTicks && timing.ticks >= routeTicks);
    if (oneTick) {
      assert.equal(timing.ticks, timing.frames, "Expected one actual tick per render");
      assert.equal(timing.badTickFrames, 0, "Every measured frame must contain exactly one tick");
    }
    const metric = oneTick ? "processCpuMsPerTickAndRender" : "processCpuMsPerFrame";
    timing[metric] = Object.fromEntries(targets.map(
      ({ role, pid }) => [role, (endCpu[pid] - startCpu[pid]) / timing.frames],
    ));
    const driven = await snapshot();
    assert.ok(driven.distance > before.distance && driven.wallTicks > before.wallTicks, "The route must drive and hit a wall");
    assert.ok(Math.abs(driven.heading - before.heading) > .1, "The route must turn");
    const frame = await page.evaluate(() => {
      carbou.placeAtSlot(1);
      return carbou.renderer.info.render.frame;
    });
    await page.waitForFunction(frame => carbou.renderer.info.render.frame >= frame + 120, frame);
    const returned = await snapshot();
    report.laps.push({ timing, driven, returned, reuploads: {
      drive: driven.reuploads - before.reuploads, return: returned.reuploads - driven.reuploads,
    } });
  }
  const snapshots = [report.start, ...report.laps.flatMap(({ driven, returned }) => [driven, returned])];
  report.peakPhysicalGpuFootprintBytes = Math.max(...snapshots.map(sample => sample.physicalFootprintBytes.GPU));
  console.log(JSON.stringify(report, null, 2));
  assert.deepEqual(errors, []);
  if (resident) {
    for (const { returned } of report.laps) {
      assert.equal(returned.releases, 0, "Resident textures must not be released");
      assert.equal(returned.reuploads, 0, "Resident textures must not be reuploaded");
    }
  } else {
    for (const { driven, returned, reuploads } of report.laps) {
      assert.equal(returned.bytes, report.start.bytes, "Return to Envi must restore the starting byte count");
      assert.equal(returned.count, report.start.count, "Return to Envi must restore the starting texture count");
      assert.ok(returned.releases > driven.releases, "Return must release the cold textures");
      assert.ok(reuploads.drive + reuploads.return > 0, "The lap must re-upload a previously used texture");
    }
  }
} finally {
  try {
    await server?.close();
  } finally {
    await vite.close();
  }
}
