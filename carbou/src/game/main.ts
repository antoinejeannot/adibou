// CarBou MVP vertical slice: drive from the place given by TEMP\CARBOU.PHO [DEV] to a place's road, with the
// original cockpit, the on-board computer's road events and voice, fuel, and the [Conduite] exit contract.
import * as THREE from "three";
import { GameData, ModelLoader, vxLighting, type LoadedModel } from "../engine/scene";
import { parseIni } from "../formats/text";
import { decodeBmp } from "../formats/bmp";
import { AccelWheel, parseVoitureUtil, type Pedal, type Steer } from "../engine/car";
import { readDev, conduiteValues, writeConduite, SLOTS, type ConduiteResult } from "./pho";
import { QuadCorridor } from "./road";
import { ZoneEvents } from "./events";
import { ScriptRunner } from "./script";
import { Audio, type Playing } from "./audio";
import { Cockpit, HELP_LINES, type Hotspot } from "./cockpit";
import { MapScreen, SLOT_LINES } from "./map";
import { nextPho, showArrival } from "./arrival";
import { Race, parsePth, ribbonQad, OPPONENT_MODELS } from "./race";
import { makeRemaster } from "../engine/remaster";

const q = new URLSearchParams(location.search);
const detail = (q.get("detail") ?? "x").toLowerCase();
// Fixed dt = 1 for wheel boost, wall slide and integer fuel use. Render between ticks.
const TICK_MS = 66;

// ---------- stage: a 4:3 box, like the ScummVM page; WebGL below, the 640x480 cockpit above ----------
const stage = document.getElementById("stage")!;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: q.has("shot") });
let desiredScale: 1 | 2 = q.get("scale") === "2" ? 2 : 1;
renderer.setSize(640 * desiredScale, 480 * desiredScale, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.id = "world";
stage.prepend(renderer.domElement);
const hd = document.querySelector<HTMLButtonElement>("#hd")!;
function setScale(scale: 1 | 2) {
  desiredScale = scale;
  hd.setAttribute("aria-pressed", String(scale === 2));
}
setScale(desiredScale);
hd.addEventListener("click", () => setScale(desiredScale === 2 ? 1 : 2));
const camera = new THREE.PerspectiveCamera(46.8, 4 / 3, 0.1, 1000); // VX3D fov pi/3 horizontal (0x475938 * 0x475970) -> 46.8 deg vertical at 4:3
let stageWidth = 0;
function layout() {
  const w = Math.min(innerWidth, (innerHeight * 4) / 3), h = (w * 3) / 4;
  stageWidth = w;
  Object.assign(stage.style, { width: `${w}px`, height: `${h}px`, left: `${(innerWidth - w) / 2}px`, top: `${(innerHeight - h) / 2}px` });
}
layout();
addEventListener("resize", layout);

// ---------- data ----------
const data = new GameData();
await data.init();
const cockpit = new Cockpit(data);
const overlay = cockpit.canvas;
overlay.id = "cockpit";
stage.append(overlay);
const vmdOverlay = document.createElement("canvas");
vmdOverlay.id = "vmd";
vmdOverlay.width = 640;
vmdOverlay.height = 480;
vmdOverlay.hidden = true;
vmdOverlay.style.pointerEvents = "none";
stage.append(vmdOverlay);
const ini = async (p: string) => parseIni(await data.text(p));
const [modules, reglages, volumes] = await Promise.all([ini("DATA/MODULES.INI"), ini("DATA/REGLAGES.INI"), ini("DATA/VOLUMES.INI")]);

// TEMP\CARBOU.PHO: ?pho=<url-encoded ini>, or window.carbouPho set by the host page, or a default profile
const defaultPho = "[DEV]\r\nLieu=666\r\nFirstTime=0\r\nEssence=10000\r\nEtatVoiture=100\r\nKlaxon=1\r\nCouleurVoiture=4\r\nNiveau=1\r\n";
let pho: string = q.get("pho") ?? (window as unknown as { carbouPho?: string }).carbouPho ?? defaultPho;
const dev = readDev(pho);
if (dev.slot === 0) dev.slot = 1; // Lieu unknown: the EXE keeps the car where it is; we start at Envi (guess)

const scene = new THREE.Scene();
const sky = new THREE.Color(detail === "s" ? 0x9badff : 0x104010);
scene.background = sky;
scene.add(new THREE.AmbientLight(0xffffff, 0.3));
const sun = new THREE.PointLight(0xffffff, 1, 0, 0);
sun.position.set(50, 200, 100); // FUN_00417830: (50,200,-100) in the D3D world.
scene.add(sun);
const world = new THREE.Group();
world.scale.z = -1; // D3D left-handed -> three.js
scene.add(world);

const loader = new ModelLoader(data, detail === "l" ? "TEXLIGHT" : "TEXNORM");
const weather = detail === "s" ? [] : [
  loader.skyAnimation(detail === "l" ? "LCIEL" : "CIEL", "CIEL256C.BMP"),
  loader.skyAnimation("MONTAGN", "MONTAGN.BMP"),
];
const zoneFiles = ["envi", "ville", "chateau", "espace", "ferme", "garage", "circuit", "sapin", "verger", "troute0"];
const t0 = performance.now();
const [models, route, car, audio, skyTextures, bolts] = await Promise.all([
  Promise.all(zoneFiles.map((z) => loader.load(`MODELS/${detail}${z}.ddd`))),
  loader.load("MODELS/ROUTE.DDD"),
  loader.load("MODELS/CARBOU.DDD"),
  (async () => {
    const a = new Audio(data);
    await a.init(volumes.General ?? {});
    return a;
  })(),
  Promise.all(weather),
  Promise.all(Array.from({ length: 5 }, (_, i) => loader.texture(`STORM${i + 1}.BMP`, true))),
  cockpit.init(dev.couleur),
]);
const thunderBuffer = await audio.buffer("SOUNDS/TONERRE1.S8B");
const billboards: THREE.Object3D[] = [];
for (const m of models as LoadedModel[]) {
  world.add(m.group);
  billboards.push(...m.billboards);
}
for (const model of [...models, route, car])
  for (const material of model.materials.values()) material.onBeforeCompile = vxLighting;
route.group.visible = false; // x3ds_Route is hidden by the EXE (VxMoveable::Hide, FUN at carbou.c:15949)
world.add(route.group);
world.updateMatrixWorld(true);
for (const paint of skyTextures) paint(0);
const storm = new THREE.PointLight(0x000000, 1, 30, 0);
storm.name = "TheStorm";
world.add(storm);
const bolt = world.getObjectByName("x3ds_s-storm") as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
bolt.visible = false;
bolt.material.map = bolts[0] ?? bolt.material.map;
bolt.scale.set(2, 10, 1);

// car: identity frame (the DDD frame matrix is overridden by the EXE), body colour from CouleurVoiture
const carMove = new THREE.Group();
world.add(carMove);
const effects = new THREE.Group(); // Ghost and sparkles share the same world coordinates in both modes.
world.add(effects);
const headlights = new THREE.PointLight(0xffffff, 1, 25, 0.9);
headlights.name = "ThePhares";
headlights.position.set(0, 2, 0.5);
carMove.add(headlights);
for (const c of car.group.children) {
  c.matrix.identity();
  c.matrix.decompose(c.position, c.quaternion, c.scale);
}
carMove.add(car.group);
renderer.compile(bolt, camera, scene);
const bodyRgb = { 1: [0xef, 0x9b, 0], 2: [0xff, 0x1e, 0], 3: [0x28, 0xff, 0x40], 4: [0, 0xa0, 0xff] }[dev.couleur]!;
for (const m of car.allMaterials.get("x3ds_mat_bcarros") ?? []) (m as THREE.MeshLambertMaterial).color.setRGB(bodyRgb[0] / 255, bodyRgb[1] / 255, bodyRgb[2] / 255, THREE.SRGBColorSpace);
const mode = document.querySelector<HTMLButtonElement>("#remaster")!;
let enhanced: Awaited<ReturnType<typeof makeRemaster>> | undefined;
let remaster = false;
async function setRemaster(on: boolean) {
  mode.disabled = true;
  try {
    if (on && !enhanced) {
      [enhanced] = await Promise.all([
        makeRemaster(renderer, data, detail, models, car, carMove, sun, headlights, storm, bolt, bolts, opponentCars, effects),
        cockpit.loadRemaster(),
      ]);
    }
    remaster = on;
    if (!on) world.add(effects);
    hd.hidden = on;
    renderer.domElement.style.imageRendering = on ? "auto" : "";
    if (!on) renderer.domElement.classList.remove("windshield");
    mode.setAttribute("aria-pressed", String(on));
  } catch (error) {
    console.error(error);
    mode.textContent = "Remaster indisponible";
  } finally {
    mode.disabled = false;
  }
}
mode.onkeydown = hd.onkeydown = event => {
  if (event.key === " " || event.key === "Enter") event.stopPropagation();
};
const loadMs = performance.now() - t0;

// ---------- the map (map.ts) and the help mode (Cockpit_Aide_ON) ----------
const mapScreen = new MapScreen(data, {
  voice: (code) => audio.voice(code, true).catch(() => {}),
  car: () => car3,
  racing: () => race.active,
  closed: () => (state.frozen = false), // back to driving
  log: (m) => log(m),
}, dev.couleur);
await mapScreen.init();
stage.append(mapScreen.canvas);
let helpMode = false;
function setHelp(on: boolean) {
  helpMode = on;
  state.frozen = on; // assumption: the game waits while Adibou explains
  phys.speed = 0;
  for (const id in pads) pads[id] = false;
  log(`help ${on ? "on" : "off"}`);
  if (on) void audio.voice("KADAI01", true);
}

// ---------- maps: PLANVIEW (visibility zones), PLANINTER (event zones) ----------
const planview = decodeBmp(await data.buffer("MAP/PLANVIEW.BMP"));
const planinter = decodeBmp(await data.buffer("MAP/PLANINTER.BMP"));
const pixel = (img: typeof planview, x: number, z: number) => {
  const scale = img.width * 0.0023496239446103573; // DAT_00475cc0, used by both world maps before __ftol.
  const px = img.width / 2 + Math.trunc(x * scale), py = img.height / 2 - Math.trunc(z * scale);
  return px < 0 || py < 0 || px >= img.width || py >= img.height ? 0 : img.indices![py * img.width + px];
};
const viewZones = await ini(`DATA/VIEWZON${detail.toUpperCase()}.INI`);
// The loader flattens transforms; VIEWZON hides the whole named hierarchy, including its sprites.
const visibility = models.flatMap(({ddd, group}) => {
  const parentByName = new Map<string, string>();
  for (const {parent, children} of ddd.hierarchies) for (const {type, index} of children) {
    const child = (type === 1 ? ddd.frames : ddd.sprites)[index];
    parentByName.set(child.name, ddd.frames[parent].name.toLowerCase());
  }
  return group.children.filter(object => object !== bolt).map(object => ({
    object, name: object.name.toLowerCase(), parent: parentByName.get(object.name) ?? "",
  }));
});
let shownZone = -1;
function applyViewZone(zone: number) {
  // Zero has no hide list. A retained list from another spawn can hide the road beneath the car.
  if (zone === shownZone || q.has("noviewzones")) return;
  shownZone = zone;
  const hide = new Set((viewZones[`Zone${String(zone).padStart(3, "0")}`]?.Hide ?? "").toLowerCase().split(",").filter(Boolean));
  for (const {object, name, parent} of visibility) object.visible = !hide.has(name) && !hide.has(parent);
}

// ---------- road, ground, physics ----------
const corridor = new QuadCorridor(await data.text("QUADS/ROUTE85.VRT"), await data.text("QUADS/RCARBOU.QAD"));
// FUN_00434440 uses mesh-local vertices and the stored face normals, without the DDD frame.
const { positions, indices, faceNormals } = route.ddd.meshes[0];
const ground = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
ground.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
ground.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
const ray = new THREE.Raycaster(undefined, new THREE.Vector3(0, -1, 0), 0, 10);
const roadNormal = new THREE.Vector3(0, 1, 0);
function groundAt(x: number, z: number, y: number) {
  ray.ray.origin.set(x, y + 5, z);
  const hit = ray.intersectObject(ground)[0];
  if (!hit?.face || hit.faceIndex == null) return;
  const normal = new THREE.Vector3().fromArray(faceNormals, hit.faceIndex * 3).normalize();
  const a = new THREE.Vector3().fromArray(positions, hit.face.a * 3);
  return { normal, y: a.y + ((a.x - x) * normal.x + (a.z - z) * normal.z) / normal.y };
}
const phys = new AccelWheel(parseVoitureUtil(reglages.General.VoitureUtil));
const maxWheel = parseVoitureUtil(reglages.General.VoitureUtil).maxWheel;
const car3 = { x: 0, y: 0, z: 0, h: 0, px: 0, pz: 0, ph: 0 }; // current and previous tick (render interpolation)
function placeAtSlot(slot: number, turnBack = false) {
  const m = modules[SLOTS[slot].section];
  const [x, y, z] = m.InPosition.split(",").map(Number);
  car3.x = car3.px = x;
  car3.y = y;
  roadNormal.set(0, 1, 0);
  car3.z = car3.pz = z;
  // VxMoveable SetRotation turns +Z toward -X. Our heading is atan2(x, z).
  car3.h = car3.ph = (-parseFloat(m.InHeading) * Math.PI) / 180 + (turnBack ? Math.PI : 0);
  phys.speed = 0;
  phys.wheel = 0;
  corridor.reset(x, z);
}
placeAtSlot(dev.slot);

// ---------- game state ----------
let simulationMs = 0;
const state = {
  fuel: dev.essence,
  fuelWarned: false,
  tunnel: false, // +0xcc0
  viewZone: 0, // last nonzero PLANVIEW pixel (+0xd2c)
  punctureDistance: 1500 + Math.floor(Math.random() * 3500),
  radioStation: 0,
  savedStation: 1,
  consumptionOff: false,
  lastFuelMs: simulationMs,
  distance: 0,
  startMs: performance.now(),
  slot: dev.slot,
  quitteVolontaire: 0,
  inside: true,
  ask: null as null | { kind: "module" | "quit" | "race"; slot: number },
  frozen: false, // during a dialog or a scripted sequence
  exited: null as null | { conduite: ConduiteResult; pho: string },
  log: [] as string[],
  wallTicks: 0,
};
const log = (m: string) => {
  const t = ((performance.now() - state.startMs) / 1000).toFixed(1);
  state.log.push(`${t}s ${m}`);
  console.log(`[carbou] ${t}s ${m}`);
};

// traffic lights: SCRIPTS/FEUX.SMA drives materials x3ds_mat_feu* and actor flags read by the events
const allMats = new Map<string, THREE.Material[]>();
for (const m of models) for (const [k, v] of m.allMaterials) allMats.set(k, [...(allMats.get(k) ?? []), ...v]);
const lights = new ScriptRunner(await data.text("SCRIPTS/FEUX.SMA"), (name, rgba) => {
  for (const m of allMats.get(name.toLowerCase()) ?? []) (m as THREE.MeshBasicMaterial).color.setRGB(rgba[0] / 255, rgba[1] / 255, rgba[2] / 255, THREE.SRGBColorSpace);
});
lights.start(performance.now());

const voiceCodes: Record<number, string> = { 1: "OX01", 2: "VX01", 3: "GX01", 4: "EX01", 5: "LX01", 6: "CX01", 7: "MX01", 8: "NX01" };
const events = new ZoneEvents({
  speed: () => phys.speed,
  voice: (code) => void audio.voice("KOR" + code),
  speaking: () => audio.speaking !== null,
  light: (i, flag) => lights.flag(`Feu${String(i).padStart(2, "0")}`, flag),
  module: (slot) => {
    if (race.active) return; // the race (+0x24 = 4) drives through the circuit gate
    log(`module zone -> slot ${slot} (${SLOTS[slot].section})`);
    phys.speed = 0; // actor +0x70 = 0
    state.frozen = true;
    state.ask = { kind: "module", slot };
    void audio.voice("KOR" + voiceCodes[slot]);
  },
  toggleConsumption: () => {
    state.consumptionOff = !state.consumptionOff;
    state.lastFuelMs = simulationMs;
  },
  log,
});

// ---------- the circuit race (race.ts) ----------
const level = Math.min(Math.max(dev.niveau, 1), 3);
const lanes = new Map(await Promise.all([30, 50, 70].map(async (l) => [l, parsePth(await data.text(`PATHES/CIRCUIT${l}.PTH`))] as const)));
// ASeqRaceGround (carbou.c:12673-12686): during the race the car slides on the CIRCUIT90.DPH ribbon (+0xd0c), not
// on the road quads, which do not cover the oval. No ground mesh: the car keeps its start height (assumption).
const raceCorridor = new QuadCorridor(await data.text("PATHES/CIRCUIT90.DPH"), ribbonQad(158));
const opponentCars = await Promise.all(OPPONENT_MODELS.map(async (name) => {
  const model = await loader.load(`MODELS/${name}.DDD`);
  for (const material of model.materials.values()) material.onBeforeCompile = vxLighting;
  for (const c of model.group.children) {
    c.matrix.identity(); // like the player's car: the EXE overrides the DDD frame
    c.matrix.decompose(c.position, c.quaternion, c.scale);
  }
  const move = new THREE.Group();
  move.add(model.group);
  move.visible = false;
  world.add(move);
  return move;
}));
if (q.get("mode") === "remaster") await setRemaster(true);
mode.onclick = () => void setRemaster(!remaster);
let raceAnswer: ((yes: boolean) => void) | null = null;
// FUN_00410d60: [NivN] MinSpd/MaxSpd, defaults 300/400, 400/500, 500/600.
const raceSpeeds = { min: +(reglages[`Niv${level}`]?.MinSpd ?? 200 + 100 * level), max: +(reglages[`Niv${level}`]?.MaxSpd ?? 300 + 100 * level) };
const race = new Race(lanes, raceSpeeds, level, {
  voice: (code, adibou) => audio.voice(code, adibou).catch(() => {}),
  video: () => new Promise((done) => setTimeout(done, 800)), // no VMD player before 2b item 2: hold the frame
  place: (x, y, z, h) => {
    car3.x = car3.px = x;
    car3.y = y;
    car3.z = car3.pz = z;
    car3.h = car3.ph = h;
    roadNormal.set(0, 1, 0);
    phys.speed = phys.wheel = 0;
    raceCorridor.reset(x, z);
  },
  freeze: (on) => {
    state.frozen = on;
    if (on) phys.speed = 0;
  },
  ask: () => new Promise((resolve) => {
    state.ask = { kind: "race", slot: 8 };
    raceAnswer = resolve;
  }),
  back: () => placeAtSlot(8, true), // carbou.c:18800-18812: saved start, heading + pi
  log,
});
function drawOpponents() {
  opponentCars.forEach((move, i) => {
    const o = race.opponents[i];
    move.visible = !!o;
    if (!o) return;
    move.position.set(o.x, -3.4, o.z); // FUN_00425270 case 0: the opponents' grid at y = -3.4
    move.rotation.set(0, o.h, 0);
  });
}

// ---------- sounds ----------
const vol = (k: string) => audio.volumes[k] ?? 1;
let engine: Playing | null = null;
let radio: Playing | null = null;
let radioRequest = 0;
async function startEngine() {
  if (!engine) engine = await audio.play("SOUNDS/MOTEUR.S8B", { loop: true, volume: vol("moteur") * 0.6 });
}
function honk() {
  void audio.play(`SOUNDS/KLAXON${String(dev.klaxon).padStart(2, "0")}.S8B`, { volume: vol("klaxon") });
}
async function setRadio(station: number) {
  const request = ++radioRequest;
  radio?.stop();
  radio = null;
  state.radioStation = station;
  if (!station) return;
  const path = `SOUNDS/RADIO${station}.S8B`;
  try {
    await audio.buffer(path);
    if (request !== radioRequest) return;
    const loop = await audio.play(path, { loop: true, volume: vol("radio") * 0.7 });
    if (request === radioRequest) radio = loop;
    else loop.stop();
  } catch (error) {
    if (request === radioRequest) state.radioStation = 0;
    log(`radio ${station}: ${error}`);
  }
}
function toggleRadio() {
  if (state.exited) return;
  if (state.radioStation) return void setRadio(0);
  if (!state.tunnel) state.savedStation = 1 + Math.floor(Math.random() * 6);
  void setRadio(state.tunnel ? 7 : state.savedStation);
}
let lightRamp = 0;
let skyFrame = 0, changingSky = false;
let nextStorm = 0, stormEnd = 0, nextFlash = 0;
let thunder: Playing | undefined;
function updateStorm() {
  const random = (n: number) => Math.floor(Math.random() * n);
  if (!state.tunnel || (stormEnd !== 0 && simulationMs >= stormEnd)) {
    if (!state.tunnel && stormEnd) {
      thunder?.stop();
      thunder = undefined;
    }
    storm.color.setHex(0x000000);
    bolt.visible = false;
    nextStorm = stormEnd = 0;
  }
  if (!state.tunnel) return;
  if (!nextStorm) nextStorm = simulationMs + 1000 + random(2000);
  if (simulationMs < nextStorm) return;
  if (!stormEnd) {
    nextFlash = simulationMs + random(200);
    const length = 500 + random(2350);
    stormEnd = simulationMs + length;
    const dx = random(60) - 30, dz = random(60) - 30;
    storm.position.set(car3.x + dx, 10, car3.z + dz);
    bolt.position.copy(storm.position);
    // FUN_00417e30 sends volume and pitch to the DirectSound setters.
    const distance = Math.hypot(dx, dz);
    const volume = distance < 18 ? 1 :
      Math.fround((25 - Math.min(distance - 18, 25)) * Math.fround(0.04) * Math.fround(0.2) + Math.fround(0.8));
    const centibels = Math.trunc(volume * 10000) - 10000;
    const pitch = Math.fround(Math.fround(1.3) - 3350 / length * Math.fround(0.3));
    const sampleRate = thunderBuffer.sampleRate;
    const frequency = Math.trunc(THREE.MathUtils.clamp(pitch * sampleRate, 100, 100000));
    thunder?.stop();
    thunder = audio.playBuffer(thunderBuffer, { volume: 10 ** (centibels / 2000), rate: frequency / sampleRate });
    return;
  }
  bolt.visible = simulationMs >= nextFlash;
  storm.color.setHex(bolt.visible ? 0xffffff : 0x000000);
  if (bolt.visible) {
    nextFlash = simulationMs + random(200);
    bolt.material.map = bolts[random(5)] ?? bolt.material.map;
  }
}
function updateTunnel(zone: number) {
  const prev = state.viewZone;
  if (!zone || zone === prev) return;
  state.viewZone = zone;
  const enter = (prev === 41 && zone === 42) || (prev === 36 && zone === 47);
  const leave = (prev === 42 && zone === 41) || (prev === 47 && zone === 36);
  if (!enter && !leave) return;
  state.tunnel = enter;
  changingSky = skyTextures.length > 0;
  lightRamp = enter ? -1 : 1;
  if (state.radioStation) void setRadio(enter ? 7 : state.savedStation);
}
function updateTunnelLights() {
  // Position uses the previous range. FUN_00417a30 stops at step 20 without applying it.
  headlights.position.z = state.tunnel ? headlights.distance + 0.5 : 0.5;
  if (!lightRamp) return;
  if (Math.abs(lightRamp) === 20) {
    lightRamp = 0;
    return;
  }
  const daylight = lightRamp < 0 ? (20 + lightRamp) / 20 : lightRamp / 20;
  lightRamp += Math.sign(lightRamp);
  sun.color.setRGB(daylight, daylight, 0.3 + 0.7 * daylight);
  headlights.color.setRGB(1, 1, daylight);
  headlights.distance = 10 + 15 * daylight;
  headlights.decay = 9.9 - 9 * daylight;
  if (detail === "s") sky.setRGB((192 - 37 * daylight) / 255, (64 + 109 * daylight) / 255,
    (47 + 208 * daylight) / 255, THREE.SRGBColorSpace);
  updateStorm();
}

// ---------- exit: [Conduite] exactly as FUN_0040f960 ----------
function exit() {
  if (state.exited) return;
  const conduite = conduiteValues({
    tempsMs: performance.now() - state.startMs,
    etatVoiture: dev.etatVoiture,
    slot: state.slot,
    essence: state.fuel,
    quitteVolontaire: state.quitteVolontaire,
    niveau: dev.niveau,
    distance: state.distance,
  });
  pho = writeConduite(pho, conduite);
  state.exited = { conduite, pho };
  log(`exit [Conduite] ${JSON.stringify(conduite)}`);
  engine?.stop();
  thunder?.stop();
  void setRadio(0);
  const detail = { conduite, pho };
  window.dispatchEvent(new CustomEvent("carbou-exit", { detail }));
  if (window.parent !== window) window.parent.postMessage({ type: "carbou-exit", ...detail }, location.origin);
  document.getElementById("exit")!.textContent = `Lieu=${conduite.Lieu}  QuitteVolontaire=${conduite.QuitteVolontaire}`;
  document.getElementById("exit")!.style.display = "block";
  if (standalone) arrive(conduite);
}

// Standalone (no host: no ?pho, no window.carbouPho, not in a frame), or ?loop=1: drive on from the place reached.
// The host mode above is unchanged: same [Conduite], same event and message.
const standalone = q.get("loop") === "1" || (q.get("loop") !== "0" && !q.has("pho") &&
  !(window as unknown as { carbouPho?: string }).carbouPho && window.parent === window);
function arrive(conduite: ConduiteResult) {
  document.getElementById("exit")!.style.display = "none";
  const next = nextPho(conduite, dev);
  const slot = SLOTS.find((s) => next.includes(`Lieu=${s.lieu}\r`))?.slot ?? 1;
  log(`standalone: next drive from slot ${slot}`);
  showArrival(stage, mapScreen.placeImage(slot), () => audio.voice(SLOT_LINES[slot], true), () =>
    location.replace(`${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(q), loop: "1", pho: next })}`));
}

function answer(yes: boolean) {
  const a = state.ask;
  if (!a) return;
  state.ask = null;
  log(`answer ${yes ? "oui" : "non"} (${a.kind})`);
  if (a.kind === "quit") {
    state.frozen = false;
    if (yes) {
      state.quitteVolontaire = 1; // this+0xbc = 1 (carbou.c:14854)
      exit();
    }
    return;
  }
  if (a.kind === "race") {
    const resolve = raceAnswer;
    raceAnswer = null;
    resolve?.(yes); // race.ts: Oui restarts, Non returns to driving
    return;
  }
  if (yes && a.slot !== 8) {
    state.slot = a.slot; // this+0x88 = slot: the place reached
    exit();
    return;
  }
  if (yes) return void race.start(); // FUN_00402a30: "Oui" at the circuit starts the race
  // "non": back to the place's start,
  // turned round for the circuit only (FUN_00402a30 adds pi to the heading for slot 8), KORXX01
  placeAtSlot(a.slot, a.slot === 8);
  state.frozen = false;
  void audio.voice("KORXX01");
}

// ---------- input: keyboard (arrows, space), cockpit clicks, touch pads ----------
const keys = new Set<string>();
addEventListener("keydown", (e) => {
  keys.add(e.code);
  audio.unlock();
  void startEngine();
  if (e.code === "Space" && !e.repeat) honk();
});
addEventListener("keyup", (e) => keys.delete(e.code));
const pads: Record<string, boolean> = {};
for (const el of document.querySelectorAll<HTMLElement>(".pad")) {
  const on = (v: boolean) => (e: Event) => {
    e.preventDefault();
    if (helpMode) {
      if (v) void audio.voice(HELP_LINES[el.id as "pGas"] ?? "KADAI02", true);
      return;
    }
    pads[el.id] = v;
    el.classList.toggle("down", v);
    if (v) {
      audio.unlock();
      void startEngine();
    }
  };
  el.addEventListener("pointerdown", on(true));
  el.addEventListener("pointerup", on(false));
  el.addEventListener("pointercancel", on(false));
  el.addEventListener("pointerleave", on(false));
}
overlay.addEventListener("pointerdown", (e) => {
  audio.unlock();
  void startEngine();
  const r = overlay.getBoundingClientRect();
  const x = ((e.clientX - r.left) * 640) / r.width, y = ((e.clientY - r.top) * 480) / r.height;
  const hit: Hotspot | null = cockpit.hit(x, y, !!state.ask, state.inside);
  if (hit) log(`click ${hit}`);
  if (state.ask) {
    if (hit === "oui" || hit === "non") answer(hit === "oui");
    return;
  }
  const busy = race.active && state.frozen; // a race sequence is playing
  if (helpMode) {
    // the door leaves help mode (KADIC02); any other element says what it is; elsewhere, the door reminder KADAI02
    if (hit === "quitter") setHelp(false);
    else void audio.voice((hit && HELP_LINES[hit]) || "KADAI02", true);
    return;
  }
  if (hit === "aide" && !busy) setHelp(true);
  else if (hit === "carte" && !busy) {
    phys.speed = 0;
    state.frozen = true;
    mapScreen.show();
  }
  else if (hit === "klaxon") honk();
  else if (hit === "radio") toggleRadio();
  else if (hit === "camera") state.inside = !state.inside;
  else if (hit === "quitter" && !(race.active && state.frozen)) {
    phys.speed = 0;
    state.frozen = true;
    state.ask = { kind: "quit", slot: state.slot };
    void audio.voice("KADQU01", true); // "Es-tu certain de vouloir sortir de la voiture ?"
  }
});

// ---------- the tick (66 ms) ----------
function tick() {
  lights.update(performance.now());
  if (state.exited) return;
  simulationMs += TICK_MS;
  car3.px = car3.x;
  car3.pz = car3.z;
  car3.ph = car3.h;
  let dist = 0;
  if (!state.frozen) {
    const pedal: Pedal = keys.has("ArrowUp") || pads.pGas ? 1 : keys.has("ArrowDown") || pads.pBrake ? 2 : 0;
    const left = keys.has("ArrowLeft") || pads.pLeft, right = keys.has("ArrowRight") || pads.pRight;
    const steer: Steer = left && !right ? 1 : right && !left ? 2 : 0;
    const [d, dyaw] = phys.step(1, pedal, steer);
    // AccelWheel translates along the old heading before it rotates.
    const sin = Math.sin(car3.h), cos = Math.cos(car3.h);
    const forward = new THREE.Vector3(sin, 0, cos);
    forward.y = -forward.dot(roadNormal) / roadNormal.y;
    forward.normalize();
    const nx = car3.x + forward.x * d, nz = car3.z + forward.z * d;
    forward.applyAxisAngle(roadNormal, -dyaw);
    let surface: ReturnType<typeof groundAt>;
    const r = (race.active ? raceCorridor : corridor).step(car3.x, car3.z, nx, nz, 1, (x, z) => {
      // A point the road accepts but no ground triangle covers (a crack near the Envi start, about -75.9, 149.8)
      // keeps the current height instead of pinning the car. Kid safety, not from the EXE.
      surface = race.active ? { normal: roadNormal.clone(), y: car3.y } : groundAt(x, z, car3.y) ?? { normal: roadNormal.clone(), y: car3.y };
      return !!surface;
    });
    if (r.wall) state.wallTicks++;
    if (r.stop) phys.speed = 0;
    const y = !r.blocked && surface ? Math.max(surface.y, car3.y - 0.6) : car3.y; // DAT_00476390
    if (!r.blocked && surface && Math.abs(roadNormal.y - surface.normal.y) > 0.00002) {
      const tilt = new THREE.Quaternion().rotateTowards(new THREE.Quaternion().setFromUnitVectors(roadNormal, surface.normal), 0.01);
      forward.applyQuaternion(tilt);
      roadNormal.applyQuaternion(tilt);
    }
    car3.h += Math.atan2(forward.x * cos - forward.z * sin, forward.z * cos + forward.x * sin) + r.yaw;
    dist = Math.hypot(r.x - car3.x, y - car3.y, r.z - car3.z);
    car3.x = r.x;
    car3.z = r.z;
    car3.y = y;
  }
  state.distance += dist;
  // fuel (FUN_004103e0): -4 * distance per call while moving (truncated), -1 every > 89 ms when stopped
  const now = simulationMs;
  if (!state.tunnel && !state.consumptionOff && !state.frozen) {
    state.punctureDistance -= dist;
    if (dist === 0) {
      if (now - state.lastFuelMs > 0x59) {
        state.fuel -= 1;
        state.lastFuelMs = now;
      }
    } else {
      state.fuel += Math.trunc(-4 * dist);
      state.lastFuelMs = now;
    }
    if (state.fuel < 1) {
      // KORET02..05 with the pump truck (VMD CX-POM*) in the original; here the voice lines only, then a full tank
      state.fuel = 10000;
      state.frozen = true;
      phys.speed = 0;
      log("out of fuel");
      void (async () => {
        // Kid safety: a line that fails or never ends (suspended audio) must not keep the car frozen.
        const line = (c: string) => Promise.race([audio.voice(c).catch(() => {}), new Promise((done) => setTimeout(done, 8000))]);
        try {
          for (const c of ["KORET02", "KORET03", "KORET04", "KORET05"]) await line(c);
        } finally {
          state.frozen = false;
        }
      })();
    } else if (!state.fuelWarned && state.fuel < 0x4e2) {
      state.fuelWarned = true;
      void audio.voice("KORET01");
    }
  } else state.lastFuelMs = now;
  race.tick(car3.x, car3.z, phys.speed !== 0);
  const view = race.active ? 0x3c : pixel(planview, car3.x, car3.z); // FUN_00402a30: +0xd2d = 0x3c during the race
  updateTunnel(view);
  updateTunnelLights();
  applyViewZone(view);
  updateStorm();
  if (changingSky) {
    skyFrame = (skyFrame + 1) % 24;
    for (const paint of skyTextures) paint(skyFrame);
    changingSky = skyFrame !== 0 && skyFrame !== 12;
  }
  if (!state.frozen) events.tick(pixel(planinter, car3.x, car3.z));
  if (engine) engine.source.playbackRate.value = 0.8 + Math.abs(phys.speed) / 0.6; // pitch with speed (approximation)
}

// ---------- render loop ----------
let acc = 0, last = performance.now(), frames = 0, fpsT = last, fps = 0;
const hud = document.getElementById("hud")!;
const tmp = new THREE.Vector3();
renderer.setAnimationLoop((now) => {
  acc += Math.min(now - last, 250);
  last = now;
  while (acc >= TICK_MS) {
    tick();
    acc -= TICK_MS;
  }
  const a = acc / TICK_MS; // interpolate between ticks
  const x = car3.px + (car3.x - car3.px) * a, z = car3.pz + (car3.z - car3.pz) * a, h = car3.ph + (car3.h - car3.ph) * a;
  carMove.position.set(x, car3.y, z);
  carMove.rotation.set(0, h, 0);
  if (state.inside) {
    car.group.visible = false;
    const eyeY = car3.y + 0.7; // FUN_004261f0, camera 0.
    const grade = -(Math.sin(h) * roadNormal.x + Math.cos(h) * roadNormal.z) / roadNormal.y;
    const eye = world.localToWorld(tmp.set(x, eyeY, z));
    camera.position.copy(eye);
    camera.lookAt(world.localToWorld(tmp.set(x + Math.sin(h), eyeY + grade, z + Math.cos(h))));
  } else {
    car.group.visible = true;
    camera.position.lerp(world.localToWorld(tmp.set(x - Math.sin(h) * 7, car3.y + 3, z - Math.cos(h) * 7)), 0.2);
    camera.lookAt(world.localToWorld(new THREE.Vector3(x, car3.y + 1, z)));
  }
  const camLocal = world.worldToLocal(camera.position.clone());
  for (const b of billboards) b.rotation.y = Math.atan2(camLocal.x - b.position.x, camLocal.z - b.position.z);
  drawOpponents();
  const dash = { inside: state.inside, wheel: Math.max(-1, Math.min(1, -phys.wheel / maxWheel)), fuel: state.fuel, mouth: audio.mouth(), askYesNo: !!state.ask };
  if (remaster && enhanced) {
    cockpit.draw(dash, enhanced(camera, skyFrame, now, stageWidth));
  } else {
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.NoToneMapping;
    const width = 640 * desiredScale;
    if (renderer.domElement.width !== width || renderer.domElement.height !== 480 * desiredScale)
      renderer.setSize(width, 480 * desiredScale, false);
    renderer.render(scene, camera);
    cockpit.draw(dash);
  }
  mapScreen.draw(now);
  frames++;
  if (now - fpsT > 500) {
    fps = (frames * 1000) / (now - fpsT);
    frames = 0;
    fpsT = now;
  }
  if (q.has("debug")) {
    const info = renderer.info;
    hud.textContent =
      `${fps.toFixed(0)} fps  calls ${info.render.calls}  tris ${info.render.triangles}  tex ${info.memory.textures}  load ${loadMs.toFixed(0)} ms\n` +
      `car ${car3.x.toFixed(1)},${car3.z.toFixed(1)} h ${((car3.h * 180) / Math.PI).toFixed(0)}  v ${(phys.speed / 0.066).toFixed(1)} u/s  quad ${corridor.cur}  zone ${events.current}  fuel ${state.fuel}\n` +
      state.log.slice(-4).join("\n");
  }
});

// start: Adibou's line (FUN_0041d880): FirstTime -> KADIT01, else a random KADIT02..09
void audio.voice(dev.firstTime ? "KADIT01" : `KADIT${String((Math.floor(Math.random() * 8) + 2)).padStart(2, "0")}`, true).catch(() => {});
log(`start slot ${dev.slot} (${SLOTS[dev.slot].section}) fuel ${dev.essence} colour ${dev.couleur} horn ${dev.klaxon} level ${dev.niveau}`);

// test hooks
Object.assign(window as unknown as Record<string, unknown>, {
  carbou: {
    state, car3, phys, corridor, events, lights, audio, renderer, scene, camera, dev,
    keys, pads, answer, exit, placeAtSlot, race, mapScreen, get helpMode() { return helpMode; }, get ticks() { return simulationMs / TICK_MS; },
    get fps() { return fps; },
    teleport(x: number, z: number, headingDeg: number) {
      car3.x = car3.px = x;
      car3.z = car3.pz = z;
      car3.h = car3.ph = (headingDeg * Math.PI) / 180;
      car3.y = groundAt(x, z, 2)?.y ?? 2;
      roadNormal.set(0, 1, 0);
      corridor.reset(x, z);
    },
  },
});
