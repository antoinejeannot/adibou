import assert from "node:assert/strict";
import test from "node:test";
import { AccelWheel, parseVoitureUtil } from "./src/engine/car";
import { QuadCorridor } from "./src/game/road";

const firstQuad = "f 0 1 2 3";
const vertices = "v 0 0\nv 2 0\nv 0 2\nv 2 2\nv -1 4\nv 1 4";
const connected = `${firstQuad}\nnf 1 nf 1\nf 2 3 4 5\nnf 1 nf 0`;
const carParams = parseVoitureUtil("0.07, 0.005, 0.6, 0.04, 0.01, 0.04");

test("the car drives through the shared cross-section in either direction", () => {
  const road = new QuadCorridor(vertices, connected);
  assert.deepEqual(road.step(1, 1.8, 1, 2.4, 1), { x: 1, z: 2.4, yaw: 0, wall: false, blocked: false });
  assert.equal(road.cur, 1);
  assert.equal(road.step(1, 2.4, 1, 1.8, 1).wall, false);
  assert.equal(road.cur, 0);
});

test("a gap inside the next quad rejects travel without changing the current quad", () => {
  const road = new QuadCorridor(vertices, connected);
  const step = road.step(1, 1.8, 1, 2.4, 1, (_, z) => z < 2);
  assert.deepEqual(step, { x: 1, z: 1.8, yaw: 0, wall: false, blocked: true });
  assert.equal(road.cur, 0);
});

test("the car slides along the next side when it hits the outside of a bend at a seam", () => {
  const road = new QuadCorridor(vertices, connected);
  const result = road.step(0.25, 1.8, -0.4, 2.4, 1);
  assert.equal(result.wall, true);
  assert.equal(result.blocked, false);
  assert.ok(Math.abs(result.x - (-0.083)) < 1e-8);
  assert.ok(Math.abs(result.z - 2.466) < 1e-8);
  assert.equal(road.cur, 1);
});

test("a shallow wall hit steers by the minimum and retains the native dt factor", () => {
  const road = new QuadCorridor(vertices, firstQuad);
  const result = road.step(0.01, 0.5, -0.01, 1, 1.5);
  assert.equal(result.x, 0.01);
  assert.ok(Math.abs(result.z - 1.175) < 1e-8);
  assert.equal(result.yaw, 0.03);
});

test("a cross-section with no neighbour stops the car even if it also crossed a side", () => {
  const road = new QuadCorridor(vertices, firstQuad);
  assert.deepEqual(road.step(0.1, 1.9, -0.1, 2.1, 1), {
    x: 0.1, z: 1.9, yaw: 0, wall: true, blocked: true, stop: true,
  });
});

test("a slide requires ground under the new position", () => {
  const road = new QuadCorridor(vertices, connected);
  assert.deepEqual(road.step(0.25, 1.8, -0.4, 2.4, 1, () => false), {
    x: 0.25, z: 1.8, yaw: 0, wall: true, blocked: true,
  });
  assert.equal(road.cur, 0);
});

test("the first press after release starts from the initial boost", () => {
  const car = new AccelWheel(carParams);
  const [, firstYaw] = car.step(1, 0, 1);
  car.step(1, 0, 1);
  const [distance, releaseYaw] = car.step(1, 0, 0);
  const [, resumedYaw] = car.step(1, 0, 1);
  assert.equal(distance, 0);
  assert.ok(Math.abs(releaseYaw - 0.015) < 1e-8);
  assert.equal(firstYaw, 0.015);
  assert.equal(resumedYaw, firstYaw);
});

test("AccelWheel uses the rotation signs at 0x427e8f for left and right", () => {
  const [, nativeLeft] = new AccelWheel(carParams).step(1, 0, 1);
  const [, nativeRight] = new AccelWheel(carParams).step(1, 0, 2);
  assert.equal(nativeLeft, 0.015);
  assert.equal(nativeRight, -0.015);
});

test("AGROUND yaw has the ported sign for both walls and travel directions", () => {
  // aground.c:1085–1104: native negative for bit 8 forward and bit 2 backward.
  // VX3D's +Y rotation sends local +Z toward -X, so subtract the native angle.
  const road = new QuadCorridor(vertices, firstQuad);
  for (const [px, nx, pz, nz, nativeSign] of [
    [0.01, -0.01, 0.5, 1, -1],
    [1.99, 2.01, 0.5, 1, 1],
    [0.01, -0.01, 1, 0.5, 1],
    [1.99, 2.01, 1, 0.5, -1],
  ]) {
    const result = road.step(px, pz, nx, nz, 1);
    assert.equal(result.wall, true);
    assert.equal(result.yaw, -nativeSign * 0.02);
  }
});

test("braking to a stop resets the wheel before processing current steering", () => {
  const car = new AccelWheel(carParams);
  car.step(1, 1, 1);
  const [distance, yaw] = car.step(1, 2, 1);
  assert.equal(distance, 0);
  assert.equal(yaw, 0.015);
});

test("one long frame lasts at most one and a half nominal ticks", () => {
  const car = new AccelWheel(carParams);
  const [distance, yaw] = car.step(4, 1, 1);
  assert.equal(distance, 0.09);
  assert.equal(yaw, 0.045);
});
