// Compare two PNGs, or a side-by-side PNG with the guest on the left:
// node tools/windshield.mjs guest.png native.png [--dialog]
// node tools/windshield.mjs --pair combined.png [--dialog]
import { readFileSync, realpathSync } from "node:fs";
import { extname, isAbsolute, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PNG } from "playwright-core/lib/utilsBundle";

export const windshieldLimits = Object.freeze({ luma: 12, rgb: 18, histogram: 0.20 });
const workspace = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const width = 1024, height = 768;
const columns = [135, 375, 649, 889], rows = [110, 220, 335, 450];
const regions = rows.slice(0, -1).flatMap((top, y) => columns.slice(0, -1).map((left, x) => ({
  label: `${["upper", "middle", "lower"][y]}-${["left", "center", "right"][x]}`,
  left, top, right: columns[x + 1], bottom: rows[y + 1],
})));

function visible(x, y, dialog) {
  // Common glass area, inset from the curved roof, side pillars and dash.
  if (y < 155 && (x < 260 || x >= 764)) return false;
  // Only the guest button edges and native inner pads intersect these regions.
  if (y >= 290 && y < 350 && (x < 146 || x >= 880)) return false;
  if ((x - 201) ** 2 + (y - 404) ** 2 <= 61 ** 2 || (x - 822) ** 2 + (y - 404) ** 2 <= 61 ** 2) return false;
  // Mask the dialog in both images even when only one shows it.
  return !dialog || y < 137 || x < 224 || x >= 800;
}

const offsetAt = (image, x, y) => (Math.floor(y * image.height / height) * image.width + Math.floor(x * image.width / width)) * 4;

function pixels(image, region, dialog, maskedByActor) {
  const { left, top, right, bottom } = region;
  const histogram = Array(64).fill(0), rgb = [0, 0, 0];
  let samples = 0, maskedSamples = 0;
  for (let y = top + 1; y < bottom; y += 2) {
    for (let x = left + 1; x < right; x += 2) {
      if (!visible(x, y, dialog)) continue;
      if (maskedByActor(x, y)) {
        maskedSamples++;
        continue;
      }
      const offset = offsetAt(image, x, y);
      const color = image.data.subarray(offset, offset + 3);
      samples++;
      for (let c = 0; c < 3; c++) rgb[c] += color[c];
      // Share a pixel among neighbouring RGB bins so small shifts across a bin edge cost little.
      const bins = Array.from(color, channel => channel * 3 / 255);
      const [r, g, b] = bins.map(Math.floor);
      const [dr, dg, db] = [bins[0] - r, bins[1] - g, bins[2] - b];
      for (let corner = 0; corner < 8; corner++) {
        const red = corner >> 2, green = (corner >> 1) & 1, blue = corner & 1;
        const weight = (red ? dr : 1 - dr) * (green ? dg : 1 - dg) * (blue ? db : 1 - db);
        if (weight) histogram[(r + red) * 16 + (g + green) * 4 + b + blue] += weight;
      }
    }
  }
  if (samples < 128) return null;
  const mean = rgb.map(sum => sum / samples);
  return {
    samples, maskedSamples, rgb: mean, luma: mean[0] * 0.2126 + mean[1] * 0.7152 + mean[2] * 0.0722,
    histogram: histogram.map(weight => weight / samples),
  };
}

export function compareWindshields(expected, actual, { dialog = false, actor } = {}) {
  for (const image of [expected, actual]) {
    if (Math.abs(image.width / image.height - width / height) > 0.02) throw Error("Expected a 4:3 gameplay PNG");
  }
  const round = (value, places = 3) => Number(value.toFixed(places));
  const display = values => ({ rgb: values.rgb.map(value => round(value)), luma: round(values.luma),
    histogram: values.histogram.map(value => round(value, 5)) });
  const results = [];
  const rectangles = actor?.rectangles ?? [];
  const maskedByActor = (x, y) => {
    if (!rectangles.some(([left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom)) return false;
    if (!actor.rgbColors) return true;
    // The guest sprite is dithered. Its transparent pixels still show the world and must remain scored.
    const offset = offsetAt(expected, x, y);
    return actor.rgbColors.some(([r, g, b]) =>
      expected.data[offset] === r && expected.data[offset + 1] === g && expected.data[offset + 2] === b);
  };
  for (const region of [{ label: "whole", left: 135, top: 110, right: 889, bottom: 450 }, ...regions]) {
    const guest = pixels(expected, region, dialog, maskedByActor);
    if (!guest) continue;
    if (region.label === "whole" && guest.maskedSamples > (guest.samples + guest.maskedSamples) / 5) {
      throw Error("Actor masks cover more than 20% of the visible windshield");
    }
    const native = pixels(actual, region, dialog, maskedByActor);
    const delta = {
      luma: Math.abs(native.luma - guest.luma),
      rgb: Math.max(...native.rgb.map((value, index) => Math.abs(value - guest.rgb[index]))),
      histogram: native.histogram.reduce((sum, weight, index) => sum + Math.abs(weight - guest.histogram[index]), 0) / 2,
    };
    const failed = Object.keys(delta).filter(key => delta[key] > windshieldLimits[key]);
    results.push({ region: region.label, samples: guest.samples, maskedSamples: guest.maskedSamples,
      expected: display(guest), actual: display(native),
      delta: Object.fromEntries(Object.entries(delta).map(([key, value]) => [key, round(value)])), failed });
  }
  if (!results.some(result => result.region === "whole")) throw Error("No usable windshield area");
  return { pass: results.every(region => !region.failed.length), limits: windshieldLimits, dialog, actor, regions: results };
}

export function compareWindshieldFiles(expectedPath, actualPath, options) {
  return compareWindshields(readPng(expectedPath), readPng(actualPath), options);
}

function readPng(path) {
  const file = realpathSync(path);
  const location = relative(workspace, file);
  if (location === ".." || location.startsWith(`..${sep}`) || isAbsolute(location) || extname(file).toLowerCase() !== ".png") {
    throw Error("Expected a PNG file inside the replay workspace");
  }
  return PNG.sync.read(readFileSync(file));
}

export function compareWindshieldPair(path, options) {
  const pair = readPng(path);
  if (pair.width % 2) throw Error("Expected two equal panels");
  const panels = [0, pair.width / 2].map(x => {
    const panel = new PNG({ width: pair.width / 2, height: pair.height });
    PNG.bitblt(pair, panel, x, 0, panel.width, panel.height, 0, 0);
    return panel;
  });
  return compareWindshields(...panels, options);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).filter(arg => arg !== "--dialog");
  const options = { dialog: process.argv.includes("--dialog") };
  if (args.length !== 2) throw Error("Use guest.png native.png or --pair combined.png");
  const result = args[0] === "--pair" ? compareWindshieldPair(args[1], options) : compareWindshieldFiles(...args, options);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = Number(!result.pass);
}
