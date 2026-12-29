// Ground coverage check: rasterise every triangle of a set of DDD files (top view, 1 unit = 1 px, 512x512
// centred on 0,0 like PLANVIEW.BMP) and report which road pixels of MAP/PLANINTER.BMP have no geometry.
// npx tsx tools/coverage.ts out.ppm prefix   (prefix x|s|l|"" )
import { readFileSync, writeFileSync } from "node:fs";
import { parseDdd, worldMatrices } from "../src/formats/ddd";
import { CARBOU_DATA } from "../datapath";
const base = CARBOU_DATA;
const [out, prefix = "x", extra = ""] = process.argv.slice(2);
const names = ["envi", "ville", "chateau", "espace", "ferme", "garage", "circuit", "sapin", "verger", "troute0"].map((n) => prefix + n).concat(extra ? extra.split(",") : []);
const cov = new Uint16Array(512 * 512);
const ymin = new Float32Array(512 * 512).fill(1e9);
for (const n of names) {
  const d = parseDdd(readFileSync(`${base}/MODELS/${n.toUpperCase()}.DDD`).buffer as ArrayBuffer);
  const W = worldMatrices(d);
  for (const [fi, fr] of d.frames.entries()) {
    const m = d.meshes[fr.index]; if (!m) continue;
    const M = process.env.NOHIER ? fr.matrix : W.frames[fi];
    const P = (i: number) => { const x = m.positions[i * 3], y = m.positions[i * 3 + 1], z = m.positions[i * 3 + 2];
      return [x * M[0] + y * M[4] + z * M[8] + M[12], x * M[1] + y * M[5] + z * M[9] + M[13], x * M[2] + y * M[6] + z * M[10] + M[14]]; };
    for (let f = 0; f < m.indices.length; f += 3) {
      const a = P(m.indices[f]), b = P(m.indices[f + 1]), c = P(m.indices[f + 2]);
      const xs = [a[0], b[0], c[0]], zs = [a[2], b[2], c[2]];
      const x0 = Math.max(-256, Math.floor(Math.min(...xs))), x1 = Math.min(255, Math.ceil(Math.max(...xs)));
      const z0 = Math.max(-256, Math.floor(Math.min(...zs))), z1 = Math.min(255, Math.ceil(Math.max(...zs)));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, pz = z + 0.5;
        const s1 = (b[0] - a[0]) * (pz - a[2]) - (b[2] - a[2]) * (px - a[0]);
        const s2 = (c[0] - b[0]) * (pz - b[2]) - (c[2] - b[2]) * (px - b[0]);
        const s3 = (a[0] - c[0]) * (pz - c[2]) - (a[2] - c[2]) * (px - c[0]);
        if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) {
          const k = (256 - 1 - z) * 512 + (x + 256); cov[k]++; ymin[k] = Math.min(ymin[k], (a[1] + b[1] + c[1]) / 3);
        }
      }
    }
  }
}
const pi = readFileSync(`${base}/MAP/PLANINTER.BMP`);
let road = 0, roadHole = 0, holes = 0;
const img = Buffer.alloc(512 * 512 * 3);
for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
  const k = y * 512 + x, v = pi[1078 + (511 - y) * 512 + x];
  const r = v !== 0;
  if (r) road++;
  if (!cov[k]) { holes++; if (r) roadHole++; }
  img.set(cov[k] ? (r ? [120, 120, 120] : [30, 90, 30]) : (r ? [255, 0, 0] : [140, 190, 255]), k * 3);
}
writeFileSync(out, Buffer.concat([Buffer.from("P6 512 512 255\n"), img]));
console.log({ files: names.length, uncoveredPixels: holes, roadPixels: road, uncoveredRoadPixels: roadHole });
