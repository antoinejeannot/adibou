// From the project root: node tools/replay-native.mjs [straight|wall|straight102|cancel|tunnel|windshield-envi|case.json]
// Pass a guest trace after "tunnel" to replay its observed inputs and match its screenshot frames.
// A custom file is { "name": "...", "steps": [{ "keys": ["ArrowUp"], "ticks": 30 },
//   { "tap": "door", "ticks": 1 }, { "tap": "oui" }] }. Omitted keys stay held.
// Set "idleTicks" to align a custom case with the guest startup. Custom cases default to 0.
// Taps can also be [x, y] in 1024x768 pixels. Use "mark": "route-end" before a raw door tap.
// Actions run before their ticks. Allow one tick after the door to capture the rendered dialog.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { webkit } from "playwright";
import { productionRoutes } from "./benchmark-webkit.mjs";
import { compareWindshieldFiles } from "./windshield.mjs";

const origin = "http://127.0.0.1:8737";
const viewport = { width: 1024, height: 768 };
const frameMs = 66;
const taps = { door: [901, 695], oui: [396, 410], non: [632, 410], radio: [90 * 1.6, 380 * 1.6] };
const quit = [{ tap: "door", ticks: 1 }, { tap: "oui" }];
// Guest profile and three idle ticks: .m1b/instrument/exact30.json, summary.pho and firstUp.frame.
const before = "[DEV]\r\nFirsttime=0\r\nLieu=666\r\nEssence=10000\r\nKlaxon=1\r\nCouleurVoiture=4\r\nEtatVoiture=100\r\nMaquette=0\r\nNiveau=1\r\n[CONDUITE]\r\n";
export const straight = { name: "straight", idleTicks: 3, steps: [{ keys: ["ArrowUp"], ticks: 30 }, ...quit] };
export const wall = { name: "wall", idleTicks: 3, steps: [
  { keys: ["ArrowUp", "ArrowRight"], ticks: 12 }, { keys: ["ArrowUp"], ticks: 90 }, ...quit,
] };
// Guest comparison traces: .m1b/instrument/{straight,cancel}.json.
export const straight102 = { name: "straight102", idleTicks: 4, steps: [{ keys: ["ArrowUp"], ticks: 102 }, ...quit] };
export const cancel = { name: "cancel", idleTicks: 4, steps: [
  { keys: ["ArrowUp"], ticks: 30 }, { tap: "door", ticks: 1 }, { tap: "non", keys: [], ticks: 18 }, ...quit,
] };

const tunnelReference = ".m2a/guest/run-wziHn6/trace.json";
const wallVisual = ".m2a/guest/run-mFxr9O/trace.json";
const straightVisual = ".m2a/guest/run-nGPUK3/trace.json";
const latePhaseMs = frameMs - 0.01;
const lateDoorCases = new Set(["wall", "straight102", "tunnel"]);
const controlledDoorActor = {
  drivingFrame: 275, guestFrame: 285, reason: "2b: actor above the signs",
  evidenceRectangle: [354, 88, 536, 217],
};
const presentedActors = {
  "present-270.png": { drivingFrame: 270, guestFrame: 280, reason: "2b: ghost sprite and sparkles",
    rectangles: [[440, 256, 490, 280], [376, 280, 552, 328], [390, 328, 540, 376], [364, 376, 544, 424], [412, 424, 495, 436]],
    rgbColors: [[247, 223, 123], [90, 65, 132]],
  },
  "present-275.png": { drivingFrame: 275, guestFrame: 285, reason: "2b: ghost sprite and sparkles",
    rectangles: [[441, 236, 487, 248], [334, 248, 588, 312], [380, 312, 541, 344], [396, 344, 536, 424], [411, 424, 509, 436]],
    rgbColors: [[247, 223, 123], [90, 65, 132], [49, 8, 8]],
  },
};
// Pixel bounds in the 1024x768 guest PNGs that visibly contain these deferred actors.
const deferredActors = {
  "6.png": { drivingFrame: 256, guestFrame: 266, reason: "2b: translucent road ghost", rectangles: [
    [465, 212, 528, 235], [438, 235, 549, 319], [382, 257, 438, 299],
    [549, 250, 590, 322], [429, 319, 558, 390], [450, 390, 537, 406],
  ] },
  "7.png": { drivingFrame: 270, guestFrame: 280, reason: "2b: white actor sparkles", rectangles: [
    [559, 188, 576, 205], [548, 195, 552, 200], [444, 201, 457, 210], [423, 209, 432, 214],
    [559, 210, 561, 213], [457, 213, 461, 218], [488, 217, 506, 255], [392, 230, 403, 239],
    [546, 243, 549, 246], [389, 246, 393, 249], [486, 248, 489, 251], [507, 251, 511, 257],
    [537, 256, 544, 262], [532, 265, 536, 270], [374, 272, 383, 279], [463, 272, 468, 277],
    [472, 280, 475, 284], [613, 296, 623, 299], [377, 297, 380, 299], [600, 302, 602, 308],
    [570, 313, 577, 320], [414, 324, 423, 331], [578, 372, 582, 378], [516, 376, 522, 381],
    [430, 379, 446, 396], [579, 383, 590, 394], [452, 387, 456, 391],
  ] },
};

function completedPresentations(guest) {
  const references = (guest.config?.camera ? guest.config.present ?? [] : []).map(key => {
    const records = (guest.backReturns ?? []).filter(record => record.key === key &&
      Number.isSafeInteger(record.frame) && record.frame === record.completed &&
      Number.isInteger(record.result) && record.result >= 0 && record.result < 0x80000000);
    const presentation = records.length === 1 ? records[0] : null;
    return { label: `BackToFront ${key}`, file: `present-${key}.png`, presentation,
      capture: `present-${key}`, dialog: key === "door",
      drivingFrame: presentation ? presentation.completed - guest.first + 1 : undefined };
  });
  const lateMatchedShots = Object.fromEntries(references.filter(ref => ref.presentation && !ref.dialog)
    .map(ref => [ref.capture, ref.drivingFrame]));
  return { references, lateMatchedShots, presentedDoor: references.some(ref => ref.dialog && ref.presentation) };
}

export function tunnelCase(guest = JSON.parse(readFileSync(tunnelReference, "utf8"))) {
  const { dev, first, ticks, state, shots } = guest;
  const idleTicks = ticks.findIndex(tick => tick.frame === first);
  if (idleTicks < 0 || dev.Lieu !== 1) throw Error("Expected an instrumented Ferme trace with a first driving frame");
  const steps = [];
  for (const [index, tick] of ticks.slice(idleTicks).entries()) {
    if (tick.frame !== first + index || tick.ms !== frameMs ||
        ![0, 1, 2].includes(tick.pedal) || ![0, 1, 2].includes(tick.steer)) {
      throw Error(`Invalid guest driving tick ${tick.frame}`);
    }
    const keys = [[null, "ArrowUp", "ArrowDown"][tick.pedal], [null, "ArrowLeft", "ArrowRight"][tick.steer]].filter(Boolean);
    const previous = steps.at(-1);
    if (previous?.keys.join() === keys.join()) previous.ticks++;
    else steps.push({ keys, ticks: 1 });
  }
  const lamps = state.filter(row => row.frame >= first && row.headlightZ != null);
  const entry = lamps.findIndex(row => row.tunnel === 1);
  const fade = lamps.slice(entry + 1).find(row => row.tunnel === 1 && row.ramp === 0);
  const leave = lamps.slice(entry + 1).find(row => row.tunnel === 0);
  if (entry < 0 || !fade || !leave) throw Error("Guest trace has no complete tunnel entry, fade and exit");
  const relative = frame => frame - first + 1;
  const references = shots.map(({ label, filename, before, after, dialog = false }) => ({
    label, file: filename, frames: [before, after], dialog,
    capture: label === "door" ? (dialog ? "dialog" : "route-end-late") : `guest-frame-${after}`,
  }));
  const presented = completedPresentations(guest);
  const matchedShots = Object.fromEntries(references.filter(ref => ref.capture.startsWith("guest-frame-"))
    .map(ref => [ref.capture, relative(ref.frames[1])]));
  Object.assign(matchedShots, { before: relative(lamps[entry].frame - 1), inside: relative(lamps[entry].frame),
    "after-fade": relative(fade.frame), after: relative(leave.frame) });
  const radio = state.find(row => row.frame < first && row.radioOn === 1);
  const before = ["[DEV]", ...Object.entries(dev).map(([key, value]) => `${key}=${value}`), "[CONDUITE]", ""].join("\r\n");
  return { name: "tunnel", before, idleTicks, idleTap: radio ? "radio" : undefined,
    idleTapAfter: radio ? Math.max(0, radio.frame - ticks[0].frame) : 0,
    initialStation: radio?.savedStation, matchedShots, ...presented,
    references: presented.references.length ? presented.references : references, steps: [...steps, ...quit] };
}

export function installSilentAudio(deterministic = false) {
  const pending = new Map();
  const finish = source => {
    pending.delete(source);
    source.dispatchEvent(new Event("ended"));
  };
  // Keep the completion events used by gameplay. Never start a native source.
  const schedule = (source, delay) => {
    if (deterministic) pending.set(source, performance.now() + delay);
    else {
      if (pending.has(source)) clearTimeout(pending.get(source));
      pending.set(source, delay === Infinity ? null : setTimeout(() => finish(source), delay));
    }
  };
  AudioContext.prototype.resume = async () => {};
  AudioBufferSourceNode.prototype.start = function () {
    schedule(this, this.loop ? Infinity : (this.buffer?.duration ?? 0) * 1000);
  };
  AudioBufferSourceNode.prototype.stop = function () {
    if (pending.has(this)) schedule(this, 0);
  };
  if (deterministic) {
    Object.defineProperty(BaseAudioContext.prototype, "currentTime", { get: () => performance.now() / 1000 });
    window.completeSilentSources = (dispatch = true) => {
      const due = [...pending].filter(([, at]) => at <= performance.now());
      if (dispatch) for (const [source] of due) finish(source);
      return due.length > 0;
    };
  }
}

function installClock({ frameMs, idleTicks }) {
  let frame = 0, rafId = 0;
  const callbacks = new Map(), pending = new Set(), s8bOpens = [];
  let headlight, storm;
  const frameNumber = () => ({ absoluteFrame: frame, drivingFrame: frame - idleTicks });
  Object.defineProperty(performance, "now", { value: () => frame * frameMs });
  let radioDraw;
  Math.random = () => {
    const draw = radioDraw ?? 0.5;
    radioDraw = undefined;
    return draw;
  };
  window.requestAnimationFrame = callback => (callbacks.set(++rafId, callback), rafId);
  window.cancelAnimationFrame = id => callbacks.delete(id);

  const fetchAsset = window.fetch.bind(window);
  window.fetch = (url, ...args) => {
    const path = new URL(url, location.href).pathname;
    const request = fetchAsset(url, ...args);
    if (!/\.(s8b|tac)$/i.test(path)) return request;
    if (/\/(?:KAD|KOR)[^/]*\.S8B$/i.test(path)) s8bOpens.push({ ...frameNumber(), path });
    // Let asset reads that affect gameplay settle before the next input or tick.
    const loaded = request.then(async response => {
      const bytes = await response.arrayBuffer();
      response.arrayBuffer = async () => bytes;
      return response;
    });
    pending.add(loaded);
    loaded.then(() => pending.delete(loaded), () => pending.delete(loaded));
    return loaded;
  };

  window.replay = {
    tuneRadioDraw(station) {
      radioDraw = station === undefined ? undefined : (station - 0.5) / 6;
    },
    observeGame() {
      const { scene } = window.carbou;
      headlight = scene.getObjectByName("ThePhares");
      storm = scene.getObjectByName("TheStorm");
    },
    async settle() {
      do {
        window.completeSilentSources();
        await Promise.all([...pending]);
        await new Promise(resolve => setTimeout(resolve, 0));
      } while (pending.size || window.completeSilentSources(false));
    },
    draw(advance, phaseMs = 0) {
      if (advance) frame++;
      const ids = [...callbacks.keys()];
      if (!ids.length) throw Error("No queued game frame");
      for (const id of ids) {
        const callback = callbacks.get(id);
        callbacks.delete(id);
        callback?.(performance.now() + phaseMs);
      }
    },
    sample() {
      const { state, car3, phys, keys, pads, camera, events, corridor } = window.carbou;
      const direction = camera.getWorldDirection(camera.position.clone());
      return {
        ...frameNumber(), timeMs: performance.now(), speedPerTick: phys.speed, speedPerSecond: phys.speed * 1000 / frameMs,
        fuel: state.fuel, distance: state.distance, keys: [...keys].sort(), pads: { ...pads },
        position: { x: car3.x, y: car3.y, z: car3.z }, carHeadingDeg: car3.h * 180 / Math.PI,
        cameraHeadingDeg: Math.atan2(direction.x, -direction.z) * 180 / Math.PI,
        zone: events.current, quad: corridor.cur, wallTicks: state.wallTicks, ask: state.ask, exited: !!state.exited,
        tunnel: state.tunnel ?? null, viewZone: state.viewZone ?? null, punctureDistance: state.punctureDistance ?? null,
        headlightZ: headlight?.position.z ?? null,
        stormVisible: storm ? storm.visible && Math.max(storm.color.r, storm.color.g, storm.color.b) > 0 : null,
        radioStation: state.radioStation ?? null, savedStation: state.savedStation ?? null,
        s8bOpens: s8bOpens.splice(0),
      };
    },
  };
  window.addEventListener("carbou-exit", event => { window.replay.exit = event.detail; });
}

export async function sampleAtEndOfTick(page, screenshotOptions) {
  // Render the current pose without advancing the simulation clock or crossing into the next tick.
  await page.evaluate(phaseMs => replay.draw(false, phaseMs), latePhaseMs);
  return page.screenshot(screenshotOptions);
}

export async function runReplay(browser, {
  name, steps, idleTicks = 0, idleTap, idleTapAfter = 0, initialStation, matchedShots, lateMatchedShots = {},
  presentedDoor, before: pho = before,
}, { filePrefix, dir, dataOrigin = origin } = {}) {
  if (typeof name !== "string" || !Array.isArray(steps)) throw Error("Expected a case name and steps");
  if (!Number.isSafeInteger(idleTicks) || idleTicks < 0) throw Error("Invalid idle tick count");
  const page = await browser.newPage({ viewport, hasTouch: true, deviceScaleFactor: 1 });
  const report = { name, idleTicks, idleTap, idleTapAfter, initialStation, matchedShots, browserVersion: browser.version(),
    viewport, frameMs, before: pho, steps, ticks: [], actions: [], screenshots: {}, screenshotFrames: {}, errors: [] };
  const snapshot = () => page.evaluate(async () => { await replay.settle(); return replay.sample(); });
  let rafOffsetMs = 0;
  const shot = async (label, late = false, redraw = false) => {
    if (!dir) return;
    const row = report.ticks.at(-1);
    const file = `${filePrefix}-${label}-abs-${row.absoluteFrame}-drive-${row.drivingFrame}.png`;
    const options = { path: join(dir, file), timeout: 10000 };
    if (late && (!rafOffsetMs || redraw)) {
      await sampleAtEndOfTick(page, options);
      rafOffsetMs = latePhaseMs;
    } else await page.screenshot(options);
    report.screenshots[label] = file;
    report.screenshotFrames[label] = { absoluteFrame: row.absoluteFrame, drivingFrame: row.drivingFrame, rafOffsetMs };
  };
  // Capture all phase-zero shots at this tick before moving RAF forward.
  const lateShots = [];
  const queueLateShots = row => {
    for (const [label, frame] of Object.entries(lateMatchedShots)) if (frame === row.drivingFrame) lateShots.push(label);
  };
  const flushLateShots = async () => {
    for (const label of lateShots.splice(0)) await shot(label, true);
  };
  page.on("pageerror", error => report.errors.push(String(error)));
  try {
    // The benchmark routes use :8737. Rebase their matchers for the isolated test server.
    await productionRoutes(dataOrigin === origin ? page : {
      route(matcher, handler) {
        return page.route(typeof matcher === "string" ? matcher.replace(origin, dataOrigin) :
          url => url.origin === dataOrigin && matcher(new URL(url.pathname + url.search, origin)), handler);
      },
    });
    await page.addInitScript(installSilentAudio, true);
    await page.addInitScript(installClock, { frameMs, idleTicks });
    await page.goto(`${dataOrigin}/game.html?shot&pho=${encodeURIComponent(pho)}`);
    await page.waitForFunction(() => window.carbou, null, { polling: 50, timeout: 90000 });
    report.productionScripts = await page.evaluate(() => [...document.scripts].map(script => new URL(script.src).pathname));
    if (!report.productionScripts.some(path => path.startsWith("/assets/"))) throw Error("Expected the production bundle");
    await page.evaluate(async () => { replay.observeGame(); await replay.settle(); replay.draw(false); });
    const start = await snapshot();
    report.ticks.push(start);
    if (name === "tunnel" && [start.tunnel, start.punctureDistance, start.headlightZ].includes(null)) {
      throw Error("The production bundle is missing the tunnel, puncture or ThePhares probe");
    }
    await shot("start");
    queueLateShots(start);
    const held = new Set();
    const idle = [{ ticks: idleTicks - idleTapAfter, tap: idleTap }];
    if (idleTapAfter) idle.unshift({ ticks: idleTapAfter });
    for (const [step, { keys, ticks = 0, tap, mark }] of [...idle, ...steps].entries()) {
      if (!Number.isSafeInteger(ticks) || ticks < 0) throw Error(`Invalid tick count at step ${step}`);
      if ((tap === "door" || mark === "route-end") && !report.screenshots["route-end"]) await shot("route-end");
      if (tap === "door" && lateDoorCases.has(name) && !report.screenshots["route-end-late"]) lateShots.push("route-end-late");
      await flushLateShots();
      if (keys !== undefined) {
        if (!Array.isArray(keys) || !keys.every(key => typeof key === "string")) throw Error(`Invalid keys at step ${step}`);
        for (const key of held) if (!keys.includes(key)) { await page.keyboard.up(key); held.delete(key); }
        for (const key of keys) if (!held.has(key)) { await page.keyboard.down(key); held.add(key); }
      }
      if (tap !== undefined) {
        const point = typeof tap === "string" && Object.hasOwn(taps, tap) ? taps[tap] : tap;
        if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) throw Error(`Invalid tap at step ${step}`);
        const tune = tap === "radio" && [1, 2, 3, 4, 5, 6].includes(initialStation);
        if (tune) await page.evaluate(station => replay.tuneRadioDraw(station), initialStation);
        await page.touchscreen.tap(...point);
        if (tune) await page.evaluate(() => replay.tuneRadioDraw());
      }
      if (keys !== undefined || tap !== undefined) report.actions.push({ step, tap, ...await snapshot() });
      if (tap === "door" && presentedDoor && !report.screenshots["present-door"]) {
        await shot("present-door", true, true);
      }
      for (let count = 0; count < ticks; count++) {
        await flushLateShots();
        await page.evaluate(() => replay.draw(true));
        rafOffsetMs = 0;
        const row = await snapshot();
        report.ticks.push(row);
        if ([0, 30, 102].includes(row.drivingFrame)) await shot(`frame-${row.drivingFrame}`);
        if (name === "wall" && row.drivingFrame === 6) await shot("approach");
        if (name === "wall" && row.drivingFrame === 14) await shot("wall");
        if (row.ask && !report.screenshots.dialog) await shot("dialog");
        if (matchedShots) {
          for (const [label, frame] of Object.entries(matchedShots)) if (frame === row.drivingFrame) await shot(label);
        }
        queueLateShots(row);
      }
    }
    if (!report.screenshots["route-end"]) await shot("route-end");
    await flushLateShots();
    report.exit = await page.evaluate(() => replay.exit ?? null);
    if (report.exit) await shot("exit");
    if (steps.some(step => step.tap === "door") && steps.at(-1)?.tap === "oui" &&
        report.exit?.conduite.QuitteVolontaire !== "1") throw Error("Door and Oui did not end the drive");
    if (report.errors.length) throw Error(report.errors.join("\n"));
    return report;
  } finally {
    await page.close();
  }
}

export function auditReplayWindshields(report, references, referenceDir, captureDir) {
  return references.map(({ label, file, capture, frames, dialog, presentation, drivingFrame }) => {
    const expected = join(referenceDir, file);
    const result = { label: label ?? file, expected, guestFrames: frames, presentation, nativeFrame: report.screenshotFrames[capture] };
    try {
      if (presentation === null) throw Error("Missing unique successful BackToFront return at the captured frame");
      if (!report.screenshots[capture]) throw Error(`Missing native capture ${capture}`);
      if (presentation && (result.nativeFrame.drivingFrame !== drivingFrame || result.nativeFrame.rafOffsetMs !== latePhaseMs)) {
        throw Error("Native capture does not match the completed guest frame");
      }
      const actual = join(captureDir, report.screenshots[capture]);
      const fixture = basename(referenceDir);
      const observed = fixture === "run-15vpTY" ? deferredActors[file]
        : fixture === "run-zXT4Y7" && file === "8.png" ? controlledDoorActor
        : fixture === "run-wziHn6" ? presentedActors[file] : undefined;
      const guestFrame = presentation?.completed ?? frames?.[0];
      const actor = observed?.guestFrame === guestFrame && observed?.drivingFrame === result.nativeFrame?.drivingFrame ? observed : undefined;
      return { ...result, actual, ...compareWindshieldFiles(expected, actual, { dialog, actor }) };
    } catch (error) {
      return { ...result, pass: false, error: String(error) };
    }
  });
}

async function localData() {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    configLoader: "runner",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const server = createServer(vite.middlewares);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    async close() {
      await new Promise(resolve => server.close(resolve));
      await vite.close();
    },
  };
}

async function main() {
  const builtIns = { straight, wall, straight102, cancel };
  const argument = process.argv[2];
  const isTunnel = argument === "tunnel";
  const isEnviAudit = argument === "windshield-envi";
  const useLocalData = isTunnel || isEnviAudit;
  const cases = Object.entries(builtIns).filter(([name]) => !argument || name === argument);
  if (isTunnel) {
    const tracePath = process.argv[3] ?? tunnelReference;
    const scenario = tunnelCase(JSON.parse(readFileSync(tracePath, "utf8")));
    cases.push(["tunnel", scenario, scenario.references, dirname(tracePath)]);
  } else if (isEnviAudit) {
    cases.push(["envi-idle", { name: "envi-idle", idleTicks: 3, steps: [] },
      [{ file: "boxedwine-start.png", capture: "frame-0" }], "screenshots/oracle-envi-2026-12-26T09-11-16.055Z"]);
    for (const [scenario, tracePath] of [[wall, wallVisual], [straight102, straightVisual]]) {
      const presented = completedPresentations(JSON.parse(readFileSync(tracePath, "utf8")));
      const referenceDir = dirname(tracePath);
      if (scenario === wall && !existsSync(join(referenceDir, "present-door.png"))) {
        presented.presentedDoor = false;
        presented.references = presented.references.filter(ref => !ref.dialog);
        console.log("Wall: present-door.png is unavailable. Use the synchronized pre-dialog frame 102.");
      }
      cases.push([scenario.name, { ...scenario, ...presented }, presented.references, referenceDir]);
    }
  } else if (!cases.length) cases.push(["custom", JSON.parse(readFileSync(argument, "utf8"))]);
  const stamp = `${new Date().toISOString().replaceAll(":", "-")}-${process.pid}`;
  const dir = useLocalData ? join(".m2a/native", stamp) : join("screenshots", `m1b-native-${stamp}`);
  mkdirSync(dir, { recursive: true });
  console.log(`Proof: ${dir}`);
  const reports = [];
  const data = useLocalData ? await localData() : null;
  let browser;
  try {
    browser = await webkit.launch();
    for (const [filePrefix, scenario, references, referenceDir] of cases) {
      const report = await runReplay(browser, scenario, { filePrefix, dir, dataOrigin: data?.origin });
      reports.push(report);
      if (references) {
        report.windshield = auditReplayWindshields(report, references, referenceDir, dir);
        for (const comparison of report.windshield) {
          const whole = comparison.regions?.[0];
          console.log(JSON.stringify({ label: comparison.label, frame: comparison.nativeFrame?.drivingFrame,
            pass: comparison.pass, guestLuma: whole?.expected.luma, nativeLuma: whole?.actual.luma,
            histogramDelta: whole?.delta.histogram, failedRegions: comparison.regions?.filter(row => row.failed.length).map(row => row.region),
            error: comparison.error }));
          if (!comparison.pass) process.exitCode = 1;
        }
      }
      console.log(JSON.stringify({ case: report.name, ticks: report.ticks.length - 1, conduite: report.exit?.conduite }));
    }
  } finally {
    writeFileSync(join(dir, "trace.json"), JSON.stringify(reports, null, 2));
    await browser?.close();
    await data?.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
