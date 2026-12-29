// Build three.js objects from CarBou DDD files.
import * as THREE from "three";
import { parseDdd, worldMatrices, type DddFile, type DddMaterial } from "../formats/ddd";
import { decodeBmp } from "../formats/bmp";

export class GameData {
  private files = new Set<string>();
  constructor(private base = "/gamedata/") {}
  async init() {
    this.files = new Set<string>(await (await fetch(this.base + "INDEX")).json());
  }
  has(path: string) {
    return this.files.has(path.replace(/\\/g, "/").toUpperCase());
  }
  // Over Tailscale the browser multiplexes every request on HTTP/2 and the proxy opens one backend
  // connection per request: hundreds at once overflow the server's listen queue (HTTP 502). Keep a
  // few requests in flight and retry a failed one.
  private active = 0;
  private waiting: (() => void)[] = [];
  async buffer(path: string): Promise<ArrayBuffer> {
    if (this.active >= 8) await new Promise<void>((go) => this.waiting.push(go));
    this.active++;
    try {
      const url = this.base + path.replace(/\\/g, "/").toUpperCase();
      for (let attempt = 0; ; attempt++) {
        const r = await fetch(url).catch(() => null);
        if (r?.ok) return await r.arrayBuffer();
        if (attempt >= 4 || (r && r.status < 500)) throw new Error(`${path}: HTTP ${r?.status ?? "network error"}`);
        await new Promise((t) => setTimeout(t, 250 * (attempt + 1)));
      }
    } finally {
      this.active--;
      this.waiting.shift()?.();
    }
  }
  async text(path: string) {
    return new TextDecoder("latin1").decode(await this.buffer(path));
  }
}

export interface LoadedModel {
  name: string;
  ddd: DddFile;
  group: THREE.Group;
  billboards: THREE.Object3D[];
  materials: Map<string, THREE.Material>;
  allMaterials: Map<string, THREE.Material[]>; // lit and unlit variants, by material name
  stats: { triangles: number; sprites: number; missingTextures: string[] };
}

// D3D shades the vertices before it interpolates the colour and modulates the palette texture.
export const vertexLighting = `
      vec3 n = normalize(normalMatrix * normal);
      vec3 kd = sRGBTransferOETF(vec4(diffuse, 1.0)).rgb;
      // VxMaterial defaults (+0x70 at VX3D 0x1000bdc0). The DDD loader does not set ambient.
      vertexLight = 0.3 * ambientLightColor + emissive;
      #if NUM_POINT_LIGHTS > 0
      for (int i = 0; i < NUM_POINT_LIGHTS; ++i) {
        vec3 delta = pointLights[i].position - mvPosition.xyz;
        float distance2 = dot(delta, delta);
        float range = pointLights[i].distance;
        // VX3D.DLL 0x100093A9: SetLight passes a 0x50-byte D3DLIGHT2.
        // Microsoft DirectX 5 SDK D3DIMREF.DOC, dvAttenuation0..2; DX6 D3DIM.DOC includes d == range.
        if (range > 0.0 && distance2 > range * range) continue;
        float d = sqrt(distance2);
        float attenuation = range > 0.0 && pointLights[i].decay > 0.0
          ? 0.1 + pointLights[i].decay * (1.0 - d / range) : 1.0;
        vertexLight += kd * pointLights[i].color * attenuation * max(dot(n, delta / max(d, 1e-6)), 0.0);
      }
      #endif
      vertexLight = clamp(vertexLight, 0.0, 1.0);`;

export const vxLighting: THREE.Material["onBeforeCompile"] = shader => {
  shader.vertexShader = `
    #include <colorspace_pars_fragment>
    #include <uv_pars_vertex>
    uniform vec3 diffuse, emissive, ambientLightColor;
    #if NUM_POINT_LIGHTS > 0
      struct PointLight { vec3 position; vec3 color; float distance; float decay; };
      uniform PointLight pointLights[NUM_POINT_LIGHTS];
    #endif
    varying vec3 vertexLight;
    void main() {
      #include <uv_vertex>
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);${vertexLighting}
      gl_Position = projectionMatrix * mvPosition;
    }`;
  shader.fragmentShader = `
    #include <uv_pars_fragment>
    #include <map_pars_fragment>
    #include <alphatest_pars_fragment>
    uniform float opacity;
    varying vec3 vertexLight;
    void main() {
      vec4 diffuseColor = vec4(1.0, 1.0, 1.0, opacity);
      #include <map_fragment>
      #include <alphatest_fragment>
      gl_FragColor = sRGBTransferEOTF(vec4(sRGBTransferOETF(diffuseColor).rgb * vertexLight, diffuseColor.a));
      #include <colorspace_fragment>
    }`;
};

export class ModelLoader {
  private texCache = new Map<string, Promise<THREE.Texture | null>>();
  /** "TexNorm" (detailed) or "TexLight" (light) big textures, as chosen by CCARBOU. */
  constructor(private data: GameData, private bigTextures: "TEXNORM" | "TEXLIGHT" = "TEXNORM") {}

  // CIEL, LCIEL and MONTAGN: one full-size paletted video block per frame, no audio.
  async skyAnimation(name: string, bitmap: string) {
    const [file, texture] = await Promise.all([this.data.buffer(`VMD/${name}.VMD`), this.texture(bitmap, false)]);
    if (!(texture instanceof THREE.DataTexture)) throw Error(`Missing ${bitmap}`);
    const vmd = new DataView(file), toc = vmd.getUint32(812, true), count = vmd.getUint16(6, true);
    const { width, height, data } = texture.image;
    if (!data || vmd.getUint16(12, true) !== width || vmd.getUint16(14, true) !== height || count !== 24)
      throw Error(`Invalid ${name} geometry`);
    const pixels = new Uint8Array(width * height);
    return (frame: number) => {
      const block = toc + count * 6 + frame * 16;
      if (!vmd.getUint8(block)) return; // Hold the last image at the midpoint.
      let p = vmd.getUint32(toc + frame * 6 + 2, true);
      const palette = frame ? p + 2 : 28;
      if (frame) p += 770;
      const mode = vmd.getUint8(p++), size = vmd.getUint32(p, true);
      if ((mode !== 130 && mode !== 131) || size > pixels.length * 2 || vmd.getUint32(p + 4, true) !== 0x56781234)
        throw Error(`Invalid ${name} frame ${frame}`);
      p += 8;
      const unpacked = new Uint8Array(size);
      for (let i = 0; i < size;) {
        const flags = vmd.getUint8(p++);
        for (let bit = 1; bit <= 128 && i < size; bit <<= 1) {
          if (flags & bit) unpacked[i++] = vmd.getUint8(p++);
          else {
            const pair = vmd.getUint16(p, true);
            p += 2;
            let src = i - 1 - ((i + 0x110 - ((pair & 255) | ((pair >> 4) & 0xf00))) & 4095);
            let length = 3 + ((pair >> 8) & 15);
            if (length === 18) length += vmd.getUint8(p++);
            for (; length; length--, src++) unpacked[i++] = src < 0 ? 32 : unpacked[src];
          }
        }
      }
      if (mode === 130) pixels.set(unpacked);
      else for (let i = 0, dst = 0; i < size;) {
        const run = unpacked[i++], end = dst + (run & 127) + 1;
        if (run < 128) dst = end;
        else if (unpacked[i] !== 255) while (dst < end) pixels[dst++] = unpacked[i++];
        else {
          i++;
          if ((end - dst) & 1) pixels[dst++] = unpacked[i++];
          while (dst < end) {
            if (i >= size) throw Error(`Truncated ${name} frame ${frame}`);
            const pairs = unpacked[i++];
            for (let j = 0; j < (pairs & 127) * 2; j++) pixels[dst++] = unpacked[i + (pairs < 128 ? j % 2 : j)];
            i += pairs < 128 ? 2 : (pairs & 127) * 2;
          }
        }
      }
      for (let i = 0; i < pixels.length; i++) {
        for (let c = 0; c < 3; c++) {
          const value = vmd.getUint8(palette + 3 * pixels[i] + c);
          data[4 * i + c] = (value << 2) | (value >> 4);
        }
      }
      texture.needsUpdate = true;
    };
  }

  texture(name: string, colorKey: boolean): Promise<THREE.Texture | null> {
    const key = name.toUpperCase() + (colorKey ? "#k" : "");
    let p = this.texCache.get(key);
    if (!p) {
      p = (async () => {
        // VX3D image search path: big textures folder first, then TEXTURES (Vx3DAddImageSearchPath order is a guess)
        const path = [`${this.bigTextures}/${name}`, `TEXTURES/${name}`].find((x) => this.data.has(x));
        if (!path) return null;
        const img = decodeBmp(await this.data.buffer(path));
        if (colorKey) {
          // VX3D keys black pixels. FOREA128, for example, stores black at palette index 254.
          for (let i = 0; i < img.data.length; i += 4)
            if ((img.data[i] | img.data[i + 1] | img.data[i + 2]) === 0) img.data[i + 3] = 0;
        }
        const tex = new THREE.DataTexture(img.data, img.width, img.height, THREE.RGBAFormat);
        tex.flipY = false; // BMP pixels and D3D texture coordinates both start at the top.
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        tex.name = name;
        return tex;
      })();
      this.texCache.set(key, p);
    }
    return p;
  }

  private async material(m: DddMaterial, ddd: DddFile, unlit: boolean, missing: string[]): Promise<THREE.Material> {
    const keyed = (m.flags & 0x20) !== 0;
    const texName = m.texture >= 0 ? ddd.textures[m.texture] : undefined;
    const map = texName ? await this.texture(texName, keyed) : null;
    if (texName && !map) missing.push(texName);
    const color = new THREE.Color().setRGB(m.diffuse[0], m.diffuse[1], m.diffuse[2], THREE.SRGBColorSpace);
    const params = {
      name: m.name,
      color,
      map,
      alphaTest: keyed ? 0.5 : 0,
      transparent: false,
      side: keyed ? THREE.DoubleSide : THREE.FrontSide,
    };
    return unlit ? new THREE.MeshBasicMaterial(params) : new THREE.MeshLambertMaterial({
      ...params, emissive: new THREE.Color().fromArray(m.emissive),
    });
  }

  async load(path: string): Promise<LoadedModel> {
    const ddd = parseDdd(await this.data.buffer(path));
    const group = new THREE.Group();
    group.name = path;
    const missing: string[] = [];
    const litMats = await Promise.all(ddd.materials.map((m) => this.material(m, ddd, false, missing)));
    const unlitMats = await Promise.all(ddd.materials.map((m) => this.material(m, ddd, true, missing)));
    const materials = new Map<string, THREE.Material>();
    ddd.materials.forEach((m, i) => materials.set(m.name, litMats[i]));
    const allMaterials = new Map<string, THREE.Material[]>();
    ddd.materials.forEach((m, i) => allMaterials.set(m.name.toLowerCase(), [litMats[i], unlitMats[i]]));
    let triangles = 0;

    const meshes = ddd.meshes.map((m) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
      if (m.litMode === 1) g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
      g.setAttribute("uv", new THREE.BufferAttribute(m.uvs, 2));
      // group faces by material
      const order = [...Array(m.faceMaterial.length).keys()].sort((a, b) => m.faceMaterial[a] - m.faceMaterial[b]);
      const idx = new Uint32Array(m.indices.length);
      order.forEach((f, k) => idx.set(m.indices.subarray(f * 3, f * 3 + 3), k * 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      let start = 0;
      for (let k = 0; k < order.length; k++) {
        const mat = m.faceMaterial[order[k]];
        if (k === order.length - 1 || m.faceMaterial[order[k + 1]] !== mat) {
          g.addGroup(start * 3, (k + 1 - start) * 3, mat);
          start = k + 1;
        }
      }
      if (m.litMode !== 1) g.computeVertexNormals();
      triangles += m.indices.length / 3;
      return { geo: g, unlit: m.litMode !== 1, name: m.name };
    });

    // Hierarchy children carry matrices local to their parent frame: compose them (FORMATS.md, "Hierarchy").
    const world = worldMatrices(ddd);
    for (const [fi, fr] of ddd.frames.entries()) {
      const src = meshes[fr.index];
      if (!src) continue;
      const mesh = new THREE.Mesh(src.geo, src.unlit ? unlitMats : litMats);
      mesh.name = fr.name;
      mesh.matrixAutoUpdate = false;
      // D3D row-vector matrix read as column-major = the column-vector matrix three.js expects
      mesh.matrix.fromArray(world.frames[fi]);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.userData.meshName = src.name;
      group.add(mesh);
    }

    // Sprites ("x3ds_s-*"): textured quads. Width = |row 0|, height = |row 2| of the matrix, centre = translation.
    // Rendered as Y-axis billboards (VX3D's exact orientation mode is a guess).
    const billboards: THREE.Object3D[] = [];
    const quad = new THREE.PlaneGeometry(2, 2);
    const uv = quad.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    for (const [si, sp] of ddd.sprites.entries()) {
      const mat = unlitMats[sp.index] ?? unlitMats[0];
      const m = world.sprites[si];
      const w = Math.hypot(m[0], m[1], m[2]);
      const h = Math.hypot(m[8], m[9], m[10]);
      const s = new THREE.Mesh(quad, mat);
      s.name = sp.name;
      s.position.set(m[12], m[13], m[14]);
      s.scale.set(w, h, 1);
      s.userData.billboard = true;
      billboards.push(s);
      group.add(s);
    }
    return { name: path, ddd, group, billboards, materials, allMaterials, stats: { triangles, sprites: ddd.sprites.length, missingTextures: [...new Set(missing)] } };
  }
}
