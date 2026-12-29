// The 2D cockpit, drawn at 640x480 from the original MAP\*.BMP files. Positions come from CARBOU.EXE:
// - draw code FUN_0040dcd0 (float constants in .rdata): eyes CokYeux (508,328), mouth Ordi* (530,370),
//   help CokAide (475,415), door CokPort (542,416), camera CokCam (0,0);
// - steering wheel FUN_0041f3b0: CokVolan at (216,320), rotated by (actor+0x74) * 45 degrees (FUN_0041f650);
// - fuel gauge FUN_004103e0: drawn into Cockpit_Down (CockDn, at y=284): background rect (190,118)-(199,178)
//   colour (33,41,99), bar from y = 118 + (600000 - 60*fuel)/10000, red/green mix;
// - cockpit picture per car colour: cokjaun1 / cokroug1 / cokvert1 / cokbleu1 (FUN_0040f1a0 + FUN_0040da70);
// - click zones FUN_00445880(name, x1, y1, x2, y2): Carte (18,420,170,479), Radio (35,355,156,412),
//   Klaxon (280,390,360,460), Yeux (490,315,590,390), Aide (450,405,520,479), Quitter (532,408,600,479),
//   CamOut/CamIn (0,0,72,60);
// - yes/no box (FUN_00402a30): FondOn at (140,87), OuiNon640 at (224,234), oui (202,215,288,299),
//   non (336,215,418,301).
import { decodeBmp } from "../formats/bmp";
import type { GameData } from "../engine/scene";

export type Hotspot = "carte" | "radio" | "klaxon" | "yeux" | "aide" | "quitter" | "camera" | "oui" | "non" | "volant" | "essence";
// Help mode (Cockpit_Aide_*, carbou.c:5400-5760): the element's [0x11] index plays Sounds\KADICnn (FUN_0040b740).
export const HELP_LINES: Partial<Record<Hotspot | "pGas" | "pLeft" | "pRight" | "pBrake", string>> = {
  aide: "KADIC01", quitter: "KADIC02", carte: "KADIC03", volant: "KADIC04", pGas: "KADIC06", pLeft: "KADIC07",
  pRight: "KADIC07", pBrake: "KADIC08", radio: "KADIC09", yeux: "KADIC10", essence: "KADIC11", klaxon: "KADIC12",
  camera: "KADIC20",
};
const ZONES: [Hotspot, number, number, number, number][] = [
  ["camera", 0, 0, 72, 60],
  ["carte", 18, 420, 170, 479],
  ["radio", 35, 355, 156, 412],
  ["klaxon", 280, 390, 360, 460],
  ["yeux", 490, 315, 590, 390],
  ["aide", 450, 405, 520, 479],
  ["quitter", 532, 408, 600, 479],
  ["essence", 0xb4, 0x172, 0xd2, 0x1d6], // Cockpit_Aide_Essence
  ["volant", 0xd7, 0x154, 0x1a9, 0x1df], // Cockpit_Aide_Volant, after the horn it surrounds
];
const OUINON: [Hotspot, number, number, number, number][] = [
  ["oui", 202, 215, 288, 299],
  ["non", 336, 215, 418, 301],
];
const COCKPITS = { 1: "COKJAUN1", 2: "COKROUG1", 3: "COKVERT1", 4: "COKBLEU1" } as Record<number, string>;

export interface CockpitState {
  inside: boolean;
  wheel: number; // -1..1 (wheel / MaxWheel)
  fuel: number; // 0..10000
  mouth: number; // 0..5
  askYesNo: boolean;
}

export class Cockpit {
  readonly canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  private img = new Map<string, HTMLCanvasElement>();
  private large = new Map<string, HTMLImageElement>();

  constructor(private data: GameData) {
    this.canvas.width = 640;
    this.canvas.height = 480;
  }

  async loadRemaster() {
    await Promise.all([...this.img.keys()].map(async name => {
      const image = new Image();
      image.src = `/remaster/MAP/${name}.webp`;
      await image.decode();
      this.large.set(name, image);
    }));
  }

  private async load(name: string) {
    const rgba = decodeBmp(await this.data.buffer(`MAP/${name}.BMP`), true); // palette index 0 transparent
    const c = document.createElement("canvas");
    c.width = rgba.width;
    c.height = rgba.height;
    c.getContext("2d")!.putImageData(new ImageData(rgba.data as Uint8ClampedArray<ArrayBuffer>, rgba.width, rgba.height), 0, 0);
    this.img.set(name, c);
  }

  async init(colour: number) {
    const names = [COCKPITS[colour] ?? "COKBLEU1", "COKYEUX", "COKAIDE", "COKPORT", "COKCAM", "COKVOLAN", "FONDON", "OUINON640",
      "ORDIRIEN", "ORDIA", "ORDIE", "ORDII", "ORDIO", "ORDIU"];
    await Promise.all(names.map((n) => this.load(n)));
    this.cockpitName = COCKPITS[colour] ?? "COKBLEU1";
  }
  private cockpitName = "COKBLEU1";

  hit(x: number, y: number, askYesNo: boolean, inside: boolean): Hotspot | null {
    const list = askYesNo ? OUINON : inside ? ZONES : ZONES.filter(([n]) => n === "camera" || n === "quitter");
    for (const [n, x1, y1, x2, y2] of list) if (x >= x1 && x <= x2 && y >= y1 && y <= y2) return n;
    return null;
  }

  draw(s: CockpitState, resolution?: number) {
    const g = this.g;
    const width = Math.min(1280, resolution ?? 640);
    if (this.canvas.width !== width) {
      this.canvas.width = width;
      this.canvas.height = width * 0.75;
      g.scale(width / 640, width / 640);
    }
    g.clearRect(0, 0, 640, 480);
    const scale = resolution ? 4 : 1;
    const images = resolution ? this.large : this.img;
    const draw = (name: string, x: number, y: number) => {
      const img = images.get(name)!;
      g.drawImage(img, x, y, img.width / scale, img.height / scale);
    };
    if (s.inside) {
      draw(this.cockpitName, 0, 0);
      // fuel gauge (FUN_004103e0), in screen coordinates: CockDn is drawn at y = 480 - 196 = 284
      const fuel = Math.max(0, Math.min(10000, s.fuel));
      g.fillStyle = "rgb(33,41,99)";
      g.fillRect(190, 284 + 118, 10, 61);
      if (fuel > 0) {
        const green = fuel < 5001 ? Math.floor((fuel * 128) / 5000) : 128;
        const red = fuel < 5001 ? 128 : Math.floor((10000 * 128 - fuel * 128) / 5000);
        const top = 118 + Math.floor((600000 - 60 * fuel) / 10000);
        g.fillStyle = `rgb(${red},${green},0)`;
        g.fillRect(190, 284 + top, 10, 178 - top + 1);
      }
      draw("COKYEUX", 508, 328);
      draw(["ORDIRIEN", "ORDIA", "ORDIE", "ORDII", "ORDIO", "ORDIU"][s.mouth] ?? "ORDIRIEN", 530, 370);
      draw("COKAIDE", 475, 415);
      // steering wheel, rotated about its centre
      const w = images.get("COKVOLAN")!;
      g.save();
      g.translate(216 + w.width / (2 * scale), 320 + w.height / (2 * scale));
      g.rotate((s.wheel * 45 * Math.PI) / 180);
      draw("COKVOLAN", -w.width / (2 * scale), -w.height / (2 * scale));
      g.restore();
    }
    draw("COKCAM", 0, 0);
    draw("COKPORT", 542, 416);
    if (s.askYesNo) {
      draw("FONDON", 140, 87);
      draw("OUINON640", 224, 234);
    }
  }
}
