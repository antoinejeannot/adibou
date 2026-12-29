// Minimal SMA interpreter: enough for SCRIPTS/FEUX.SMA (the traffic lights).
// Semantics inferred from the scripts and the action names in CARBOU.EXE:
// - a sequence with "ImmediateStart : 1" starts at load; "Mode : Loop" restarts it when it ends;
// - "LaunchStims : n" (re)starts the sequence when the actor receives stimulus n; "ResetStims : n" stops it;
// - actions run in order; Wait blocks for Delay ms; the others are instantaneous.
// Supported action types: SetMaterialColors, ActorSetFlag, SendStimulus, SendStimulusSolo, Wait, StartSeq, ResetSeq.
import { parseSma, smaActors } from "../formats/sma";

type Actor = ReturnType<typeof smaActors>[number];
interface Run {
  seq: Actor["sequences"][number];
  pc: number;
  waitUntil: number;
}

export class ScriptRunner {
  readonly flags = new Map<string, number[]>(); // actor name -> flags (FUN_00423970 + 0x84 + n*4)
  private actors: Actor[];
  private runs = new Map<string, Map<string, Run>>(); // actor -> sequence -> run
  unsupported = new Set<string>();

  constructor(text: string, private setColor: (material: string, rgba: number[]) => void) {
    this.actors = smaActors(parseSma(text));
    for (const a of this.actors) {
      this.flags.set(a.name, [0, 0, 0, 0, 0, 0, 0, 0]);
      this.runs.set(a.name, new Map());
    }
  }

  start(now: number) {
    for (const a of this.actors) for (const s of a.sequences) if (s.props.immediatestart === "1") this.launch(a.name, s.name, now);
  }

  private launch(actor: string, seq: string, now: number) {
    const a = this.actors.find((x) => x.name === actor);
    const s = a?.sequences.find((x) => x.name === seq);
    if (s) this.runs.get(actor)!.set(seq, { seq: s, pc: 0, waitUntil: now });
  }

  stimulus(actor: string, value: number, now: number) {
    const a = this.actors.find((x) => x.name === actor);
    if (!a) return;
    for (const s of a.sequences) {
      if ((s.props.resetstims ?? "").split(",").map(Number).includes(value)) this.runs.get(actor)!.delete(s.name);
      if ((s.props.launchstims ?? "").split(",").map(Number).includes(value)) this.launch(actor, s.name, now);
    }
  }

  flag(actor: string, n: number): number {
    return this.flags.get(actor)?.[n] ?? 0;
  }

  update(now: number) {
    for (const [actor, runs] of this.runs) {
      for (const [name, r] of [...runs]) {
        let guard = 0;
        while (now >= r.waitUntil && guard++ < 64) {
          if (r.pc >= r.seq.actions.length) {
            if (r.seq.props.mode?.toLowerCase() === "loop") r.pc = 0;
            else {
              runs.delete(name);
              break;
            }
          }
          const act = r.seq.actions[r.pc++];
          this.exec(actor, act, r, now);
          if (runs.get(name) !== r) break; // the sequence reset itself through a stimulus
        }
      }
    }
  }

  private exec(actor: string, act: Actor["sequences"][number]["actions"][number], r: Run, now: number) {
    const g = act.args;
    switch (act.type) {
      case "SetMaterialColors":
        this.setColor(g.materialname, (g.diffuse ?? "255,255,255,255").split(",").map(Number));
        break;
      case "ActorSetFlag":
        this.flags.get(actor)![+g.numflag] = +g.value;
        break;
      case "SendStimulus":
      case "SendStimulusSolo": {
        const targets = act.items.length ? act.items : [g.actorreceptor ?? g.actorsreceptor].filter(Boolean);
        for (const t of targets) this.stimulus(t.trim(), +g.stimulusvalue, now);
        break;
      }
      case "Wait":
        r.waitUntil = now + +g.delay;
        break;
      case "StartSeq":
        this.launch(actor, g.seqname, now);
        break;
      case "ResetSeq":
        this.runs.get(actor)!.delete(g.seqname);
        break;
      default:
        this.unsupported.add(act.type);
    }
  }
}
