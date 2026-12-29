// Port of CarBou's "AccelWheel" action (CARBOU.EXE FUN_00427ad0, vtable 0x475ea8), driven by
// REGLAGES.INI [General] VoitureUtil = MaxWheel, IncWheel, MaxSpeed, IncSpeed, DecMotor, DecBrake.
// Units are per "tick" of 66 ms: dt = elapsed_ms / 66, capped at 1.5 (FUN_00428230, constants 0x476140/44).
// The car moves along local +Z. Positive VxMoveable yaw turns local +Z toward -X.

export interface CarParams {
  maxWheel: number;
  incWheel: number;
  maxSpeed: number;
  incSpeed: number;
  decMotor: number;
  decBrake: number;
}

export function parseVoitureUtil(s: string): CarParams {
  const [maxWheel, incWheel, maxSpeed, incSpeed, decMotor, decBrake] = s.split(",").map((x) => parseFloat(x));
  return { maxWheel, incWheel, maxSpeed, incSpeed, decMotor, decBrake };
}

export type Pedal = 0 | 1 | 2; // 0 none (engine braking), 1 accelerate, 2 brake
export type Steer = 0 | 1 | 2; // 0 none, 1 left, 2 right in VxMoveable coordinates

export class AccelWheel {
  speed = 0; // units per tick
  wheel = 0; // radians per tick
  private wheelAcc = 0; // [0x14]
  private wheelDir: Steer = 0; // [0x11]
  // fields named after the object offsets in the decompiled code
  private f12: number; private f13: number; private f15: number; private f16: number;
  private f1a: number; private f1b: number; private f1c: number; private f1d: number; private f1e: number;
  turbo = false; // [0x21]==1 allows 3 x MaxSpeed (race?)

  constructor(p: CarParams) {
    this.f12 = p.incWheel;
    this.f13 = p.incWheel * 0.25;
    this.f15 = p.incWheel * 2;
    this.f16 = p.maxWheel;
    this.f1a = p.incSpeed;
    this.f1b = p.decBrake;
    this.f1c = p.decMotor;
    this.f1d = p.decMotor * 2;
    this.f1e = p.maxSpeed;
  }

  /** Returns [forward distance, yaw delta] for this step. */
  step(dt: number, pedal: Pedal, steer: Steer): [number, number] {
    dt = Math.min(dt, 1.5);
    let v = this.speed;
    switch (pedal) {
      case 0:
        if (v > 0) { v -= this.f1c * dt; if (v < 0.01) v = 0; }
        else if (v < 0) { v += this.f1d * dt; if (v > -0.01) v = 0; }
        break;
      case 1:
        if (v > this.f1e) v -= this.f1a * dt;
        else if (v >= 0) v = Math.min(v + this.f1a * dt, this.turbo ? this.f1e * 3 : this.f1e);
        else v += this.f1b * dt;
        break;
      case 2:
        if (v > 0) { v -= this.f1b * dt; if (v < 0.01) v = 0; }
        else if (v < 0) { v += this.f1b * dt; if (v > -0.01) v = 0; }
        // NB: the original state 2/3 only brakes; reverse uses another state set elsewhere (not ported)
        break;
    }

    // Both braking paths centre the wheel when speed snaps to zero.
    let w = pedal !== 1 && this.speed !== 0 && v === 0 ? 0 : this.wheel;
    this.speed = v;
    if (steer === 0) {
      if (w > 0) { w -= this.f15 * dt; if (w < 0) w = 0; }
      else if (w < 0) { w += this.f15 * dt; if (w > 0) w = 0; }
      this.wheelDir = 0;
    } else if (steer === 1) {
      if (w === 0 || this.wheelDir === 0) {
        this.wheelAcc = dt * 0.5 * this.f15;
        w = (dt * this.f15 + this.f12) * dt;
      } else if (w >= 0) {
        const a = this.wheelAcc;
        this.wheelAcc = dt * 0.5 * this.wheelAcc;
        w = (dt * a + this.f12) * dt + w;
        if (w >= this.f16) { this.wheelAcc = 0; w = this.f16; }
      } else {
        w = this.f12 * dt + (w - w * 0.3333333);
        if (!(w < this.f13)) { w = 0; }
      }
      this.wheelDir = 1;
    } else {
      if (w === 0 || this.wheelDir === 0) {
        this.wheelAcc = this.f15 * 0.5;
        w = -((dt * this.f15 + this.f12) * dt);
      } else if (w <= 0) {
        w = w - (dt * this.wheelAcc + this.f12) * dt;
        this.wheelAcc = dt * 0.5 * this.wheelAcc;
        if (w <= -this.f16) { w = -this.f16; this.wheelAcc = 0; }
      } else {
        w = (w - w * 0.3333333) - this.f12 * dt;
        if (!(this.f13 < w)) { w = 0; }
      }
      this.wheelDir = 2;
    }
    this.wheel = w;
    return [this.speed * dt, this.wheel * dt];
  }
}
