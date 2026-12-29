// The circuit race (CARBOU.EXE): start on "Oui" at the circuit (FUN_00402a30, carbou.c:2349-2414), opponents on
// the PATHES/CIRCUITnn.PTH lines (FUN_00410d60, FUN_004255a0), laps and wrong way (race manager this+0x1004,
// FUN_00425210), lap and encouragement voices (carbou.c:10232-10262, 10655-10684), arrival and podium
// (FUN_00419920(9) + FUN_0041a190, carbou.c:17790-18882), "race again?" (KADNX81, carbou.c:18752).
// Every path ends in driving: "Oui" restarts the race, "Non" puts the car back at the circuit start.

export type Pt = [number, number];
export const parsePth = (text: string): Pt[] =>
  [...text.matchAll(/^v\s+(\S+)\s+(\S+)/gm)].map((m) => [parseFloat(m[1]), parseFloat(m[2])]);

/** FUN_00434560 with no .qad (carbou.c:16039, Pathes\Circuit90.dph): a closed ribbon of vertex pairs, in QAD text. */
export function ribbonQad(pairs: number): string {
  const lines: string[] = [];
  for (let i = 0; i < pairs; i++) {
    const j = (i + 1) % pairs;
    lines.push(`f ${2 * i} ${2 * i + 1} ${2 * j} ${2 * j + 1}`, `nf 2 nf ${(i + pairs - 1) % pairs} ${j}`);
  }
  return lines.join("\n");
}

export interface RaceHost {
  voice(code: string, adibou: boolean): Promise<void>; // adibou: Sounds\KADxx, else Synchro\KORxx (driver)
  video(name: string): Promise<void>; // Vmd\name.vmd, full screen; resolves when it ends
  place(x: number, y: number, z: number, heading: number): void; // car3 heading convention: atan2(x, z)
  freeze(on: boolean): void; // stops the player's car (dialogs, scripted sequences)
  ask(): Promise<boolean>; // the yes/no bar; resolves with the answer
  back(): void; // the car at the circuit's start, turned round (slot 8)
  log(message: string): void;
}

export type Phase = "off" | "intro" | "racing" | "podium";
export interface Opponent { id: number; lane: number; speed: number; u: number; lap: number; x: number; z: number; h: number }

// Ids 1..3 (FUN_00410d60): Plop, Bouzigouloume, the ghost; KADNX20..22 present them, KADNX23 is "you".
export const OPPONENT_MODELS = ["CARPLOP", "CARGLOU", "CARFAN"];
// FUN_00402a30: player at (-20.5, -2.67, 50.0). FUN_00425270 case 0 holds the opponents' grid (-22.1, -3.4, 52.1)...;
// opponents start on the line here and spread by lane (assumption: CHOOSEPATH lane choice is not ported).
const START = { x: -20.5, y: -2.67, z: 50.0 };
const LANES = [30, 50, 70]; // assumption: one fixed line per opponent among CIRCUIT0..100
const WINDOW = 12; // vertices searched around the last projection

export class Race {
  phase: Phase = "off";
  laps = 0; // +0x50 = Niveau * 2 (FUN_004254e0)
  lapsDone = 0; // +0x54
  maxLap = 0; // +0x58 / this+0xcb8: the last lap announced
  u = 0; // player's position along the centre line, in vertices
  wrongWay = false; // +0x60
  wrongWayVoiced = false;
  place = 0;
  opponents: Opponent[] = [];
  private seg: number[];
  private n: number;
  private history: number[] = [];
  private nextCheer = 0;
  private ms = 0;

  constructor(
    private lanes: Map<number, Pt[]>, // lane percentage -> polyline (all lanes share the vertex count)
    private speeds: { min: number; max: number }, // REGLAGES.INI [NivN] MinSpd/MaxSpd
    private niveau: number,
    private host: RaceHost,
    private rand: () => number = () => Math.floor(Math.random() * 32768), // MSVC rand(): 0..0x7fff
  ) {
    const c = this.lane(50);
    this.n = c.length;
    this.seg = c.map((p, i) => Math.hypot(c[(i + 1) % this.n][0] - p[0], c[(i + 1) % this.n][1] - p[1]));
  }

  private lane(l: number) {
    return this.lanes.get(l)!;
  }

  at(lane: number, u: number) {
    const p = this.lane(lane), i = Math.floor(u) % this.n, f = u - Math.floor(u), a = p[i], b = p[(i + 1) % this.n];
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, h: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  }

  get active() {
    return this.phase !== "off";
  }

  /** "Oui" at the circuit gate (FUN_00402a30). */
  async start() {
    this.phase = "intro";
    this.host.freeze(true);
    this.laps = this.niveau * 2;
    this.reset();
    // FUN_004132b0: KADNX1(rand % 3) intro, the competitors KADNX20..23, the laps KADNX30..32 by Niveau.
    await this.host.voice(`KADNX1${this.rand() % 3}`, true);
    for (const c of ["KADNX20", "KADNX21", "KADNX22", "KADNX23"]) await this.host.voice(c, true);
    await this.host.voice(`KADNX3${Math.min(Math.max(this.niveau, 1), 3) - 1}`, true);
    await this.countdown();
  }

  private reset() {
    this.lapsDone = this.maxLap = 0;
    this.wrongWay = this.wrongWayVoiced = false;
    this.history = [];
    this.place = 0;
    // FUN_00410d60: speed = rand % (MaxSpd - MinSpd) + MinSpd, times DAT_00475c24 (0.001) units per tick.
    this.opponents = LANES.map((lane, i) => {
      const speed = ((this.rand() % (this.speeds.max - this.speeds.min)) + this.speeds.min) * 0.001;
      return { id: i + 1, lane, speed, u: 0, lap: 0, ...this.at(lane, 0) };
    });
    const c = this.at(50, 0);
    this.host.place(START.x, START.y, START.z, c.h);
    this.u = this.project(START.x, START.z, 0, this.n);
  }

  private async countdown() {
    // carbou.c:14041-14568: Vmd\depar0..4 (the start lights), then the race (+0x40 racing).
    for (let i = 0; i < 5; i++) await this.host.video(`DEPAR${i}`);
    this.phase = "racing";
    this.nextCheer = this.ms + 3000 + (this.rand() % 7000);
    this.host.freeze(false);
  }

  /** Nearest point of the centre line, searched in [from - w, from + w]. */
  private project(x: number, z: number, from: number, w: number) {
    let best = from, bestD = Infinity;
    const c = this.lane(50);
    for (let k = -w; k <= w; k++) {
      const i = (((Math.floor(from) + k) % this.n) + this.n) % this.n, a = c[i], b = c[(i + 1) % this.n];
      const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz || 1;
      const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / len2));
      const d = Math.hypot(a[0] + dx * f - x, a[1] + dz * f - z);
      if (d < bestD) [bestD, best] = [d, i + f];
    }
    return best;
  }

  /** One 66 ms tick while racing; `moving` is the player's speed != 0. */
  tick(x: number, z: number, moving: boolean) {
    this.ms += 66;
    if (this.phase !== "racing") return;
    for (const o of this.opponents) {
      o.u += o.speed / this.seg[Math.floor(o.u) % this.n];
      if (o.u >= this.n) [o.u, o.lap] = [o.u - this.n, o.lap + 1];
      Object.assign(o, this.at(o.lane, o.u));
    }
    const u = this.project(x, z, this.u, WINDOW);
    let du = u - this.u;
    if (du < -this.n / 2) [du, this.lapsDone] = [du + this.n, this.lapsDone + 1];
    else if (du > this.n / 2) [du, this.lapsDone] = [du - this.n, this.lapsDone - 1];
    this.u = u;
    // Wrong way (+0x60): the progress went back over the last second. KORRP03 once per race (carbou.c:14866-14880).
    this.history.push(du);
    if (this.history.length > 15) this.history.shift();
    this.wrongWay = this.history.length === 15 && this.history.reduce((s, d) => s + d, 0) < -1;
    if (this.wrongWay && !this.wrongWayVoiced) {
      this.wrongWayVoiced = true;
      void this.host.voice("KORRP03", false);
    }
    const me = this.lapsDone + this.u / this.n;
    this.place = 1 + this.opponents.filter((o) => o.lap + o.u / this.n > me).length;
    if (this.lapsDone >= this.laps) return void this.finish(); // FUN_00425210: +0x50 <= +0x54
    if (this.lapsDone > this.maxLap) {
      // carbou.c:10232-10262: a new lap, KORNX2(laps - lap - 1): the laps still to drive.
      this.maxLap = this.lapsDone;
      void this.host.voice(`KORNX2${this.laps - this.maxLap - 1}`, false);
    }
    // carbou.c:10655-10684: when moving for cb4 = rand % 7000 + 3000 ms and not wrong way, KORNX(rand in 10..17 else 10).
    if (!moving) this.nextCheer = this.ms + 3000 + (this.rand() % 7000);
    else if (this.ms >= this.nextCheer && !this.wrongWay) {
      const r = this.rand();
      void this.host.voice(`KORNX${r >= 10 && r <= 17 ? r : 10}`, false);
      this.nextCheer = this.ms + 3000 + (this.rand() % 7000);
    }
  }

  private async finish() {
    this.phase = "podium";
    this.host.freeze(true);
    for (const o of this.opponents) o.speed = 0; // FUN_0041a190: the opponents stop
    this.host.log(`race finished, place ${this.place}`);
    await this.host.voice("KORNX25", false); // carbou.c:17967
    await this.host.voice(`KADNX7${Math.min(this.place, 4) - 1}`, true); // carbou.c:17806-17815
    if (this.place === 1) {
      // carbou.c:18401-18420: the dance (Vmd\Danse15) with KADNX6n (assumption: n = 0, the win line)
      await Promise.all([this.host.video("DANSE15"), this.host.voice("KADNX60", true)]);
    }
    await this.host.voice("KADNX81", true); // carbou.c:18752: race again?
    if (await this.host.ask()) {
      // FUN_004254e0(Niveau << 1): the same race again, from the countdown
      this.reset();
      this.phase = "intro";
      return this.countdown();
    }
    this.stop();
  }

  /** carbou.c:18780-18830: FUN_00425510, the car back at the circuit start turned round, slot 8, view zone 0. */
  stop() {
    this.phase = "off";
    this.opponents = [];
    this.host.back();
    this.host.freeze(false);
  }
}
