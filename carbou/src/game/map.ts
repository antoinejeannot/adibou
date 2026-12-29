// The map of the land of sciences (FUN_00404860, carbou.c:3899-4850), opened by the cockpit map (Cockpit_Carte).
// MAP\CARTE.BMP (640x400) with the icon bar MAP\BARICO.BMP below, the blinking car MAPCAR? (VMD CLign?, colour)
// and MAPARROW turned to the heading. A place plays its KADCAnn description (FUN_0040b6f0); the map does not
// choose a destination. The door of the bar closes it, and driving resumes. Opening plays KADCA01 (0x47d348).
import { decodeBmp } from "../formats/bmp";
import type { GameData } from "../engine/scene";

export interface MapHost {
  voice(code: string): Promise<void>; // Sounds\KADxx
  car(): { x: number; z: number; h: number };
  racing(): boolean;
  closed(): void;
  log(message: string): void;
}

type Zone = [string, number, number, number, number]; // KADCA code or action, x1, y1, x2, y2 (FUN_00445880 boxes)
const PLACES: Zone[] = [
  ["KADCA05", 0x122, 0xdc, 0x162, 0x118], // garage
  ["KADCA06", 0x11e, 100, 0x16e, 0x96], // circuit
  ["KADCA07", 0x38, 0xba, 0xb0, 0x114], // ferme
  ["KADCA08", 0x1e4, 0x6e, 0x234, 0xaa], // château
  ["KADCA09", 0x1b3, 0xae, 0x1e7, 0xf4], // espace
  ["KADCA10", 0x1c8, 300, 0x213, 0x172], // labo
  ["KADCA11", 0x186, 5, 0x200, 0x41], // ville
  ["KADCA20", 0xbe, 10, 300, 0x42], // Adibou's house (Envi)
];
const BAR: Zone[] = [
  ["niveau", 0x10e, 400, 0x166, 0x1e0], // Barico_Niveau, only when not racing (0xcac == 0)
  ["aide", 0x1c2, 400, 0x225, 0x1e0], // Barico_Aide
  ["quitter", 0x21c, 400, 0x280, 0x1e0], // Barico_Quitter
];
/** Module slot (pho.ts SLOTS) -> the map line about that place. */
export const SLOT_LINES: Record<number, string> = {
  1: "KADCA20", 2: "KADCA11", 3: "KADCA08", 4: "KADCA09", 5: "KADCA10", 6: "KADCA07", 7: "KADCA05", 8: "KADCA06",
};
const CARS: Record<number, string> = { 1: "MAPCARJ", 2: "MAPCARR", 3: "MAPCARV", 4: "MAPCARB" };

/** Car position on the map (carbou.c:4196-4207, constants 0x475940/44 = -/+0.93984). */
export function mapXY(x: number, z: number) {
  const k = Math.fround(0.9398496);
  return { x: 120 + 200 - Math.trunc(x * -k), y: 200 - Math.trunc(z * k) };
}

export function mapHit(x: number, y: number, car: { x: number; y: number }, racing: boolean): string | null {
  if (Math.abs(x - car.x) <= 16 && Math.abs(y - car.y) <= 16) return "KADCA04"; // Map_Voiture: "this is you"
  for (const [n, x1, y1, x2, y2] of [...BAR, ...PLACES])
    if (x >= x1 && x <= x2 && y >= y1 && y <= y2 && !(n === "niveau" && racing)) return n;
  return null;
}

export class MapScreen {
  readonly canvas = document.createElement("canvas");
  open = false;
  private img = new Map<string, HTMLCanvasElement>();
  private g = this.canvas.getContext("2d")!;

  constructor(private data: GameData, private host: MapHost, private colour: number) {
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.canvas.id = "map";
    // Above the cockpit and the touch pads; it takes every tap while open.
    Object.assign(this.canvas.style, { zIndex: "4", display: "none", touchAction: "none" });
    this.canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const r = this.canvas.getBoundingClientRect();
      this.tap(((e.clientX - r.left) * 640) / r.width, ((e.clientY - r.top) * 480) / r.height);
    });
  }

  async init() {
    await Promise.all(["CARTE", "BARICO", "MAPARROW", CARS[this.colour] ?? "MAPCARB"].map(async (name) => {
      const rgba = decodeBmp(await this.data.buffer(`MAP/${name}.BMP`), name !== "CARTE");
      const c = document.createElement("canvas");
      [c.width, c.height] = [rgba.width, rgba.height];
      c.getContext("2d")!.putImageData(new ImageData(rgba.data as Uint8ClampedArray<ArrayBuffer>, rgba.width, rgba.height), 0, 0);
      this.img.set(name, c);
    }));
  }

  /** The place's box cut from CARTE.BMP, with a margin (the arrival card's picture). */
  placeImage(slot: number): HTMLCanvasElement | null {
    const box = PLACES.find(([n]) => n === SLOT_LINES[slot]);
    const map = this.img.get("CARTE");
    if (!box || !map) return null;
    const pad = 24, x = Math.max(0, box[1] - pad), y = Math.max(0, box[2] - pad);
    const w = Math.min(640, box[3] + pad) - x, h = Math.min(400, box[4] + pad) - y;
    const c = document.createElement("canvas");
    [c.width, c.height] = [w, h];
    c.getContext("2d")!.drawImage(map, x, y, w, h, 0, 0, w, h);
    return c;
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.canvas.style.display = "block";
    this.host.log("map open");
    void this.host.voice("KADCA01");
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.canvas.style.display = "none";
    this.host.log("map closed");
    this.host.closed();
  }

  tap(x: number, y: number) {
    const c = this.host.car();
    const hit = mapHit(x, y, mapXY(c.x, c.z), this.host.racing());
    this.host.log(`map tap ${hit}`);
    if (hit === "quitter") this.close();
    else if (hit === "aide") void this.host.voice("KADCA03"); // assumption: the map's help line ("here you see where you are")
    else if (hit === "niveau") void this.host.voice("KADCA13"); // level choice not ported: its explanation only
    else if (hit) void this.host.voice(hit);
  }

  draw(now: number) {
    if (!this.open) return;
    const g = this.g, c = this.host.car(), p = mapXY(c.x, c.z);
    g.drawImage(this.img.get("CARTE")!, 0, 0);
    g.drawImage(this.img.get("BARICO")!, 0, 400);
    if (this.host.racing()) {
      g.fillStyle = "rgba(0,0,0,0.6)"; // Barico_Niveau is not created during the race
      g.fillRect(0x10e, 400, 0x166 - 0x10e, 80);
    }
    const arrow = this.img.get("MAPARROW")!;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(c.h); // heading atan2(x, z): 0 is map-up (+z), clockwise toward +x
    g.drawImage(arrow, -arrow.width / 2, -arrow.height / 2);
    g.restore();
    if (Math.floor(now / 400) % 2 === 0) { // CLign?.vmd: the car blinks
      const car = this.img.get(CARS[this.colour] ?? "MAPCARB")!;
      g.drawImage(car, p.x - car.width / 2, p.y - car.height / 2);
    }
  }
}
