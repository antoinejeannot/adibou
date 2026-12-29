// Road boundary of the player car: port of the quad part of the AGROUND action (CARBOU.EXE FUN_00430680),
// set up by FUN_00430230 with the corridor object this+0xd00 = Quads\Route85.vrt + Quads\Rcarbou.qad
// (FUN_00434560) and the parameters 5.0, 0.05, 0.02, 0.9.
//
// Each quad "f a b c d" is tested on its edges a-b (bit 1), b-d (bit 2), d-c (bit 4), c-a (bit 8), as in
// FUN_00432ab0. a-b and d-c are cross-sections (passable to the next quad); b-d and c-a are the road sides.
// When the target leaves the quad network, use the crossed side or its continuation across a seam:
//   new = previous + dir * |move . dir| * 0.9 * dt      (dir = side edge, oriented like the move)
// AGROUND also checks that the slide target is on both a road quad and the ground.
import { parseQad, parseVertices2D } from "../formats/text";

const SLIDE = 0.9; // param_1[0x1d]
const TURN = 0.05; // param_1[0x1e]
const TURN_MIN = 0.02; // param_1[0x1f]

export interface RoadStep {
  x: number;
  z: number;
  yaw: number; // heading correction (radians, + = toward +x)
  wall: boolean; // touched a road side this tick
  blocked: boolean;
  stop?: boolean; // an unmatched cross-section stops the car
}

type Edge = [number, number];

export class QuadCorridor {
  readonly v: Float32Array;
  readonly q: Uint32Array;
  readonly nb: number[][];
  cur = 0;
  private previous = 0;

  constructor(vrtText: string, qadText: string) {
    this.v = parseVertices2D(vrtText).points;
    const qad = parseQad(qadText);
    this.q = qad.quads;
    this.nb = qad.neighbours;
  }

  get count() {
    return this.q.length / 4;
  }

  /** FUN_00432850: each directed edge has the road on its left. */
  outside(f: number, x: number, z: number): number {
    const [a, b, c, d] = this.q.subarray(f * 4, f * 4 + 4);
    const V = this.v;
    let bits = 0;
    const edges: [number, number, number][] = [[a, b, 1], [b, d, 2], [d, c, 4], [c, a, 8]];
    for (const [i, j, bit] of edges) {
      const [dx, dz] = this.edgeVector([i, j]);
      if (dx * (z - V[i * 2 + 1]) - dz * (x - V[i * 2]) < 0) bits |= bit;
    }
    return bits;
  }

  inside(f: number, x: number, z: number) {
    return this.outside(f, x, z) === 0;
  }

  /** FUN_00432920: search all quads, starting from the current one. */
  locate(x: number, z: number): number {
    const n = this.count;
    const direction = this.cur < this.previous ? -1 : 1;
    for (let k = 0; k < n; k++) {
      const f = (this.cur + n + direction * k) % n;
      if (this.inside(f, x, z)) return f;
    }
    return -1;
  }

  private find(x: number, z: number): number {
    if (this.inside(this.cur, x, z)) return this.cur;
    for (const n of this.nb[this.cur] ?? []) if (this.inside(n, x, z)) return n;
    return this.locate(x, z);
  }

  reset(x: number, z: number) {
    const f = this.locate(x, z);
    this.cur = this.previous = f >= 0 ? f : 0;
  }

  private enter(f: number) {
    if (f === this.cur) return;
    this.previous = this.cur;
    this.cur = f;
  }

  private edgeVector([a, b]: Edge): Edge {
    return [this.v[b * 2] - this.v[a * 2], this.v[b * 2 + 1] - this.v[a * 2 + 1]];
  }

  /** FUN_00432bf0: find the neighbour that shares both vertex IDs of the cross-section. */
  private across(left: number, right: number) {
    for (const f of this.nb[this.cur] ?? []) {
      const vertices = this.q.subarray(f * 4, f * 4 + 4);
      if (vertices.includes(left) && vertices.includes(right)) {
        let [nextLeft, nextRight] = vertices.filter((v) => v !== left && v !== right);
        const [dx, dz] = this.edgeVector([left, right]);
        const [nextX, nextZ] = this.edgeVector([nextLeft, nextRight]);
        if (dx * nextX + dz * nextZ < 0) [nextLeft, nextRight] = [nextRight, nextLeft];
        return { f, nextLeft, nextRight };
      }
    }
  }

  /** One tick: previous position (px,pz) -> wanted position (nx,nz). */
  step(px: number, pz: number, nx: number, nz: number, dt: number,
       onGround: (x: number, z: number) => boolean = () => true): RoadStep {
    const f = this.find(nx, nz);
    if (f >= 0) {
      if (!onGround(nx, nz)) return { x: px, z: pz, yaw: 0, wall: false, blocked: true };
      this.enter(f);
      return { x: nx, z: nz, yaw: 0, wall: false, blocked: false };
    }
    const bits = this.outside(this.cur, nx, nz);
    const [a, b, c, d] = this.q.subarray(this.cur * 4, this.cur * 4 + 4);
    const mx = nx - px, mz = nz - pz;
    let side = bits & 8 ? 8 : bits & 2 ? 2 : 0;
    let edge: Edge;
    let forward: boolean;
    if (bits & 5) {
      forward = (bits & 4) !== 0;
      const [left, right, oldLeft, oldRight] = forward ? [c, d, a, b] : [a, b, c, d];
      const next = this.across(left, right);
      if (!next) return { x: px, z: pz, yaw: 0, wall: true, blocked: true, stop: true };
      if (!side) {
        const nextBits = this.outside(next.f, nx, nz);
        side = nextBits & 8 ? 8 : nextBits & 2 ? 2 : 0;
        if (!side) return { x: px, z: pz, yaw: 0, wall: true, blocked: true };
        edge = side === 8 ? [left, next.nextLeft] : [right, next.nextRight];
      } else {
        const previousEdge: Edge = side === 8 ? [oldLeft, left] : [oldRight, right];
        const nextEdge: Edge = side === 8 ? [left, next.nextLeft] : [right, next.nextRight];
        const [oldX, oldZ] = this.edgeVector(previousEdge);
        const [nextX, nextZ] = this.edgeVector(nextEdge);
        const bendsLeft = oldX * nextZ - oldZ * nextX >= 0;
        edge = bendsLeft === (side === 8) ? nextEdge : previousEdge;
      }
    } else {
      edge = side === 8 ? [a, c] : [b, d];
      const [dx, dz] = this.edgeVector(edge);
      forward = dx * mx + dz * mz >= 0;
      if (!forward) edge = [edge[1], edge[0]];
    }
    let [ex, ez] = this.edgeVector(edge);
    const el = Math.hypot(ex, ez);
    ex /= el;
    ez /= el;
    const proj = Math.abs(ex * mx + ez * mz) * SLIDE * dt;
    const sx = px + ex * proj, sz = pz + ez * proj;
    if (!onGround(sx, sz)) return { x: px, z: pz, yaw: 0, wall: true, blocked: true };
    const ml = Math.hypot(mx, mz);
    const mag = ml ? Math.max(Math.abs(ex * mz - ez * mx) / ml * TURN, TURN_MIN) * dt : 0;
    // AGROUND rotates the local transform; the port stores heading as atan2(x, z).
    const turn = forward === (side === 8) ? mag : -mag;
    const g = this.find(sx, sz);
    if (g < 0) return { x: px, z: pz, yaw: turn, wall: true, blocked: true };
    this.enter(g);
    return { x: sx, z: sz, yaw: turn, wall: true, blocked: false };
  }
}
