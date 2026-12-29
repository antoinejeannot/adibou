import * as T from "three";
import { KTXLoader } from "three/addons/loaders/KTXLoader.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { vertexLighting, type GameData, type LoadedModel } from "./scene";
import { groundNormals, verges } from "./verges";

// Keep the DDD meshes used for collisions, events and Original rendering untouched.
export async function makeRemaster(renderer: T.WebGLRenderer, data: GameData, detail: string,
  models: LoadedModel[], car: LoadedModel, carMove: T.Group, sun: T.PointLight,
  headlights: T.PointLight, storm: T.PointLight, bolt: T.Mesh, bolts: (T.Texture | null)[], opponents: T.Group[], effects: T.Group) {
  const scene = new T.Scene();
  const world = new T.Group();
  world.scale.z = -1;
  scene.add(world);
  const fog = scene.fog = new T.Fog(0x84baff, 85, 420);
  const normals = groundNormals();
  const vxDay = { value: 1 };
  const lights = [sun, headlights, storm].map(light => ({
    light, position: new T.Vector3(), color: light.color, distance: light.distance, decay: light.decay,
  }));
  const shade = vertexLighting.replaceAll("NUM_POINT_LIGHTS", "3").replaceAll("pointLights", "vxLights")
    .replace("ambientLightColor", "vec3(.3)");
  const compressed = renderer.extensions.has("WEBGL_compressed_texture_astc");
  const textures = new Map<string, Promise<T.Texture>>();
  function load(path: string) {
    let pending = textures.get(path);
    if (!pending) {
      const url = `/remaster/${path}`;
      pending = (compressed ? new KTXLoader().loadAsync(url + ".ktx") :
        new T.TextureLoader().loadAsync(url + ".webp")).then(map => {
        // Only clear and storm skies stay on screen. Transitions last one tick per frame.
        if (map instanceof T.CompressedTexture && path.startsWith("SKY/") && !/-(0|12)$/.test(path)) {
          map.mipmaps.shift();
          map.image.width /= 2;
          map.image.height /= 2;
        }
        map.wrapS = map.wrapT = T.RepeatWrapping;
        map.flipY = false;
        map.colorSpace = T.SRGBColorSpace;
        map.minFilter = T.LinearMipmapLinearFilter;
        map.anisotropy = 4;
        return map;
      });
      textures.set(path, pending);
    }
    return pending;
  }
  const folder = detail === "l" ? "TEXLIGHT" : "TEXNORM";
  function texture(src: T.Texture, keyed: boolean) {
    const name = src.name.toUpperCase();
    const dir = data.has(`${folder}/${name}`) ? folder : "TEXTURES";
    return load(`${dir}/${name.replace(/\.BMP$/, "")}${keyed ? "-key" : ""}`);
  }
  const frames = (name: string) => Promise.all(Array.from({ length: 24 }, (_, i) => load(`SKY/${name}-${i}`)));
  const [clouds, mountains, flashes] = await Promise.all([
    frames(detail === "l" ? "LCIEL" : "CIEL"), frames("MONTAGN"), Promise.all(bolts.map(t => texture(t!, true))),
  ]);
  const dome = new T.Mesh(new T.SphereGeometry(480, 48, 24),
    new T.MeshBasicMaterial({ side: T.BackSide, fog: false, map: clouds[0] }));
  const uv = dome.geometry.attributes.uv;
  dome.renderOrder = -1;
  dome.material.depthWrite = false;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)*6, 2.46-uv.getY(i)*3);
  scene.add(dome);
  const horizon = new Set<T.MeshBasicMaterial>();
  const sky = new Set<T.MeshBasicMaterial>();
  const pairs: [T.Mesh, T.Mesh][] = [];
  const vehicle = new T.Group();
  world.add(vehicle);
  const materials = new Map<T.Material, T.MeshBasicMaterial | T.MeshStandardMaterial>();
  const ready: Promise<void>[] = [];
  function convert(source: T.MeshBasicMaterial | T.MeshLambertMaterial) {
    const known = materials.get(source);
    if (known) return known;
    const mountain = source.map?.name.toUpperCase() === "MONTAGN.BMP";
    const cloud = source.map?.name.toUpperCase() === "CIEL256C.BMP";
    const mat = mountain || cloud || source instanceof T.MeshBasicMaterial ?
      new T.MeshBasicMaterial({ fog: !mountain && !cloud }) :
      new T.MeshStandardMaterial({ roughness: 0.83, emissive: source.emissive });
    mat.color = source.color; // The traffic scripts mutate this color.
    mat.side = source.side;
    mat.alphaTest = source.alphaTest;
    const name = source.map?.name ?? "";
    if (mat instanceof T.MeshStandardMaterial && /HERB|ROUT|ROIN|ROUINT|TERRE|SABL|LABOU/i.test(name)) {
      mat.normalMap = normals;
      mat.normalScale.setScalar(.52);
    }
    const tree = /^(F?ARB|BUISS|F?FORE)/i.test(name);
    mat.customProgramCacheKey = () => tree ? "crown" : "base";
    mat.onBeforeCompile = shader => {
      if (mat instanceof T.MeshStandardMaterial) {
        shader.uniforms.vxLights = { value: lights };
        shader.uniforms.vxDay = vxDay;
        shader.uniforms.lightning = { value: storm.color };
        shader.vertexShader = `
          #include <colorspace_pars_fragment>
          uniform vec3 diffuse, emissive;
          struct VXLight { vec3 position; vec3 color; float distance; float decay; };
          uniform VXLight vxLights[3];
          varying vec3 vertexLight;
        ` + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
          ${shade}`);
        // Keep the original palette modulation. Use PBR irradiance for relief and soft shadows.
        shader.fragmentShader = "uniform float vxDay;\nuniform vec3 lightning;\nvarying vec3 vertexLight;\n" + shader.fragmentShader
          .replace("#include <map_fragment>", "diffuseColor.rgb = vec3(1.);\n#include <map_fragment>")
          .replace("#include <opaque_fragment>", `
            vec3 palette = sRGBTransferEOTF(vec4(sRGBTransferOETF(diffuseColor).rgb * vertexLight,1.)).rgb;
            vec3 relief = outgoingLight / max(diffuseColor.rgb,vec3(.01));
            outgoingLight = palette * clamp(1.0 + .20*relief - .20*vxDay, 1.0-.20*vxDay, 1.15);
            outgoingLight *= 1. - .08*lightning.r;
            #include <opaque_fragment>`);
      }
      if (tree) {
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
          #include <map_fragment>
          vec2 crown = vMapUv - vec2(.5,.36);
          diffuseColor.rgb *= 1.07 - .36*vMapUv.y + .16*smoothstep(.32,.5,length(crown))*(1.-vMapUv.y);
        `);
      }
    };
    if (cloud) sky.add(mat as T.MeshBasicMaterial);
    else if (mountain) horizon.add(mat as T.MeshBasicMaterial);
    else if (source.map) ready.push(texture(source.map, !!source.alphaTest).then(t => { mat.map = t; }));
    materials.set(source, mat);
    return mat;
  }
  const smooth = new Map<T.BufferGeometry, T.BufferGeometry>();
  function addModel(group: T.Object3D, parent: T.Group) {
    for (const source of group.children) {
      if (!(source instanceof T.Mesh)) continue;
      let geometry = source.geometry;
      if (parent !== world) {
        if (!smooth.has(geometry)) smooth.set(geometry, toCreasedNormals(geometry, Math.PI / 4));
        geometry = smooth.get(geometry)!;
      }
      const mat = Array.isArray(source.material) ? source.material.map(convert) : convert(source.material);
      const mesh = new T.Mesh(geometry, mat);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(source.matrix);
      mesh.receiveShadow = !source.userData.billboard;
      mesh.castShadow = source !== bolt && !/ciel|montagn|route|sol|terrain/i.test(source.name);
      parent.add(mesh);
      pairs.push([source, mesh]);
    }
  }
  for (const model of models) addModel(model.group, world);
  addModel(car.group, vehicle);
  const rivals = opponents.map(move => {
    const copy = new T.Group();
    world.add(copy);
    addModel(move.children[0], copy);
    return copy;
  });
  await Promise.all(ready);
  const scatter = verges(world, pairs, await load("TEXTURES/FLEUR32A-key"), await load("TEXTURES/FCHAM64A-key"));
  const daylight = new T.DirectionalLight();
  const lamp = new T.SpotLight(0xfff2c0, 100, 25, 0.89, 0.7);
  const flash = new T.PointLight(0, 95, 30, 1.4);
  const fill = new T.HemisphereLight(0xfff9ef, 0xb5c6e8);
  vehicle.add(lamp, lamp.target);
  world.add(flash);
  scene.add(daylight, daylight.target, fill);
  Object.assign(daylight.shadow.camera, { left: -32, right: 32, bottom: -32, top: 32, far: 140 });
  daylight.shadow.camera.updateProjectionMatrix();
  daylight.shadow.mapSize.set(512, 512);
  lamp.shadow.mapSize.set(256, 256);
  for (const light of [daylight, lamp]) {
    light.shadow.normalBias = 0.04;
    light.shadow.bias = -0.0004;
    light.shadow.radius = 2;
  }
  const target = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace });
  const resolution = new T.Vector2();
  const bloom = { value: 0 };
  // Threshold bright highlights in the FXAA pass. No second full-size blur buffer.
  const quad = new FullScreenQuad(new T.ShaderMaterial({
    uniforms: { tDiffuse: { value: target.texture }, resolution: { value: resolution }, bloom, vxDay },
    vertexShader: FXAAShader.vertexShader,
    fragmentShader: "uniform float bloom, vxDay;\n" + FXAAShader.fragmentShader.replace(/void main\(\) \{[\s\S]*$/, `
      void main() {
        vec3 color = ApplyFXAA(tDiffuse, resolution, vUv).rgb;
        if (bloom > 0.0) {
          for (int i = 0; i < 8; ++i) {
            float a = float(i) * 0.785398;
            vec3 c = texture2D(tDiffuse, vUv + vec2(cos(a),sin(a))*resolution*4.).rgb;
            color += bloom * max(c - 0.65, 0.) / 8.;
          }
        }
        float y = dot(color,vec3(.2126,.7152,.0722));
        color *= mix(1.0 + .25*smoothstep(.09,.19,y),
                     .78 + .33*smoothstep(.106,.143,y) - .10*smoothstep(.143,.175,y),vxDay);
        gl_FragColor = vec4(max(mix(vec3(y),color,1.10),0.),1.);
        #include <colorspace_fragment>
      }`),
    depthTest: false, depthWrite: false,
  }));
  let quality = 2, slow = 0, last = 0;
  return function render(camera: T.PerspectiveCamera, skyFrame: number, now: number, width: number) {
    // Ignore tab suspension. Degrade only after sustained missed 33 ms deadlines.
    const elapsed = now - last;
    last = now;
    slow = elapsed > 38 && elapsed < 250 ? slow + 1 : Math.max(0, slow - 2);
    if (quality && slow >= 24) { quality--; slow = 0; }
    const dpr = Math.min(devicePixelRatio, [1, 1.5, 2][quality]);
    const w = Math.max(4, Math.round(width * dpr / 4) * 4);
    if (effects.parent !== world) world.add(effects);
    // At full device density, only render the rows behind the windshield.
    const inside = !car.group.visible;
    const height = Math.round(w * (inside ? 288 : 480) / 640);
    if (renderer.domElement.width !== w || renderer.domElement.height !== height) {
      renderer.setSize(w, height, false);
    }
    renderer.domElement.classList.toggle("windshield", inside);
    if (inside) camera.setViewOffset(640, 480, 0, 48, 640, 288);
    renderer.domElement.dataset.quality = String(quality);
    renderer.shadowMap.enabled = daylight.castShadow = lamp.castShadow = quality === 2;
    renderer.toneMapping = T.NoToneMapping;
    dome.position.copy(camera.position);
    dome.material.map = clouds[skyFrame];
    for (const m of sky) m.map = clouds[skyFrame];
    for (const m of horizon) m.map = mountains[skyFrame];
    vehicle.position.copy(carMove.position);
    vehicle.rotation.copy(carMove.rotation);
    rivals.forEach((copy, i) => {
      const move = opponents[i];
      copy.visible = move.visible;
      copy.position.copy(move.position);
      copy.rotation.copy(move.rotation);
    });
    const q = camera.quaternion;
    for (const [source, mesh] of pairs) {
      mesh.visible = source.visible && source.parent!.visible;
      if (!mesh.visible || !source.userData.billboard) continue;
      mesh.position.copy(source.position);
      mesh.scale.copy(source.scale);
      mesh.quaternion.set(-q.x, -q.y, q.z, q.w);
      mesh.updateMatrix();
      if (source === bolt) {
        const index = bolts.indexOf((source.material as T.MeshBasicMaterial).map);
        (mesh.material as T.MeshBasicMaterial).map = flashes[index];
      }
    }
    scatter(camera);
    camera.updateMatrixWorld();
    for (const l of lights) {
      l.light.getWorldPosition(l.position).applyMatrix4(camera.matrixWorldInverse);
      l.distance = l.light.distance;
      l.decay = l.light.decay;
    }
    const day = vxDay.value = sun.color.r;
    dome.material.color.setRGB(.96 + .09*day, .42 + .62*day, .24 + .76*day);
    for (const m of sky) m.color = dome.material.color;
    daylight.position.copy(sun.position).setLength(70).add(camera.position);
    daylight.target.position.copy(camera.position);
    daylight.color.copy(sun.color);
    daylight.intensity = 2.25;
    fill.intensity = 0.32 + 0.88 * day;
    lamp.color.copy(headlights.color);
    lamp.distance = headlights.distance;
    lamp.intensity = 34 + 14 * headlights.decay;
    lamp.position.copy(headlights.position);
    lamp.target.position.set(0, 0, headlights.position.z + 7);
    flash.position.copy(storm.position);
    flash.color.copy(storm.color);
    fog.color.setRGB(.24, .035 + day * .43, .06 + day * .94);
    bloom.value = quality === 2 ? 0.08 + (1-day)*0.3 + flash.color.r*0.55 : 0;
    target.setSize(w, height);
    resolution.set(1/w, 1/target.height);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    if (inside) camera.clearViewOffset();
    renderer.setRenderTarget(null);
    quad.render(renderer);
    return w;
  };
}
