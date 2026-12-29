// Text formats of CarBou: INI, PTH/DPH/VRT (2D vertex lists), QAD (road quads + neighbours), NFA (near faces).
// All files are CRLF Latin-1 text.

export function latin1(buf: ArrayBuffer): string {
  return new TextDecoder("latin1").decode(buf);
}

export type Ini = Record<string, Record<string, string>>;

export function parseIni(text: string): Ini {
  const out: Ini = {};
  let sec = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(";")) continue;
    const m = line.match(/^\[(.+)\]$/);
    if (m) {
      sec = m[1].trim();
      out[sec] ??= {};
      continue;
    }
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    (out[sec] ??= {})[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

/** "v  x  z" lines: 2D points on the ground plane (x, z). PTH paths may carry "# 1  CIRCULAR". */
export interface Path2D {
  points: Float32Array; // x,z pairs
  circular: boolean;
}

export function parseVertices2D(text: string): Path2D {
  const pts: number[] = [];
  let circular = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("v")) {
      const [, x, z] = line.trim().split(/\s+/);
      pts.push(parseFloat(x), parseFloat(z));
    } else if (/CIRCULAR/.test(line)) circular = true;
  }
  return { points: new Float32Array(pts), circular };
}

/** QAD: road made of quads "f a b c d" each followed by its neighbour list "nf n nf i j k". */
export interface QuadNet {
  vertices: Float32Array; // x,z pairs (may be empty: RCARBOU.QAD takes them from a .VRT file)
  quads: Uint32Array; // 4 per quad
  neighbours: number[][];
}

export function parseQad(text: string): QuadNet {
  const verts: number[] = [];
  const quads: number[] = [];
  const nbs: number[][] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim().split(/\s+/);
    if (t[0] === "v") verts.push(parseFloat(t[1]), parseFloat(t[2]));
    else if (t[0] === "f") quads.push(+t[1], +t[2], +t[3], +t[4]);
    else if (t[0] === "nf") nbs.push(t.slice(3).map(Number));
  }
  return { vertices: new Float32Array(verts), quads: new Uint32Array(quads), neighbours: nbs };
}

/** NFA: for each triangle of the ground mesh (ROUTE.DDD), "#nf  n#  i j k": the triangles sharing a vertex. */
export function parseNfa(text: string): number[][] {
  const out: number[][] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^#nf\s+(\d+)#(.*)$/);
    if (m) out.push(m[2].trim().split(/\s+/).filter(Boolean).map(Number));
  }
  return out;
}
