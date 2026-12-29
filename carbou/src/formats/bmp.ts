// Windows BMP decoder (1/4/8 bit palettized incl. RLE8, 24 bit). Output RGBA, top-down.
// CarBou textures are 8-bit, palette index 0 = black is the transparent color key of "tr-" materials.

export interface Rgba {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  indices?: Uint8Array; // palette indices, top-down (palettized BMPs only)
}

export function decodeBmp(buf: ArrayBuffer, colorKeyIndex0 = false): Rgba {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  if (u8[0] !== 0x42 || u8[1] !== 0x4d) throw new Error("not a BMP");
  const off = dv.getUint32(10, true);
  const hdr = dv.getUint32(14, true);
  const w = dv.getInt32(18, true);
  let h = dv.getInt32(22, true);
  const bpp = dv.getUint16(28, true);
  const comp = dv.getUint32(30, true);
  let ncol = dv.getUint32(46, true);
  const topDown = h < 0;
  h = Math.abs(h);
  if (bpp <= 8 && ncol === 0) ncol = 1 << bpp;
  const pal = new Uint8Array(256 * 3);
  for (let i = 0; i < ncol; i++) {
    const p = 14 + hdr + 4 * i;
    pal[i * 3] = u8[p + 2];
    pal[i * 3 + 1] = u8[p + 1];
    pal[i * 3 + 2] = u8[p];
  }
  const out = new Uint8ClampedArray(w * h * 4);
  const indices = bpp <= 8 ? new Uint8Array(w * h) : undefined;
  const put = (x: number, yFile: number, idx: number) => {
    const y = topDown ? yFile : h - 1 - yFile;
    indices![y * w + x] = idx;
    const d = (y * w + x) * 4;
    out[d] = pal[idx * 3];
    out[d + 1] = pal[idx * 3 + 1];
    out[d + 2] = pal[idx * 3 + 2];
    out[d + 3] = colorKeyIndex0 && idx === 0 ? 0 : 255;
  };
  if (bpp === 8 && comp === 1) {
    // RLE8
    let p = off;
    let x = 0;
    let y = 0;
    while (p < u8.length && y < h) {
      const n = u8[p++];
      const c = u8[p++];
      if (n > 0) {
        for (let i = 0; i < n; i++) if (x < w) put(x++, y, c);
      } else if (c === 0) {
        x = 0;
        y++;
      } else if (c === 1) break;
      else if (c === 2) {
        x += u8[p++];
        y += u8[p++];
      } else {
        for (let i = 0; i < c; i++) if (x < w) put(x++, y, u8[p + i]);
        p += c + (c & 1);
      }
    }
  } else if (bpp <= 8) {
    const stride = (((w * bpp + 31) >> 5) << 2);
    for (let y = 0; y < h; y++) {
      const row = off + y * stride;
      for (let x = 0; x < w; x++) {
        let idx: number;
        if (bpp === 8) idx = u8[row + x];
        else if (bpp === 4) idx = (u8[row + (x >> 1)] >> (x & 1 ? 0 : 4)) & 15;
        else idx = (u8[row + (x >> 3)] >> (7 - (x & 7))) & 1;
        put(x, y, idx);
      }
    }
  } else if (bpp === 24 || bpp === 32) {
    const bytes = bpp / 8;
    const stride = ((w * bytes + 3) >> 2) << 2;
    for (let yf = 0; yf < h; yf++) {
      const y = topDown ? yf : h - 1 - yf;
      for (let x = 0; x < w; x++) {
        const s = off + yf * stride + x * bytes;
        const d = (y * w + x) * 4;
        out[d] = u8[s + 2];
        out[d + 1] = u8[s + 1];
        out[d + 2] = u8[s];
        out[d + 3] = 255;
      }
    }
  } else throw new Error(`BMP: unsupported ${bpp} bpp / compression ${comp}`);
  return { width: w, height: h, data: out, indices };
}
