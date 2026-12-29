// From the project root: npm run build, then node tools/drive-proof.mjs with data on :8737.
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { webkit } from "playwright";
import { productionRoutes } from "./benchmark-webkit.mjs";
import { installSilentAudio } from "./replay-native.mjs";

const origin = "http://127.0.0.1:8737";
const data = new URL("../../adibou-carbou/gamedata/adibou2/sciences/APPLI_05/CONDUITE/QUADS/", import.meta.url);
const tolerance = 0.00001;
async function readOriginal(name, file) {
  const [original, served] = await Promise.all([
    file,
    fetch(`${origin}/gamedata/QUADS/${name}`),
  ]);
  assert.ok(served.ok, `${name}: data server returned ${served.status}`);
  assert.ok(original.equals(Buffer.from(await served.arrayBuffer())), `${name}: served data differs from original`);
  return original.toString("utf8");
}

const [vrt, qad] = await Promise.all([
  readOriginal("ROUTE85.VRT", readFile(new URL("ROUTE85.VRT", data))),
  readOriginal("RCARBOU.QAD", readFile(new URL("RCARBOU.QAD", data))),
]);
const rows = (text, tag) => text.split(/\r?\n/).map(line => line.trim().split(/\s+/))
  .filter(([kind]) => kind === tag).map(row => row.slice(1).map(Number));
const vertices = rows(vrt, "v");
const faces = rows(qad, "f");
assert.equal(vertices.length, 990);
assert.equal(faces.length, 498);
const outline = faces.map(([a, b, c, d]) => [a, b, d, c].map(index => vertices[index]));

// Count horizontal ray crossings. Accept points within the rounding tolerance of an edge.
function contains(polygon, { x, z }) {
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i], [bx, bz] = polygon[(i + 1) % polygon.length];
    const dx = bx - ax, dz = bz - az, lengthSquared = dx * dx + dz * dz;
    const t = lengthSquared ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lengthSquared)) : 0;
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) <= tolerance) return true;
    if ((az > z) !== (bz > z) && x < ax + ((z - az) * dx) / dz) inside = !inside;
  }
  return inside;
}

const matchingFaces = point => outline.flatMap((polygon, index) => contains(polygon, point) ? [index] : []);
const last = frames => frames.at(-1);
const displacement = (a, b) => [b.x - a.x, b.z - a.z];
const headingVector = heading => [Math.sin(heading), Math.cos(heading)];
function near(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected}, got ${actual}`);
}

const browser = await webkit.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await page.addInitScript(installSilentAudio);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await productionRoutes(page);
  const pho = "[DEV]\nLieu=666\nCouleurVoiture=4\nEssence=10000";
  await page.goto(`${origin}/game.html?pho=${encodeURIComponent(pho)}`);
  await page.waitForFunction(() => window.carbou?.fps > 0, null, { timeout: 90000 });
  const bundle = await page.evaluate(() => [...document.scripts].map(script => script.src)
    .find(src => new URL(src || location.href).pathname.startsWith("/assets/game-")));
  assert.ok(bundle, "Expected the production game bundle");
  const shots = await mkdtemp("screenshots/m1b-road-");
  console.log(`WebKit ${browser.version()}, 1024×768, ${bundle}, ${shots}`);
  const start = await page.evaluate(() => {
    const { state, car3, phys } = window.carbou;
    const probe = window.driveProof = {
      sample: () => ({ x: car3.x, y: car3.y, z: car3.z, h: car3.h, speed: phys.speed,
        distance: state.distance, wall: state.wallTicks }),
    };
    // Sample every tick, including when one animation frame runs more than one tick.
    let distance = state.distance;
    Object.defineProperty(state, "distance", {
      get: () => distance,
      set(value) {
        distance = value;
        if (!probe.remaining) return;
        probe.frames.push(probe.sample());
        if (--probe.remaining === 0) state.frozen = true;
      },
    });
    state.frozen = true;
    return probe.sample();
  });

  async function drive(name, ticks, keys, fixture) {
    await page.evaluate(fixture => {
      const { phys, teleport } = window.carbou;
      if (fixture) {
        teleport(...fixture.pose);
        phys.speed = fixture.speed ?? 0.6;
        phys.wheel = 0;
      }
    }, fixture);
    for (const key of keys) await page.keyboard.down(key);
    try {
      await page.evaluate(ticks => {
        const probe = window.driveProof;
        probe.frames = [probe.sample()];
        probe.remaining = ticks;
        window.carbou.state.frozen = false;
      }, ticks);
      await page.waitForFunction(() => window.driveProof.remaining === 0, null, { timeout: 30000 });
    } finally {
      for (const key of keys) await page.keyboard.up(key);
    }
    const frames = await page.evaluate(() => window.driveProof.frames);
    assert.equal(frames.length, ticks + 1, name);
    const coverage = frames.map(matchingFaces);
    assert.ok(coverage.every(faces => faces.length > 0),
      `${name}: outside original road at sample ${coverage.findIndex(faces => !faces.length)}`);
    await page.screenshot({ path: `${shots}/${name}.png` });
    console.log(name, {
      ticks, faces: [...new Set(coverage.flat())],
      walls: last(frames).wall - frames[0].wall, distance: last(frames).distance - frames[0].distance,
    });
    return frames;
  }

  const fromStart = await drive("envi-up", 60, ["ArrowUp"]);
  const startFaces = matchingFaces(fromStart[0]);
  assert.ok(fromStart.some(frame => matchingFaces(frame).every(face => !startFaces.includes(face))),
    "Up must drive into a different road quad from the spawn");

  const aligned = await drive("envi-aligned", 30, ["ArrowUp"], { pose: [start.x, start.z, 156.65], speed: 0 });
  const travel = (frames, measure) => frames.slice(1).reduce((sum, frame, i) => sum + measure(frames[i], frame), 0);
  assert.equal(aligned.findIndex(frame => frame.speed >= 0.6 - tolerance), 15, "Ticks to top speed");
  assert.equal(last(aligned).wall, aligned[0].wall, "No wall on the aligned drive");
  near(travel(aligned, (a, b) => Math.hypot(...displacement(a, b))), 13.8, "Aligned planar travel");
  near(last(aligned).distance - aligned[0].distance,
    travel(aligned, (a, b) => Math.hypot(...displacement(a, b), b.y - a.y)), "Aligned distance");

  const [hillStart, hillEnd] = await drive("hill", 1, ["ArrowUp"], { pose: [-107.902687, 92.167133, 30.008681] });
  const heightChange = hillEnd.y - hillStart.y;
  assert.ok(Math.abs(heightChange) > 0.04, "The car must follow the hill");
  near(hillEnd.distance - hillStart.distance, Math.hypot(0.6, heightChange), "Hill distance includes height");

  for (const [direction, sign] of [["Left", -1], ["Right", 1]]) {
    const turn = await drive(direction.toLowerCase(), 3, ["ArrowUp", `Arrow${direction}`],
      { pose: [start.x, start.z, 156.65] });
    for (const [i, after] of turn.slice(1).entries()) {
      const before = turn[i], wanted = headingVector(before.h).map(value => value * 0.6);
      assert.equal(after.wall, before.wall, `${direction}: no boundary hit`);
      assert.ok(sign * (after.h - before.h) > 0.01, `${direction}: heading must turn with the key`);
      near(Math.hypot(after.x - before.x - wanted[0], after.z - before.z - wanted[1]), 0,
        `${direction}: move along the old heading`);
    }
    console.log(`${direction} heading change (rad):`, last(turn).h - turn[0].h);
  }

  const [a, b, c, d] = faces[60].map(index => vertices[index]);
  const sideHeading = Math.atan2(c[0] - a[0], c[1] - a[1]);
  const tangent = headingVector(sideHeading);
  const startNearSide = [0, 1].map(i => 0.475 * (a[i] + c[i]) + 0.025 * (b[i] + d[i]));
  const [before, after] = await drive("side-slide", 12, ["ArrowUp"],
    { pose: [...startNearSide, (sideHeading - 0.65) * 180 / Math.PI] });
  const wanted = headingVector(before.h).map(value => value * 0.6);
  const projected = (wanted[0] * tangent[0] + wanted[1] * tangent[1]) * 0.9;
  const [dx, dz] = displacement(before, after);
  assert.deepEqual(matchingFaces(before), [60], "Slide must start inside the source quad");
  assert.deepEqual(matchingFaces({ x: before.x + wanted[0], z: before.z + wanted[1] }), [],
    "The free move would cross the original road boundary");
  assert.equal(after.wall - before.wall, 1, "First tick must hit the side");
  assert.ok(projected > 0.25, "The hit must slide forward");
  near(Math.hypot(dx - projected * tangent[0], dz - projected * tangent[1]), 0, "Slide follows the side");
  assert.ok(Math.abs(after.h - sideHeading) < Math.abs(before.h - sideHeading), "Wall turns the car toward the side");
  console.log("First side hit: forward slide", Math.hypot(dx, dz));
  assert.deepEqual(errors, [], "No page exceptions");
} finally {
  await browser.close();
}
