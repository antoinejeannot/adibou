// Parse every CarBou data file with the TS parsers and print a summary (validation of the formats).
// Usage: npx tsx tools/parse-all.ts [CONDUITE dir]
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseDdd } from "../src/formats/ddd";
import { decodeBmp } from "../src/formats/bmp";
import { latin1, parseIni, parseNfa, parseQad, parseVertices2D } from "../src/formats/text";
import { parseSma, smaActors } from "../src/formats/sma";
import { decodeS8b, parseTac, readMcTables } from "../src/formats/sound";
import { CARBOU_DATA } from "../datapath";

const root = process.argv[2] ?? CARBOU_DATA;
const ab = (p: string) => {
  const b = readFileSync(p);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const ls = (d: string, ext: string) => readdirSync(join(root, d)).filter((f) => f.toUpperCase().endsWith(ext)).map((f) => join(root, d, f));
let ok = 0, fail = 0;
const tryIt = (label: string, f: () => string) => {
  try {
    const s = f();
    ok++;
    if (s) console.log(label.padEnd(26), s);
  } catch (e) {
    fail++;
    console.log("FAIL", label, (e as Error).message);
  }
};

let tris = 0;
for (const p of ls("MODELS", ".DDD"))
  tryIt(p.split("/").pop()!, () => {
    const d = parseDdd(ab(p));
    const t = d.meshes.reduce((a, m) => a + m.indices.length / 3, 0);
    tris += t;
    return `tex ${d.textures.length} mat ${d.materials.length} mesh ${d.meshes.length} tris ${t} sprites ${d.sprites.length} hier ${d.hierarchies.length}`;
  });
const bmpStats: Record<string, number> = {};
for (const dir of ["TEXTURES", "TEXNORM", "TEXLIGHT", "MAP"]) for (const p of ls(dir, ".BMP")) tryIt(p, () => { const b = decodeBmp(ab(p)); bmpStats[dir] = (bmpStats[dir] ?? 0) + 1; return b.width ? "" : "empty"; });
tryIt("COND3D.BMP", () => { const b = decodeBmp(ab(join(root, "COND3D.BMP"))); return `${b.width}x${b.height}`; });
console.log("BMP decoded per folder", bmpStats);
for (const p of [...ls("PATHES", ".PTH"), ...ls("PATHES", ".DPH"), ...ls("QUADS", ".VRT")])
  tryIt(p.split("/").pop()!, () => { const v = parseVertices2D(latin1(ab(p))); return `${v.points.length / 2} pts${v.circular ? " circular" : ""}`; });
for (const p of ls("QUADS", ".QAD")) tryIt(p.split("/").pop()!, () => { const q = parseQad(latin1(ab(p))); return `${q.vertices.length / 2} verts ${q.quads.length / 4} quads ${q.neighbours.length} nb lists`; });
tryIt("ROAD.NFA", () => `${parseNfa(latin1(ab(join(root, "GROUND/ROAD.NFA")))).length} faces`);
for (const p of [...ls("SCRIPTS", ".SMA"), ...ls("SCRIPTS", ".POF")])
  tryIt(p.split("/").pop()!, () => { const r = parseSma(latin1(ab(p))); const a = smaActors(r); return `${r.children.length} blocks, ${a.length} actors, ${a.reduce((n, x) => n + x.sequences.length, 0)} sequences`; });
for (const p of ls("DATA", ".INI")) tryIt(p.split("/").pop()!, () => `${Object.keys(parseIni(latin1(ab(p)))).length} sections`);
const tables = readMcTables(ab(join(root, "CARBOU.EXE")));
let secs = 0, nS8b = 0;
for (const p of [...ls("SOUNDS", ".S8B"), ...ls("SYNCHRO", ".S8B")]) tryIt(p, () => { const s = decodeS8b(ab(p), tables); secs += s.samples.length / s.rate; nS8b++; return ""; });
let nTac = 0;
for (const p of ls("SYNCHRO", ".TAC")) tryIt(p, () => { const t = parseTac(ab(p)); nTac++; return t.samplesPerStep === 1568 ? "" : "odd step " + t.samplesPerStep; });
console.log(`\nS8B: ${nS8b} files, ${(secs / 60).toFixed(1)} min of audio; TAC: ${nTac}; total triangles in all DDD: ${tris}`);
console.log(`OK ${ok}, FAIL ${fail}`);
