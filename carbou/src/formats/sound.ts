// S8B sounds and TAC lip-sync tracks.
//
// S8B header (60 bytes, little endian):
//  0 "S8B\0" | 4 u32 0x00010000 | 8 u32 60 (header size) | 0x14 u32 rate (22050) | 0x18 u32 bits (16)
//  0x1c u32 channels (1) | 0x20 u32 2 | 0x24 u32 1 | 0x28 u32 decoded size in bytes | 0x2c u32 compression
//  0x30 u32 0x10000 | 0x34 u32 table selector | 0x38 u32 payload size | 0x3c payload
// Compression 2 ("MC", the only one used): one byte per sample, mapped to int16 through a 256-entry
// table stored in CARBOU.EXE (selector 2 -> VA 0x48b918, selector 1 -> VA 0x48bb18; file offset = VA - 0x401600).

export const MC_TABLE_FILE_OFFSET = { 1: 0x48bb18 - 0x401600, 2: 0x48b918 - 0x401600 } as const;

export function readMcTables(exe: ArrayBuffer): Record<1 | 2, Int16Array> {
  const t = (off: number) => new Int16Array(exe.slice(off, off + 512));
  return { 1: t(MC_TABLE_FILE_OFFSET[1]), 2: t(MC_TABLE_FILE_OFFSET[2]) };
}

export interface Pcm {
  rate: number;
  samples: Float32Array; // mono, -1..1
}

export function decodeS8b(buf: ArrayBuffer, tables: Record<1 | 2, Int16Array>): Pcm {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x00423853) throw new Error("not S8B");
  const rate = dv.getUint32(0x14, true);
  const comp = dv.getUint32(0x2c, true);
  const sel = dv.getUint32(0x34, true) as 1 | 2;
  const size = dv.getUint32(0x38, true);
  const src = new Uint8Array(buf, 0x3c, size);
  const out = new Float32Array(size);
  if (comp === 2) {
    const tab = tables[sel];
    for (let i = 0; i < size; i++) out[i] = tab[src[i]] / 32768;
  } else if (comp === 0) {
    const pcm = new Int16Array(buf.slice(0x3c, 0x3c + (size & ~1)));
    return { rate, samples: Float32Array.from(pcm, (s) => s / 32768) };
  } else throw new Error("S8B compression " + comp + " not implemented");
  return { rate, samples: out };
}

/** TAC: u16 1, u16 rate, u16 samplesPerStep (0x620 = 1568, ~14 steps/s), u16 0x8047 (?), u32 n, n x u16 mouth shape 0..5. */
export interface Tac {
  rate: number;
  samplesPerStep: number;
  shapes: Uint16Array; // 0 = closed (OrdiRien), 1..5 = OrdiA, OrdiE, OrdiI, OrdiO, OrdiU (guess on the order)
}

export function parseTac(buf: ArrayBuffer): Tac {
  const dv = new DataView(buf);
  const n = dv.getUint32(8, true);
  return { rate: dv.getUint16(2, true), samplesPerStep: dv.getUint16(4, true), shapes: new Uint16Array(buf.slice(12, 12 + 2 * n)) };
}
