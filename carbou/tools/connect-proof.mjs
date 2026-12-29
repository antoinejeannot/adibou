// Every place connects: node --import tsx tools/connect-proof.mjs [from-to ...]   (dev server on :8737)
// WebKit 1024x768, standalone loop (?loop=1). An in-page autopilot plans on the road quads (ROUTE85 + RCARBOU) to the
// destination's gate zone (PLANINTER 9 + slot), steers through the keys Set the keyboard fills, answers "Non" at
// other gates (and re-plans from the place's start), "Oui" at the destination, records the tick and the exit Lieu,
// taps the arrival card, and checks the next drive starts at that place and moves.
import { readFileSync } from "node:fs";
import { webkit } from "playwright";
import { decodeBmp } from "../src/formats/bmp.ts";
import { QuadCorridor } from "../src/game/road.ts";
import { parseIni } from "../src/formats/text.ts";
import { installSilentAudio } from "./replay-native.mjs";
import { CARBOU_DATA } from "../datapath.ts";

const D = `${CARBOU_DATA}/`;
const road = new QuadCorridor(readFileSync(D + "QUADS/ROUTE85.VRT", "latin1"), readFileSync(D + "QUADS/RCARBOU.QAD", "latin1"));
const bmp = readFileSync(D + "MAP/PLANINTER.BMP"), inter = decodeBmp(bmp.buffer.slice(bmp.byteOffset, bmp.byteOffset + bmp.length));
const modules = parseIni(readFileSync(D + "DATA/MODULES.INI", "latin1"));
const zoneAt = (x, z) => {
  const s = inter.width * 0.0023496239446103573, px = inter.width / 2 + Math.trunc(x * s), py = inter.height / 2 - Math.trunc(z * s);
  return px < 0 || py < 0 || px >= inter.width || py >= inter.height ? 0 : inter.indices[py * inter.width + px];
};
const V = road.v, quads = [];
for (let f = 0; f < road.count; f++) {
  const idx = [...road.q.subarray(f * 4, f * 4 + 4)];
  const pts = idx.map((i) => [V[i * 2], V[i * 2 + 1]]);
  const c = [pts.reduce((s, p) => s + p[0], 0) / 4, pts.reduce((s, p) => s + p[1], 0) / 4];
  // sample a 5x5 grid of the quad: the gate points of each zone (the last quad is aimed at its gate point)
  const hits = {};
  for (let a = 0.1; a < 1; a += 0.2) for (let b = 0.1; b < 1; b += 0.2) {
    const x = pts[0][0] + (pts[1][0] - pts[0][0]) * a + (pts[2][0] - pts[0][0]) * b + (pts[0][0] - pts[1][0] - pts[2][0] + pts[3][0]) * a * b;
    const z = pts[0][1] + (pts[1][1] - pts[0][1]) * a + (pts[2][1] - pts[0][1]) * b + (pts[0][1] - pts[1][1] - pts[2][1] + pts[3][1]) * a * b;
    const zone = zoneAt(x, z);
    if (zone >= 10 && zone <= 17) hits[zone] ??= [x, z];
  }
  quads.push({ c, nb: road.nb[f] ?? [], zones: Object.keys(hits).map(Number), hits });
}
const SLOT = { 1: ["Envi", 666], 2: ["Ville", 3], 3: ["Chateau", 2], 4: ["Espace", 5], 5: ["Labo", 4], 6: ["Ferme", 1], 7: ["Garage", 51], 8: ["Circuit", 7] };
const pho = (slot) => `[DEV]\r\nLieu=${SLOT[slot][1]}\r\nFirstTime=0\r\nEssence=10000\r\nEtatVoiture=100\r\nKlaxon=1\r\nCouleurVoiture=4\r\nNiveau=1\r\n`;
for (let s = 1; s <= 8; s++) if (!quads.some((q) => q.zones.includes(9 + s))) throw Error(`no quad in gate zone of slot ${s}`);

const args = process.argv.slice(2);
const routes = args.length ? args.map((a) => a.split("-").map(Number)) :
  [[1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7], [1, 8], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 1], [8, 1]];

// Runs in the page: the autopilot.
function autopilot({ quads, target, limit }) {
  const { state, car3, corridor, keys, answer, phys } = window.carbou;
  const r = (window.route = { log: [], arrived: null, status: "driving", sign: 1, replans: 0 });
  let path = [], lastProgress = { t: 0, d: 0 }, reverse = 0;
  const plan = () => {
    r.replans++;
    const dist = new Map([[corridor.cur, 0]]), prev = new Map(), todo = [corridor.cur];
    while (todo.length) {
      todo.sort((a, b) => dist.get(a) - dist.get(b));
      const f = todo.shift();
      if (quads[f].zones.includes(9 + target)) {
        path = [f];
        while (prev.has(path[0])) path.unshift(prev.get(path[0]));
        return;
      }
      for (const n of quads[f].nb) {
        const d = dist.get(f) + Math.hypot(quads[n].c[0] - quads[f].c[0], quads[n].c[1] - quads[f].c[1]);
        if (d < (dist.get(n) ?? Infinity)) [dist.set(n, d), prev.set(n, f), todo.push(n)];
      }
    }
    path = [];
  };
  plan();
  r.planned = path.length;
  const timer = setInterval(() => {
    const t = window.carbou.ticks;
    if (state.exited) {
      r.arrived ??= { tick: Math.round(t), lieu: state.exited.conduite.Lieu };
      r.status = "exited";
      keys.clear();
      return clearInterval(timer);
    }
    if (state.ask) {
      keys.clear();
      if (state.ask.kind === "module") {
        const yes = state.ask.slot === target;
        r.log.push(`${Math.round(t)} gate ${state.ask.slot} ${yes ? "oui" : "non"}`);
        if (yes && target === 8) r.arrived = { tick: Math.round(t), lieu: "race" };
        answer(yes);
        if (yes && target === 8) {
          r.status = "race";
          return clearInterval(timer);
        }
        setTimeout(plan, 50);
      }
      return;
    }
    if (t > limit) {
      r.status = "timeout";
      r.diag = { x: car3.x.toFixed(1), z: car3.z.toFixed(1), h: car3.h.toFixed(2), cur: corridor.cur, i: path.indexOf(corridor.cur), len: path.length, walls: state.wallTicks, dist: state.distance.toFixed(0), sign: r.sign };
      keys.clear();
      return clearInterval(timer);
    }
    if (state.frozen) return;
    let i = path.indexOf(corridor.cur);
    if (i < 0) {
      plan();
      i = 0;
    }
    if (state.distance - lastProgress.d > 0.5) lastProgress = { t, d: state.distance };
    else if (t - lastProgress.t > 25 && reverse <= t) [reverse, lastProgress] = [t + 15, { t: t + 15, d: state.distance }];
    const last = i >= path.length - 1;
    const aim = (last ? quads[path.at(-1)]?.hits[9 + target] : quads[path[Math.min(i + 3, path.length - 1)]]?.c) ?? [car3.x, car3.z];
    let err = Math.atan2(aim[0] - car3.x, aim[1] - car3.z) - car3.h;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    keys.clear();
    if (reverse > t) {
      keys.add("ArrowDown");
      keys.add(err * r.sign > 0 ? "ArrowLeft" : "ArrowRight");
      return;
    }
    if (Math.abs(err) > 0.05) keys.add(err * r.sign > 0 ? "ArrowRight" : "ArrowLeft");
    keys.add(Math.abs(err) > 0.9 && phys.speed > (last ? 0.15 : 0.3) ? "ArrowDown" : "ArrowUp");
    if (window.TRACE && Math.round(t) % 20 === 0) r.log.push(JSON.stringify({ t: Math.round(t), x: +car3.x.toFixed(1), z: +car3.z.toFixed(1), h: +car3.h.toFixed(2), err: +err.toFixed(2), k: [...keys].join("+"), v: +phys.speed.toFixed(2), i, rev: reverse }));
  }, 20);
}

async function run([from, to]) {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await page.addInitScript(installSilentAudio);
  if (process.env.TRACE) await page.addInitScript(() => { window.TRACE = 1; });
  const url = `http://127.0.0.1:8737/game.html?loop=1&pho=${encodeURIComponent(pho(from))}`;
  const row = { route: `${SLOT[from][0]} → ${SLOT[to][0]}` };
  try {
    await page.goto(url);
    await page.waitForFunction(() => window.carbou?.fps > 0, null, { timeout: 90000 });
    // which way does ArrowRight turn the heading? (one probe drive, then back to the start)
    const sign = await page.evaluate(async () => {
      const { car3, keys } = window.carbou;
      const h0 = car3.h;
      keys.add("ArrowUp"); keys.add("ArrowRight");
      await new Promise((d) => setTimeout(d, 700));
      keys.clear();
      const s = Math.sign(car3.h - h0) || 1;
      window.carbou.placeAtSlot(window.carbou.state.slot);
      return s;
    });
    await page.evaluate(([q, to, s]) => { window.__ap = q; }, [quads, to, sign]);
    await page.evaluate(`(${autopilot})({ quads: window.__ap, target: ${to}, limit: ${process.env.LIMIT ?? 4000} }); window.route.sign = ${sign};`);
    await page.waitForFunction(() => window.route.status !== "driving", null, { timeout: 900000, polling: 250 });
    const r = await page.evaluate(() => window.route);
    Object.assign(row, { arrived: r.arrived?.tick ?? "-", exit: r.arrived?.lieu ?? r.status, gates: r.log.join("; "), replans: r.replans, diag: JSON.stringify(r.diag ?? "") });
    if (r.status === "exited") {
      await page.waitForSelector("#arrival", { timeout: 5000 });
      await page.mouse.click(512, 384);
      await page.waitForFunction(() => window.carbou?.fps > 0 && !window.carbou.state.exited, null, { timeout: 90000 });
      const after = await page.evaluate(async () => {
        const { dev, car3, state, keys } = window.carbou;
        const at = [car3.x, car3.z];
        keys.add("ArrowUp");
        await new Promise((d) => setTimeout(d, 1500));
        keys.clear();
        return { slot: dev.slot, lieu: new URLSearchParams(location.search).get("pho").match(/Lieu=(\d+)/)[1], at, moved: state.distance };
      });
      const inPos = modules[SLOT[to][0]].InPosition.split(",").map(Number);
      const atStart = Math.hypot(after.at[0] - inPos[0], after.at[1] - inPos[2]) < 0.01;
      row.restart = after.slot === to && atStart && after.moved > 1 ? `OK (Lieu=${after.lieu}, moved ${after.moved.toFixed(1)})` : `FAIL ${JSON.stringify(after)}`;
    } else if (r.status === "race") {
      // the circuit has no exit: "Oui" starts the race. Finish it at once, "Non" at "race again?", and drive.
      await page.waitForFunction(() => window.carbou.race.phase === "racing", null, { timeout: 120000 });
      await page.evaluate(() => (window.carbou.race.lapsDone = window.carbou.race.laps));
      await page.waitForFunction(() => window.carbou.state.ask?.kind === "race", null, { timeout: 120000 });
      await page.evaluate(() => window.carbou.answer(false));
      const after = await page.evaluate(async () => {
        const { keys, state, race } = window.carbou;
        const d = state.distance;
        keys.add("ArrowUp");
        await new Promise((r) => setTimeout(r, 1500));
        keys.clear();
        return { phase: race.phase, frozen: state.frozen, moved: state.distance - d };
      });
      row.restart = after.phase === "off" && !after.frozen && after.moved > 1 ? "race done, back at the gate, drives" : `FAIL ${JSON.stringify(after)}`;
    }
  } catch (e) {
    row.restart = `ERROR ${e.message.split("\n")[0]}`;
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify(row));
  return row;
}

const rows = [], queue = [...routes];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) rows.push(await run(queue.shift())); }));
console.table(rows);
