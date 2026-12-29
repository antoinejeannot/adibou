// Road events: port of the hard-coded zone table of CARBOU.EXE (built by FUN_00420290, 256 entries x 0x30
// bytes at this+0xedc) and of its functions. The zone under the car is the palette index of the pixel of
// MAP/PLANINTER.BMP at (width/2 + trunc(x*s), height/2 - trunc(z*s)),
// where s = 0.0023496239446103573 * width (0x4215f9, before __ftol).
// FUN_004215f0, every tick: same zone as before -> entry.Over; else -> old.Out, then new.In.
// Entry layout: +0 In, +4 Out, +8 Over, +0xc argument, +0x10.. parameters (p0, p1, ...).
//
// Voice codes are 4 characters: Synchro\KOR<code>.S8B (+ .TAC). Function addresses are the vtable +8 slots.

export interface EventHost {
  speed(): number; // car actor +0x70; 0 = stopped
  voice(code: string): void; // play Synchro\KOR<code>
  speaking(): boolean; // a Synchro line is playing (vtable +0xbc)
  light(i: number, flag: number): number; // flag of actor Feu0<i> (0 red, 1 green, 2 orange), 0 if none
  module(slot: number): void; // Fonction_Module: ask "Tu veux aller à ...?" and leave or turn back
  toggleConsumption(): void; // Fonction_Out_Zone_no_conso: toggles this+0xa0 (fuel use off) and +0xa4
  log?(msg: string): void;
}

interface Zone {
  id: number;
  in?: (z: Zone) => void;
  out?: (z: Zone) => void;
  over?: (z: Zone) => void;
  p: Record<string, any>; // the entry parameters, named
}

export class ZoneEvents {
  readonly zones: Zone[] = [];
  current = 0; // this+0xea0
  constructor(private host: EventHost) {
    for (let i = 0; i < 256; i++) this.zones.push({ id: i, p: {} });
    this.build();
  }

  private say(code: string) {
    this.host.log?.(`voice KOR${code}`);
    this.host.voice(code);
  }

  // ---- functions (names from the EXE strings) ----

  /** In_Panneau_Func (0x4037a0): arm. */
  private inPanneau = (z: Zone) => {
    z.p.armed = 1;
    z.p.count = 0;
  };

  /** Out_Panneau_Func (0x403820). On the arming zone itself it only counts; on the announcing zone it plays
   * the code when the arming zone was left just before (count reaches 2), else it disarms. */
  private outPanneau = (z: Zone) => {
    const link: Zone = z.p.link ?? z;
    link.p.count = (link.p.count ?? 0) + 1;
    if (link.p.armed && link.p.count === 2) {
      link.p.armed = 0;
      link.p.count = 0;
      if (z.p.code) this.say(z.p.code);
      return;
    }
    if (z.p.link) {
      link.p.armed = 0;
      link.p.count = 0;
    }
  };

  /** Out_Check_Vitesse_Func (0x4039b0): like Out_Panneau, and arms the speed test of a target zone. */
  private outCheckVitesse = (z: Zone) => {
    const link: Zone = z.p.link, target: Zone = z.p.target, extra: Zone | undefined = z.p.extra;
    link.p.count = (link.p.count ?? 0) + 1;
    const fire = link.p.armed && link.p.count === 2;
    link.p.armed = 0;
    link.p.count = 0;
    target.p.p1 = fire ? 1 : 0;
    target.p.p2 = 0;
    if (extra) extra.p.p1 = fire ? 1 : 0;
    if (fire && z.p.flag && z.p.code) this.say(z.p.code);
  };

  /** Over_Test_Vitesse_Func (0x403b60): while in the zone, wait for the car to stop. */
  private overTestVitesse = (z: Zone) => {
    const p = z.p;
    if (p.p1 === 1 && p.p2 === 0) {
      p.p1 = 0;
      p.p2 = 1;
      p.p3 = 0;
      return;
    }
    if (p.p2 === 1) {
      if (this.host.speed() !== 0) return;
      p.p2 = 0;
      p.p3 = 1;
      if (p.p4 === 0) {
        this.say(p.code2 + "02"); // KORST02 "Il n'arrive personne. Tu peux y aller."
        return;
      }
    } else {
      if (p.p3 !== 1 && p.p7 !== 1) return;
      if (this.host.speed() !== 0) return;
      const light = this.host.light(p.p5, p.p6);
      if (light !== 0) {
        if (!p.p7) {
          this.say(p.code2 + "04"); // KORFE04 "Tu peux y aller. Le feu est vert."
          p.p3 = 2;
          p.p7 = 1;
        }
        return;
      }
      p.p3 = 1;
    }
    p.p7 = 0;
  };

  /** Out_Test_Vitesse_Func (0x403e60): leaving the stop / traffic-light line. */
  private outTestVitesse = (z: Zone) => {
    const p = z.p;
    const approach: Zone | undefined = p.link7;
    if (p.p4 === 0) {
      if (p.p2 === 1 && p.p3 === 0) this.say(p.code2 + "03"); // KORST03 "Il faut s'arrêter quand tu rencontres un stop."
      p.p3 = 1;
      p.p1 = 0;
      p.p2 = 0;
      return;
    }
    const light = this.host.light(p.p5, p.p6);
    if (p.p1 === 0 || light !== 0) {
      if (approach && approach.p.p3 === 2) {
        approach.p.p3 = 0;
        this.say(p.code2 + "02"); // KORFE02 "C'est très bien !"
      }
    } else this.say(p.code2 + "03"); // KORFE03 "Hé ! Tu as grillé le feu rouge !"
    p.p1 = 0;
  };

  /** Out_Init_RP (0x4041c0): entering the roundabout. */
  private outInitRP = (z: Zone) => {
    const link: Zone = z.p.link;
    link.p.count = (link.p.count ?? 0) + 1;
    if (link.p.armed && link.p.count === 2) {
      link.p.armed = 0;
      link.p.count = 0;
      z.p.last = 0;
      this.say("RP02"); // "Ne te trompe pas de sens !"
      return;
    }
    link.p.armed = 0;
    link.p.count = 0;
  };

  /** Out_Test_RP (0x404280): sectors 1..8 of the roundabout must increase. */
  private outTestRP = (z: Zone) => {
    const rp: Zone = z.p.rp;
    const last = rp.p.last ?? 0, k = z.p.k;
    if (last !== 0 && (k < last || (last === 1 && k === 8)) && last !== 8 && k !== 1 && !this.host.speaking()) this.say("RP03"); // "Tu es dans le mauvais sens."
    rp.p.last = k;
  };

  // ---- the table (FUN_00420290) ----
  private build() {
    const Z = this.zones;
    // 10..17: Fonction_Module (0x402a30), parameter = module slot 1..8
    for (let s = 1; s <= 8; s++) Z[9 + s].in = () => this.host.module(s);
    // announcement pairs: arming zone, announcing zone, code
    const pairs: [number, number, string][] = [
      [23, 24, "CD01"], [25, 26, "CG01"], [27, 28, "MG01"], [29, 30, "MD01"], [31, 32, "ND01"], [33, 34, "NG01"],
      [35, 36, "FD01"], [37, 38, "FG01"], [39, 40, "LD01"], [41, 42, "LG01"], [43, 44, "ED01"], [45, 46, "EG01"],
      [47, 48, "GD02"], [49, 50, "GD01"], [51, 52, "VD01"], [53, 54, "OD02"], [55, 56, "OG01"], [61, 62, "V201"],
      [63, 64, "V101"], [65, 66, "RP01"], [69, 70, "LI01"], [71, 72, "ND02"], [73, 74, "GG01"], [75, 76, "OD01"],
      [77, 78, "MG02"], [79, 80, "MD02"],
    ];
    for (const [a, b, code] of pairs) {
      Z[a].in = this.inPanneau;
      Z[a].out = this.outPanneau;
      Z[b].out = this.outPanneau;
      Z[b].p = { link: Z[a], code };
    }
    // stop of the garage road: 21 arms, 22 checks, 82 is the stop line
    Z[21].in = this.inPanneau;
    Z[21].out = this.outPanneau;
    Z[22].out = this.outCheckVitesse;
    Z[22].p = { link: Z[21], target: Z[82], code: "", flag: 0 };
    Z[82].over = this.overTestVitesse;
    Z[82].out = this.outTestVitesse;
    Z[82].p = { code2: "ST", p1: 0, p2: 0, p3: 0, p4: 0, p5: 0, p6: 0, p7: 0 };
    // traffic lights i = 1..9: 108+2i arms, 109+2i announces FE01 and arms 129+i (approach) and 139+i (line)
    for (let i = 1; i <= 9; i++) {
      const a = Z[108 + 2 * i], b = Z[109 + 2 * i], app = Z[129 + i], line = Z[139 + i];
      a.in = this.inPanneau;
      a.out = this.outPanneau;
      b.out = this.outCheckVitesse;
      b.p = { link: a, target: app, code: "FE01", flag: 1, extra: line };
      app.over = this.overTestVitesse;
      app.p = { code2: "FE", p1: 0, p2: 0, p3: 0, p4: 1, p5: i, p6: 0, p7: 0 };
      line.out = this.outTestVitesse;
      line.p = { code2: "FE", p1: 0, p2: 0, p3: 0, p4: 1, p5: i, p6: 0, link7: app };
    }
    // roundabout: 89 arms, 90 = entry (RP02), 91..98 = sectors
    Z[89].in = this.inPanneau;
    Z[89].out = this.outPanneau;
    Z[90].out = this.outInitRP;
    Z[90].p = { last: 0, link: Z[89] };
    for (let k = 1; k <= 8; k++) {
      Z[90 + k].out = this.outTestRP;
      Z[90 + k].p = { rp: Z[90], k };
    }
    // 100: no fuel use inside (garage forecourt)
    Z[100].in = Z[100].out = () => this.host.toggleConsumption();
    // 255: Reset_Panneaux_Func (0x404320 vtable; body not decoded): disarm every announcement (guess)
    Z[255].in = () => {
      for (const z of this.zones) if (z.p.armed !== undefined) (z.p.armed = 0), (z.p.count = 0);
    };
  }

  /** FUN_004215f0 */
  tick(zone: number) {
    if (zone === this.current) {
      this.zones[zone].over?.(this.zones[zone]);
      return;
    }
    const old = this.zones[this.current];
    old.out?.(old);
    this.current = zone;
    const z = this.zones[zone];
    z.in?.(z);
  }
}
