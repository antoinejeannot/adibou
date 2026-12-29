import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parsePth, Race, type RaceHost } from "./src/game/race";
import { CARBOU_DATA } from "./datapath";

const dir = `${CARBOU_DATA}/PATHES/`;
const lanes = new Map([0, 30, 50, 70, 100].map((l) => [l, parsePth(readFileSync(`${dir}CIRCUIT${l}.PTH`, "latin1"))]));

function harness(answers: boolean[]) {
  const said: string[] = [], videos: string[] = [];
  const s = { frozen: false, backs: 0, car: { x: 0, z: 0, h: 0 } };
  const host: RaceHost = {
    voice: async (c) => void said.push(c),
    video: async (v) => void videos.push(v),
    place: (x, _y, z, h) => (s.car = { x, z, h }),
    freeze: (on) => (s.frozen = on),
    ask: async () => answers.shift() ?? false,
    back: () => s.backs++,
    log: () => {},
  };
  let seed = 1;
  const rand = () => (seed = (seed * 214013 + 2531011) >>> 0) >>> 16 & 0x7fff; // MSVC rand()
  return { race: new Race(lanes, { min: 300, max: 480 }, 1, host, rand), said, videos, s };
}
const settle = () => new Promise((r) => setImmediate(r));

// Drive along the centre line at `speed` per tick, forward or backward, for `ticks`.
async function drive(h: ReturnType<typeof harness>, speed: number, ticks: number) {
  const { race } = h;
  let u = race.u;
  for (let t = 0; t < ticks && race.phase === "racing"; t++) {
    u = (u + speed + 158) % 158;
    const p = race.at(50, u);
    race.tick(p.x, p.z, true);
    await settle();
  }
}

test("PTH lines share their vertex count", () => {
  for (const p of lanes.values()) assert.equal(p.length, 158);
});

test("a level-1 race: intro, countdown, 2 laps, podium, then Non returns to driving", async () => {
  const h = harness([false]);
  await h.race.start();
  assert.deepEqual(h.said.slice(0, 6).map((c) => c.slice(0, 6)), ["KADNX1", "KADNX2", "KADNX2", "KADNX2", "KADNX2", "KADNX3"]);
  assert.equal(h.said[5], "KADNX30");
  assert.deepEqual(h.videos, ["DEPAR0", "DEPAR1", "DEPAR2", "DEPAR3", "DEPAR4"]);
  assert.equal(h.race.phase, "racing");
  assert.equal(h.s.frozen, false);
  assert.equal(h.race.laps, 2);
  for (const o of h.race.opponents) assert.ok(o.speed >= 0.3 && o.speed < 0.48);
  await drive(h, 0.9, 400); // ~1 vertex per tick, faster than everyone: first
  for (let i = 0; i < 5; i++) await settle();
  assert.equal(h.race.phase, "off");
  assert.equal(h.s.backs, 1);
  assert.equal(h.s.frozen, false);
  assert.ok(h.said.includes("KORNX20"), "one lap to go"); // laps 2, after lap 1: KORNX2(2 - 1 - 1)
  const tail = h.said.slice(h.said.indexOf("KORNX25"));
  assert.deepEqual(tail, ["KORNX25", "KADNX70", "KADNX60", "KADNX81"]);
  assert.ok(h.videos.includes("DANSE15"));
});

test("Oui to race again restarts from the countdown, and stays drivable", async () => {
  const h = harness([true, false]);
  await h.race.start();
  await drive(h, 0.9, 400);
  for (let i = 0; i < 5; i++) await settle();
  assert.equal(h.race.phase, "racing");
  assert.equal(h.race.lapsDone, 0);
  assert.equal(h.videos.filter((v) => v === "DEPAR4").length, 2);
  await drive(h, 0.9, 400);
  for (let i = 0; i < 5; i++) await settle();
  assert.equal(h.race.phase, "off");
});

test("a slow player finishes last, and the wrong way is said once", async () => {
  const h = harness([false]);
  await h.race.start();
  await drive(h, -0.3, 40);
  assert.equal(h.race.wrongWay, true);
  await drive(h, -0.3, 40);
  assert.equal(h.said.filter((c) => c === "KORRP03").length, 1);
  await drive(h, 0.15, 2400); // ~0.15 units/tick, slower than all opponents
  for (let i = 0; i < 5; i++) await settle();
  assert.equal(h.race.phase, "off");
  assert.ok(h.said.includes("KADNX73"));
  assert.ok(!h.videos.includes("DANSE15"));
});
