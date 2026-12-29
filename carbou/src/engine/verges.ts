import * as T from "three";

function randomStream(seed: number) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
}

export function groundNormals() {
  const random = randomStream(72);
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data.set([96 + 64 * random(), 96 + 64 * random(), 252, 255], i);
  }
  const map = new T.DataTexture(data, 64, 64);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.setScalar(3);
  map.generateMipmaps = map.needsUpdate = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  return map;
}

export function verges(world: T.Group, pairs: [T.Mesh,T.Mesh][], flower: T.Texture, mushroom: T.Texture) {
  const random = randomStream(443);
  const blades = new T.BufferGeometry();
  blades.setAttribute("position", new T.Float32BufferAttribute([
    -.4,0,0, -.12,0,0, -.55,.69,0, -.16,0,0, .13,0,0, .04,1,0, .08,0,0, .37,0,0, .53,.58,0,
  ], 3));
  blades.computeVertexNormals();
  const card = new T.PlaneGeometry(1, 1).scale(1, -1, 1).translate(0, .5, 0);
  const batches = [null, flower, mushroom].map(map => {
    const material = new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: .5 });
    const mesh = new T.InstancedMesh(map ? card : blades, material, 1024);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    world.add(mesh);
    return mesh;
  });
  const tiles = new Map<number, { p: T.Vector3; source: T.Mesh; kind: number; size: number; color: T.Color }[]>();
  const key = (x: number, z: number) => x * 65536 + z;
  const triangle = new T.Triangle();
  for (const [original, source] of pairs) {
    if (!Array.isArray(original.material) || source.parent !== world) continue;
    const g = original.geometry;
    for (const group of g.groups) {
      const map = (original.material[group.materialIndex!] as T.MeshLambertMaterial).map;
      if (!(map instanceof T.DataTexture) || !/^F?HERB/i.test(map.name)) continue;
      const pixels = map.image.data;
      if (!pixels) continue;
      for (let i = group.start; i < group.start + group.count; i += 3) {
        [triangle.a, triangle.b, triangle.c].forEach((v, j) =>
          v.fromBufferAttribute(g.attributes.position, g.index!.getX(i + j)).applyMatrix4(source.matrix));
        if (Math.abs(triangle.getNormal(new T.Vector3()).y) < .82) continue;
        const n = Math.min(256, Math.floor(triangle.getArea() * .52 + random()));
        for (let j = 0; j < n; j++) {
          let u = random(), v = random();
          if (u + v > 1) { u = 1-u; v = 1-v; }
          const p = triangle.a.clone().multiplyScalar(1-u-v).addScaledVector(triangle.b,u).addScaledVector(triangle.c,v);
          const k = key(Math.floor(p.x/16), Math.floor(p.z/16));
          if (!tiles.has(k)) tiles.set(k, []);
          const pick = random(), kind = pick < .03 ? 2 : pick < .23 ? 1 : 0;
          const offset = Math.floor(random() * pixels.length / 4) * 4;
          const color = kind ? new T.Color() : new T.Color().setRGB(
            pixels[offset]/255, pixels[offset+1]/255, pixels[offset+2]/255, T.SRGBColorSpace).multiplyScalar(1.35);
          tiles.get(k)!.push({ p, source, kind, color, size: (.12 + random() * .18) * (kind ? 1.6 : 1) });
        }
      }
    }
  }
  const transform = new T.Matrix4(), eye = new T.Vector3(), scale = new T.Vector3(), rotation = new T.Quaternion();
  return (camera: T.Camera) => {
    eye.copy(camera.position);
    eye.z *= -1;
    const x = Math.floor(eye.x/16), z = Math.floor(eye.z/16);
    const q = camera.quaternion;
    rotation.set(-q.x, -q.y, q.z, q.w);
    for (const mesh of batches) {
      mesh.count = 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      for (const { p, source, kind, size, color } of tiles.get(key(x+dx,z+dz)) ?? []) {
        const mesh = batches[kind];
        if (!source.visible || mesh.count === mesh.instanceMatrix.count) continue;
        const fade = Math.min(1, ((kind ? 32 : 18) - eye.distanceTo(p)) / 5);
        if (fade <= 0) continue;
        mesh.setMatrixAt(mesh.count, transform.compose(p, rotation, scale.setScalar(size * fade)));
        mesh.setColorAt(mesh.count++, color);
      }
    }
    for (const mesh of batches) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
}
