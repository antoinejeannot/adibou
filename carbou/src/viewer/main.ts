// CarBou native spike viewer: renders the CarBou world from the original DDD/BMP files, the player car,
// debug overlays for the PTH racing lines and QAD road quads, and a driving test with the decoded physics.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GameData, ModelLoader, type LoadedModel } from "../engine/scene";
import { parseIni, parseQad, parseVertices2D } from "../formats/text";
import { decodeBmp } from "../formats/bmp";
import { AccelWheel, parseVoitureUtil, type Pedal, type Steer } from "../engine/car";

const q = new URLSearchParams(location.search);
const detail = (q.get("detail") ?? "x").toLowerCase(); // x (max), s (medium), l (light): CCARBOU detail levels
const hud = document.getElementById("hud")!;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: q.has("shot") });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec8f0);
if (!q.has("nofog")) scene.fog = new THREE.Fog(0x8ec8f0, 120, 420);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
scene.add(new THREE.AmbientLight(0xffffff, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-0.4, 1, 0.3);
scene.add(sun);

// DDD files are Direct3D left-handed (x right, y up, z forward). Mirror z once at the root:
// three.js flips the face winding automatically for a negative-determinant world matrix.
const world = new THREE.Group();
world.scale.z = -1;
scene.add(world);

const data = new GameData();
await data.init();
const loader = new ModelLoader(data, detail === "l" ? "TEXLIGHT" : "TEXNORM");
const modules = parseIni(await data.text("DATA/MODULES.INI"));
const reglages = parseIni(await data.text("DATA/REGLAGES.INI"));

const zoneNames = ["envi", "ville", "chateau", "espace", "ferme", "garage", "circuit", "sapin", "verger", "troute0"];
const t0 = performance.now();
const models: LoadedModel[] = await Promise.all(zoneNames.map((z) => loader.load(`MODELS/${detail}${z}.ddd`)));
const route = await loader.load("MODELS/ROUTE.DDD");
const car = await loader.load("MODELS/CARBOU.DDD");
const loadMs = performance.now() - t0;
const billboards: THREE.Object3D[] = [];
for (const m of models) {
  world.add(m.group);
  billboards.push(...m.billboards);
}
route.group.visible = q.has("route");
world.add(route.group);

// Player car: CouleurVoiture recolours x3ds_mat_bcarros (body). Keep the model's own frame, put it under a moveable.
// The car frame matrix in CARBOU.DDD is degenerate (axes permuted, scale 1.82): the game overrides it with
// VxMoveable::SetPosition/SetRotation at load (FUN_0040f1a0), so use identity. Mesh nose = +Z, wheels at y=0.
const carMove = new THREE.Group();
world.add(carMove);
for (const c of car.group.children) {
  c.matrix.identity();
  c.matrix.decompose(c.position, c.quaternion, c.scale);
}
carMove.add(car.group);
const bodyColour = q.get("colour"); // CouleurVoiture preview, e.g. colour=ff4040
if (bodyColour) (car.materials.get("x3ds_mat_bcarros") as THREE.MeshLambertMaterial).color.set("#" + bodyColour);

// Debug overlays: racing lines (PTH, 2D) and road quads (QAD/VRT, 2D), lifted to the ground with raycasts.
const overlays = new THREE.Group();
overlays.visible = q.has("paths");
world.add(overlays);
const ray = new THREE.Raycaster();
const groundTargets = [route.group];
const down = new THREE.Vector3(0, -1, 0);
function groundY(x: number, z: number, fallback = 0): number {
  const p = world.localToWorld(new THREE.Vector3(x, 60, z));
  ray.set(p, down);
  const hit = ray.intersectObjects(groundTargets, true)[0];
  return hit ? world.worldToLocal(hit.point.clone()).y : fallback;
}
route.group.updateMatrixWorld(true);
world.updateMatrixWorld(true);
{
  for (const [file, color] of [["PATHES/CIRCUIT0.PTH", 0xff0000], ["PATHES/CIRCUIT50.PTH", 0xffff00], ["PATHES/CIRCUIT100.PTH", 0x00ff00]] as const) {
    const p = parseVertices2D(await data.text(file));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < p.points.length; i += 2) pts.push(new THREE.Vector3(p.points[i], groundY(p.points[i], p.points[i + 1]) + 0.3, p.points[i + 1]));
    if (p.circular) pts.push(pts[0].clone());
    overlays.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false })));
  }
  const qad = parseQad(await data.text("QUADS/ROUTE50.QAD"));
  const seg: THREE.Vector3[] = [];
  const V = qad.vertices;
  for (let f = 0; f < qad.quads.length; f += 4) {
    for (let k = 0; k < 4; k++) {
      const a = qad.quads[f + k], b = qad.quads[f + ((k + 1) & 3)];
      seg.push(new THREE.Vector3(V[a * 2], 0, V[a * 2 + 1]), new THREE.Vector3(V[b * 2], 0, V[b * 2 + 1]));
    }
  }
  for (const s of seg) s.y = groundY(s.x, s.z) + 0.15;
  overlays.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: 0x00ffff, depthTest: false })));
}

// Zone map: MAP/PLANVIEW.BMP, 512x512, palette index = zone number (Zone001..071 of VIEWZON*.INI and the
// hard-coded event table). Lookup as in FUN_0041fd90: pixel (x + 256, 256 - z), top-down.
const planview = decodeBmp(await data.buffer("MAP/PLANVIEW.BMP"));
function zoneAt(x: number, z: number): number {
  const px = Math.round(x) + 256, py = 256 - Math.round(z);
  if (px < 0 || py < 0 || px >= 512 || py >= 512) return 0;
  return planview.indices![py * 512 + px];
}
const viewZones = parseIni(await data.text(`DATA/VIEWZON${detail.toUpperCase()}.INI`));
const byName = new Map<string, THREE.Object3D>();
for (const m of models) for (const c of m.group.children) byName.set(c.name.toLowerCase(), c);
let shownZone = -1;
function applyViewZone(zone: number) {
  // VIEWZON: when the car is in ZoneNNN, the listed frames are hidden (manual occlusion culling)
  if (zone === 0 || zone === shownZone || !q.has("viewzones")) return;
  shownZone = zone;
  const hide = new Set((viewZones[`Zone${String(zone).padStart(3, "0")}`]?.Hide ?? "").toLowerCase().split(","));
  for (const [n, o] of byName) if (!o.userData.billboard) o.visible = !hide.has(n);
}

// Module start points (MODULES.INI)
const sel = document.getElementById("module") as HTMLSelectElement;
for (const name of Object.keys(modules)) sel.add(new Option(name, name));
sel.value = q.get("module") ?? "Garage";
let heading = 0; // radians, D3D convention: forward = (sin h, 0, cos h)
function placeCar(name: string) {
  const m = modules[name];
  const [x, y, z] = m.InPosition.split(",").map(Number);
  heading = (parseFloat(m.InHeading) * Math.PI) / 180;
  carMove.position.set(x, y, z);
  carMove.rotation.set(0, heading, 0);
  phys.speed = 0;
  phys.wheel = 0;
}
const phys = new AccelWheel(parseVoitureUtil(reglages.General.VoitureUtil));
placeCar(sel.value);
sel.onchange = () => {
  placeCar(sel.value);
  frameCar();
};

// Cameras
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI * 0.495;
function carWorldPos() {
  return carMove.getWorldPosition(new THREE.Vector3());
}
function frameCar() {
  const c = carWorldPos();
  orbit.target.copy(c);
  camera.position.copy(c).add(new THREE.Vector3(4.5, 2.5, 4.5));
}
const camParam = q.get("cam"); // x,y,z,tx,ty,tz in DDD coordinates, for reproducible screenshots
if (camParam) {
  const v = camParam.split(",").map(Number);
  camera.position.copy(world.localToWorld(new THREE.Vector3(v[0], v[1], v[2])));
  orbit.target.copy(world.localToWorld(new THREE.Vector3(v[3], v[4], v[5])));
} else frameCar();

type Mode = "orbit" | "fly" | "drive";
let mode: Mode = "orbit";
const buttons = { orbit: "mOrbit", fly: "mFly", drive: "mDrive" } as const;
function setMode(m: Mode) {
  mode = m;
  for (const [k, id] of Object.entries(buttons)) document.getElementById(id)!.classList.toggle("on", k === m);
  orbit.enabled = m === "orbit";
  document.getElementById("pads")!.classList.toggle("on", m === "drive");
  if (m === "orbit") frameCar();
}
document.getElementById("mOrbit")!.onclick = () => setMode("orbit");
document.getElementById("mFly")!.onclick = () => setMode("fly");
document.getElementById("mDrive")!.onclick = () => setMode("drive");
const tRoute = document.getElementById("tRoute")!;
tRoute.classList.toggle("on", route.group.visible);
tRoute.onclick = () => tRoute.classList.toggle("on", (route.group.visible = !route.group.visible));
const tPaths = document.getElementById("tPaths")!;
tPaths.classList.toggle("on", overlays.visible);
tPaths.onclick = () => tPaths.classList.toggle("on", (overlays.visible = !overlays.visible));

// Input: keyboard + touch pads
const keys = new Set<string>();
addEventListener("keydown", (e) => keys.add(e.code));
addEventListener("keyup", (e) => keys.delete(e.code));
const pads: Record<string, boolean> = {};
for (const id of ["pLeft", "pRight", "pBrake", "pGas"]) {
  const el = document.getElementById(id)!;
  const on = (v: boolean) => (e: Event) => {
    e.preventDefault();
    pads[id] = v;
    el.classList.toggle("down", v);
  };
  el.addEventListener("pointerdown", on(true));
  el.addEventListener("pointerup", on(false));
  el.addEventListener("pointercancel", on(false));
  el.addEventListener("pointerleave", on(false));
}
// Fly look: drag
let yaw = 0, pitch = -0.2, dragging = false, lx = 0, ly = 0;
renderer.domElement.addEventListener("pointerdown", (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
addEventListener("pointerup", () => (dragging = false));
addEventListener("pointermove", (e) => {
  if (!dragging || mode !== "fly") return;
  yaw -= (e.clientX - lx) * 0.005;
  pitch = Math.max(-1.5, Math.min(1.5, pitch - (e.clientY - ly) * 0.005));
  lx = e.clientX; ly = e.clientY;
});

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// Main loop
let last = performance.now(), fpsT = last, frames = 0, fps = 0;
const tmp = new THREE.Vector3();
renderer.setAnimationLoop((now) => {
  const ms = now - last;
  last = now;
  frames++;
  if (now - fpsT > 500) { fps = (frames * 1000) / (now - fpsT); frames = 0; fpsT = now; }

  if (mode === "drive") {
    const dt = Math.min(ms / 66, 1.5);
    const pedal: Pedal = keys.has("ArrowUp") || pads.pGas ? 1 : keys.has("ArrowDown") || pads.pBrake ? 2 : 0;
    const left = keys.has("ArrowLeft") || pads.pLeft, right = keys.has("ArrowRight") || pads.pRight;
    const steer: Steer = left && !right ? 2 : right && !left ? 1 : 0;
    const [dist, dyaw] = phys.step(dt, pedal, steer);
    heading += dyaw;
    carMove.position.x += Math.sin(heading) * dist;
    carMove.position.z += Math.cos(heading) * dist;
    carMove.position.y = groundY(carMove.position.x, carMove.position.z, carMove.position.y);
    carMove.rotation.set(0, heading, 0);
    // chase camera
    const back = new THREE.Vector3(carMove.position.x - Math.sin(heading) * 7, carMove.position.y + 3, carMove.position.z - Math.cos(heading) * 7);
    camera.position.lerp(world.localToWorld(back), 0.15);
    camera.lookAt(world.localToWorld(tmp.set(carMove.position.x, carMove.position.y + 1, carMove.position.z)));
  } else if (mode === "fly") {
    const sp = (keys.has("ShiftLeft") ? 60 : 20) * (ms / 1000);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
    const rightV = new THREE.Vector3(1, 0, 0).applyEuler(camera.rotation);
    if (keys.has("KeyW")) camera.position.addScaledVector(fwd, sp);
    if (keys.has("KeyS")) camera.position.addScaledVector(fwd, -sp);
    if (keys.has("KeyA")) camera.position.addScaledVector(rightV, -sp);
    if (keys.has("KeyD")) camera.position.addScaledVector(rightV, sp);
    if (keys.has("KeyE")) camera.position.y += sp;
    if (keys.has("KeyQ")) camera.position.y -= sp;
  } else orbit.update();

  // Y-axis billboards: face the camera (computed in the mirrored world space)
  const camLocal = world.worldToLocal(camera.position.clone());
  for (const b of billboards) b.rotation.y = Math.atan2(camLocal.x - b.position.x, camLocal.z - b.position.z);

  renderer.render(scene, camera);
  const info = renderer.info.render;
  const p = carMove.position;
  const zone = zoneAt(p.x, p.z);
  applyViewZone(zone);
  hud.textContent =
    `CarBou native spike — detail ${detail.toUpperCase()}  ${fps.toFixed(0)} fps\n` +
    `draw calls ${info.calls}  triangles ${info.triangles}  load ${loadMs.toFixed(0)} ms\n` +
    `car ${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)}  speed ${(phys.speed / 0.066).toFixed(1)} u/s  wheel ${phys.wheel.toFixed(3)}  zone ${zone}\n` +
    `mode ${mode}  (Drive: arrows or pads; Fly: WASD QE + drag)`;
});

const missing = [...new Set(models.flatMap((m) => m.stats.missingTextures))];
console.log("models", models.map((m) => `${m.name}: ${m.stats.triangles} tris, ${m.stats.sprites} sprites`).join("\n"));
if (missing.length) console.warn("missing textures", missing);
(window as unknown as Record<string, unknown>).carbou = { scene, camera, world, models, route, car, carMove, setMode, placeCar, missing };
if (q.has("drive")) setMode("drive");
