import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mapHit, mapXY } from "./src/game/map";
import { CARBOU_DATA } from "./datapath";

const modules = readFileSync(`${CARBOU_DATA}/DATA/MODULES.INI`, "latin1");
const start = (s: string) => {
  const m = modules.match(new RegExp(`\\[${s}\\][^\\[]*?InPosition\\s*=\\s*([-\\d.]+),[-\\d.]+,([-\\d.]+)`))!;
  return mapXY(+m[1], +m[2]);
};

test("each place's start lands on or beside its map box (FUN_00404860 scale 0.9398)", () => {
  const far = { x: 600, y: 390 };
  // start -> the KADCA line of the box within 25 px
  for (const [place, line] of [["Envi", "KADCA20"], ["Ville", "KADCA11"], ["Chateau", "KADCA08"], ["Espace", "KADCA09"],
    ["Labo", "KADCA10"], ["Ferme", "KADCA07"], ["Garage", "KADCA05"], ["Circuit", "KADCA06"]]) {
    const p = start(place);
    let found = false;
    for (let dx = -25; dx <= 25 && !found; dx += 5) for (let dy = -25; dy <= 25 && !found; dy += 5)
      found = mapHit(p.x + dx, p.y + dy, far, false) === line;
    assert.ok(found, `${place} at ${JSON.stringify(p)}`);
  }
});

test("map taps: the car, the door, and no level button during the race", () => {
  const car = mapXY(0, 0);
  assert.deepEqual(car, { x: 320, y: 200 });
  assert.equal(mapHit(325, 195, car, false), "KADCA04");
  assert.equal(mapHit(600, 440, car, false), "quitter");
  assert.equal(mapHit(600, 440, car, true), "quitter"); // the door always closes the map
  assert.equal(mapHit(300, 440, car, false), "niveau");
  assert.equal(mapHit(300, 440, car, true), null);
  assert.equal(mapHit(500, 440, car, false), "aide");
});
