// DDD: VX3D scene file (CarBou models). Reverse engineered, see FORMATS.md.
// Layout: "DdD " magic, u32 version 0x00010000, u32 1, u32 0xCDCDCDCD, then 7 x (u32 count, u32 offset).
// Every record is framed by tags: u16 type + u16 0xDDD0, opening tag N and closing tag N+1.

export interface DddMaterial {
  name: string;
  flags: number; // 0x02 default, 0x20 = color keyed ("tr-" materials), 0x10 seen on chrome/wheels
  diffuse: [number, number, number, number];
  emissive: [number, number, number];
  power: number;
  specular: [number, number, number];
  unknown: number;
  texture: number; // index into textures, -1 = none
}

export interface DddMesh {
  name: string;
  a: number; // always 1
  litMode: number; // 1 = lit (normals valid), 2 = unlit/prelit (normals are NaN)
  positions: Float32Array; // xyz per vertex
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array; // 3 per face
  faceMaterial: Uint32Array; // material index per face
  faceNormals: Float32Array;
}

export interface DddNode {
  name: string;
  matrix: Float32Array; // 16 floats, D3D row-vector layout (translation in [12..14])
  index: number; // mesh index (frames) or material index (sprites)
}

export interface DddHierarchy {
  name: string;
  raw: Uint8Array;
  parent: number; // frame index
  children: { type: number; index: number }[]; // type 1 = frame, 2 = sprite
}

export interface DddFile {
  textures: string[];
  materials: DddMaterial[];
  meshes: DddMesh[];
  frames: DddNode[]; // tag 7: moveable with a mesh
  sprites: DddNode[]; // tag 9: "x3ds_s-*" textured sprites (VxSprite3D), index = material
  hierarchies: DddHierarchy[]; // tag 13 (0xd): parent frame -> children (their matrices are local to the parent)
}

const MARK = 0xddd0;

export function parseDdd(buf: ArrayBuffer): DddFile {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  const magic = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  if (magic !== "DdD ") throw new Error("Not a DDD file");
  const secs: Array<[number, number]> = [];
  for (let i = 0; i < 7; i++) secs.push([dv.getUint32(0x10 + 8 * i, true), dv.getUint32(0x14 + 8 * i, true)]);

  let o = 0;
  const tag = (want: number) => {
    const t = dv.getUint16(o, true);
    const m = dv.getUint16(o + 2, true);
    if (m !== MARK || t !== want) throw new Error(`DDD: tag ${want} expected at 0x${o.toString(16)}, got ${t}/${m.toString(16)}`);
    o += 4;
  };
  const cstr = () => {
    let e = o;
    while (u8[e] !== 0) e++;
    const s = String.fromCharCode(...u8.subarray(o, e));
    o = e + 1;
    return s;
  };
  const f32 = () => {
    const v = dv.getFloat32(o, true);
    o += 4;
    return v;
  };
  const u32 = () => {
    const v = dv.getUint32(o, true);
    o += 4;
    return v;
  };

  const textures: string[] = [];
  [, o] = secs[0];
  for (let i = 0; i < secs[0][0]; i++) {
    tag(1);
    textures.push(cstr());
    tag(2);
  }

  const materials: DddMaterial[] = [];
  [, o] = secs[1];
  for (let i = 0; i < secs[1][0]; i++) {
    tag(3);
    const name = cstr();
    const flags = u32();
    const diffuse: [number, number, number, number] = [f32(), f32(), f32(), f32()];
    const emissive: [number, number, number] = [f32(), f32(), f32()];
    const power = f32();
    const specular: [number, number, number] = [f32(), f32(), f32()];
    const unknown = u32();
    const texture = dv.getInt32(o, true);
    o += 4;
    tag(4);
    materials.push({ name, flags, diffuse, emissive, power, specular, unknown, texture });
  }

  const meshes: DddMesh[] = [];
  [, o] = secs[2];
  for (let i = 0; i < secs[2][0]; i++) {
    tag(5);
    const name = cstr();
    const a = dv.getUint16(o, true);
    const litMode = dv.getUint16(o + 2, true);
    o += 4;
    const nv = u32();
    const nf = u32();
    const positions = new Float32Array(nv * 3);
    const normals = new Float32Array(nv * 3);
    const uvs = new Float32Array(nv * 2);
    for (let v = 0; v < nv; v++) {
      positions[v * 3] = f32();
      positions[v * 3 + 1] = f32();
      positions[v * 3 + 2] = f32();
      normals[v * 3] = f32();
      normals[v * 3 + 1] = f32();
      normals[v * 3 + 2] = f32();
      uvs[v * 2] = f32();
      uvs[v * 2 + 1] = f32();
    }
    const indices = new Uint32Array(nf * 3);
    const faceMaterial = new Uint32Array(nf);
    const faceNormals = new Float32Array(nf * 3);
    for (let f = 0; f < nf; f++) {
      indices[f * 3] = u32();
      indices[f * 3 + 1] = u32();
      indices[f * 3 + 2] = u32();
      u32(); // always 0
      faceNormals[f * 3] = f32();
      faceNormals[f * 3 + 1] = f32();
      faceNormals[f * 3 + 2] = f32();
      faceMaterial[f] = u32();
    }
    tag(6);
    meshes.push({ name, a, litMode, positions, normals, uvs, indices, faceMaterial, faceNormals });
  }

  const readNodes = (sec: [number, number], open: number): DddNode[] => {
    const out: DddNode[] = [];
    o = sec[1];
    for (let i = 0; i < sec[0]; i++) {
      tag(open);
      const name = cstr();
      const matrix = new Float32Array(16);
      for (let k = 0; k < 16; k++) matrix[k] = f32();
      const index = u32();
      tag(open + 1);
      out.push({ name, matrix, index });
    }
    return out;
  };
  const frames = readNodes(secs[3], 7);
  const sprites = readNodes(secs[4], 9);

  // Section 6 (tag 0xd/0xe): "Hierarchy_<frame>" records: u32 parent frame, u32 type (byte 3: 1 frame, 2 sprite),
  // u32 n, n x u32 child type, n x u32 child index. Child matrices are relative to the parent frame.
  const hierarchies: DddHierarchy[] = [];
  o = secs[6][1];
  for (let i = 0; i < secs[6][0]; i++) {
    tag(0xd);
    const name = cstr();
    const start = o;
    // scan to the closing tag 0xe
    while (!(dv.getUint16(o, true) === 0xe && dv.getUint16(o + 2, true) === MARK)) o++;
    const raw = u8.slice(start, o);
    const h = new DataView(raw.buffer);
    const n = h.getUint32(8, true);
    if (12 + 8 * n !== raw.length) throw new Error(`hierarchy ${name}: ${raw.length} bytes for ${n} children`);
    const children = [...Array(n).keys()].map((k) => ({ type: raw[12 + 4 * k + 3], index: h.getUint32(12 + 4 * n + 4 * k, true) }));
    hierarchies.push({ name, raw, parent: h.getUint32(0, true), children });
    o += 4;
  }

  return { textures, materials, meshes, frames, sprites, hierarchies };
}

/** D3D row-vector product a x b (both 4x4, row-major as stored in DDD): applies a, then b. */
function mul(a: Float32Array, b: Float32Array): Float32Array {
  const r = new Float32Array(16);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[i * 4 + k] * b[k * 4 + j];
      r[i * 4 + j] = s;
    }
  return r;
}

/** World matrices of frames and sprites: a hierarchy child's matrix is local to its parent frame. */
export function worldMatrices(d: DddFile): { frames: Float32Array[]; sprites: Float32Array[] } {
  const parentOf = { 1: new Map<number, number>(), 2: new Map<number, number>() } as Record<number, Map<number, number>>;
  for (const h of d.hierarchies) for (const c of h.children) parentOf[c.type]?.set(c.index, h.parent);
  const frames: (Float32Array | undefined)[] = [];
  const frameWorld = (i: number, depth = 0): Float32Array => {
    if (frames[i]) return frames[i]!;
    const p = parentOf[1].get(i);
    const m = p === undefined || p === i || depth > 32 ? d.frames[i].matrix : mul(d.frames[i].matrix, frameWorld(p, depth + 1));
    return (frames[i] = m);
  };
  const fr = d.frames.map((_, i) => frameWorld(i));
  const sp = d.sprites.map((s, i) => {
    const p = parentOf[2].get(i);
    return p === undefined ? s.matrix : mul(s.matrix, fr[p]);
  });
  return { frames: fr, sprites: sp };
}
