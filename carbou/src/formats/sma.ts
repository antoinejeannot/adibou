// SMA ("SMA txt 1.00") actor scripts and POF ("POF txt 1.00") collision descriptors.
// Grammar (inferred from the 26 files): a block is `Keyword [Name] { ... }`, a property is `Key : value`,
// a bare line inside a list block (ActiveActors, ActorsReceptor) is an item. `//` starts a comment.

export interface SmaNode {
  kind: string; // "Actor", "ActionSequence", "Action", "ActionType", "Descriptor", ...
  name: string; // may be "" (e.g. "Collision {")
  props: Record<string, string>;
  items: string[]; // bare lines (lists)
  children: SmaNode[];
}

export function parseSma(text: string): SmaNode {
  const root: SmaNode = { kind: "root", name: "", props: {}, items: [], children: [] };
  const stack: SmaNode[] = [root];
  let pending: { kind: string; name: string } | null = null;
  const lines = text.split(/\r?\n/);
  const header = lines[0]?.trim() ?? "";
  if (!/^(SMA|POF) txt/.test(header)) throw new Error("not an SMA/POF script: " + header);
  for (let i = 1; i < lines.length; i++) {
    let line = lines[i];
    const c = line.indexOf("//");
    if (c >= 0) line = line.slice(0, c);
    line = line.trim();
    if (!line) continue;
    const top = stack[stack.length - 1];
    if (line === "{") {
      const n: SmaNode = { kind: pending?.kind ?? "", name: pending?.name ?? "", props: {}, items: [], children: [] };
      top.children.push(n);
      stack.push(n);
      pending = null;
      continue;
    }
    if (line === "}") {
      if (pending) top.items.push(pending.kind + (pending.name ? " " + pending.name : ""));
      pending = null;
      stack.pop();
      continue;
    }
    if (pending) {
      // previous line was a bare word not followed by "{": it was a list item
      top.items.push(pending.kind + (pending.name ? " " + pending.name : ""));
      pending = null;
    }
    const colon = line.indexOf(":");
    if (colon > 0 && !line.startsWith("Descriptor")) {
      top.props[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
      continue;
    }
    const m = line.match(/^(\S+)\s*(.*)$/)!;
    pending = { kind: m[1], name: m[2].replace(/^"|"$/g, "") };
  }
  return root;
}

/** Convenience: flatten actors of an SMA script. */
export function smaActors(root: SmaNode) {
  return root.children
    .filter((n) => n.kind === "Actor")
    .map((a) => ({
      name: a.name,
      moveable: a.props["moveable"],
      initPosition: a.props["initposition"],
      sequences: a.children
        .filter((s) => s.kind === "ActionSequence")
        .map((s) => ({
          name: s.name,
          props: s.props,
          actions: s.children
            .filter((x) => x.kind === "Action")
            .map((x) => {
              const t = x.children.find((y) => y.kind === "ActionType");
              return { name: x.name, props: x.props, type: t?.name ?? "?", args: t?.props ?? {}, items: t?.children.flatMap((z) => z.items) ?? [] };
            }),
        })),
    }));
}
