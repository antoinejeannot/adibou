// WebAudio playback of the original S8B sounds, and the on-board computer voice with its TAC lip-sync.
import { decodeS8b, parseTac, readMcTables, type Tac } from "../formats/sound";
import type { GameData } from "../engine/scene";

export interface Playing {
  stop(): void;
  ended: Promise<void>;
  readonly source: AudioBufferSourceNode;
}

type PlayOptions = { volume?: number; loop?: boolean; rate?: number };

export class Audio {
  readonly ctx = new AudioContext();
  private tables!: Record<1 | 2, Int16Array>;
  private cache = new Map<string, Promise<AudioBuffer>>();
  private voiceNow: { p: Playing; tac: Tac | null; t0: number; name: string } | null = null;
  volumes: Record<string, number> = {};

  constructor(private data: GameData) {}

  async init(volumesIni: Record<string, string>) {
    // the 256-entry companding tables live in CARBOU.EXE's .data section: read as plain bytes
    this.tables = readMcTables(await this.data.buffer("CARBOU.EXE"));
    for (const [k, v] of Object.entries(volumesIni)) this.volumes[k.toLowerCase()] = parseFloat(v);
  }

  /** iOS/Safari: audio starts only from a user gesture. */
  unlock() {
    if (this.ctx.state !== "running") void this.ctx.resume();
  }

  buffer(path: string): Promise<AudioBuffer> {
    const key = path.toUpperCase();
    let p = this.cache.get(key);
    if (!p) {
      p = this.data.buffer(path).then((b) => {
        const pcm = decodeS8b(b, this.tables);
        const ab = this.ctx.createBuffer(1, pcm.samples.length, pcm.rate);
        ab.copyToChannel(pcm.samples as Float32Array<ArrayBuffer>, 0);
        return ab;
      });
      this.cache.set(key, p);
    }
    return p;
  }

  async play(path: string, opts?: PlayOptions): Promise<Playing> {
    return this.playBuffer(await this.buffer(path), opts);
  }

  playBuffer(buf: AudioBuffer, opts: PlayOptions = {}): Playing {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !!opts.loop;
    if (opts.rate) src.playbackRate.value = opts.rate;
    const gain = this.ctx.createGain();
    gain.gain.value = opts.volume ?? 1;
    src.connect(gain).connect(this.ctx.destination);
    const ended = new Promise<void>((r) => (src.onended = () => r()));
    src.start();
    return { stop: () => { try { src.stop(); } catch { /* already stopped */ } }, ended, source: src };
  }

  /** Synchro voice (FUN_00444920 + FUN_00444b90): one at a time; a new line interrupts the current one. */
  async voice(name: string, adibou = false): Promise<void> {
    const base = adibou ? `SOUNDS/${name}` : `SYNCHRO/${name}`;
    const tac = !adibou && this.data.has(base + ".TAC") ? parseTac(await this.data.buffer(base + ".TAC")) : null;
    this.voiceNow?.p.stop();
    const p = await this.play(base + ".S8B", { volume: this.volumes.adibou ?? 1 });
    const v = { p, tac, t0: this.ctx.currentTime, name };
    this.voiceNow = v;
    await p.ended;
    if (this.voiceNow === v) this.voiceNow = null;
  }

  get speaking(): string | null {
    return this.voiceNow?.name ?? null;
  }

  /** Current mouth image index (0 = OrdiRien, 1..5 = OrdiA/E/I/O/U) from the TAC track. */
  mouth(): number {
    const v = this.voiceNow;
    if (!v?.tac) return 0;
    const step = Math.floor(((this.ctx.currentTime - v.t0) * v.tac.rate) / v.tac.samplesPerStep);
    return v.tac.shapes[step] ?? 0;
  }
}
