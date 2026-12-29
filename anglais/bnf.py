#!/usr/bin/env python3
"""Parse and expand the RecVoc (IBM ViaVoice) BNF grammars of Adibou 2 Anglais.
usage: bnf.py GRAM_DIR > VOCAB.md      (or: bnf.py FILE.bnf  -> prints expansions)"""

import os, re, sys, itertools

TOK = re.compile(r'<[^>]+>\??|"[^"]*"\??|[^\s|.<>"]+\??|\||\.')


def parse(text):
    text = "\n".join(
        l.split(";")[0] if not l.lstrip().startswith(";") else ""
        for l in text.splitlines()
    )
    rules, order = {}, []
    for m in re.finditer(r"(<[^>]+>)\s*=(.*?)\.(?=\s*(?:<|$))", text, re.S):
        name, body = m.group(1).lower(), m.group(2)
        alts, cur = [], []
        for t in TOK.findall(body):
            if t == "|":
                alts.append(cur)
                cur = []
            elif t != ".":
                cur.append(t)
        alts.append(cur)
        rules[name] = alts
        order.append(name)
    return rules, order


def expand(rules, sym, depth=0, cap=20000):
    alts = rules.get(sym.lower(), [[sym]])
    out = []
    for alt in alts:
        parts = []
        for t in alt:
            opt = t.endswith("?")
            t = t[:-1] if opt else t
            if t.startswith("<"):
                p = expand(rules, t, depth + 1, cap)
            else:
                p = [t.strip('"')]
            parts.append(p + [""] if opt else p)
        for combo in itertools.product(*parts):
            out.append(" ".join(w for w in combo if w))
            if len(out) > cap:
                return out
    return out


def terminals(rules):
    words = []
    for alts in rules.values():
        for alt in alts:
            for t in alt:
                t = t.rstrip("?")
                if not t.startswith("<"):
                    words.append(t.strip('"'))
    return sorted(set(words), key=str.lower)


def main():
    p = sys.argv[1]
    if os.path.isfile(p):
        rules, order = parse(open(p, encoding="latin1").read())
        for s in expand(rules, order[0]):
            print(s)
        return
    files = sorted(f for f in os.listdir(p) if f.lower().endswith(".bnf"))
    print("| file | role | #phrases | terminals |\n|---|---|---|---|")
    for f in files:
        rules, order = parse(open(os.path.join(p, f), encoding="latin1").read())
        n = len(expand(rules, order[0])) if order else 0
        u = f.upper()
        if u.startswith("BA_"):
            role = "Atelier of exo %s (MaGrammaire)" % u[6]
        elif u.startswith("LEXIC"):
            role = "Lexique game (lexic)"
        elif "_D" in u:
            role = "exo 6 JUSTE (exact answer)"
        elif "_C" in u:
            role = "exo 6 ELOIGNE (close answer)"
        elif "_EXO" in u:
            role = "exo 6 COMMUN (module vocabulary)"
        else:
            role = "?"
        print(
            "| %s | %s | %s | %s |"
            % (f, role, n if n <= 20000 else ">20000", ", ".join(terminals(rules)))
        )


main()
