// Matcher table for config/recvoc.js, on the real grammars of the CD.
// usage: node tests/recvoc-matcher.test.js   (exit 1 on a failure)
"use strict";
const fs = require("fs"), path = require("path");
global.window = global; window.isSecureContext = false; window.addEventListener = () => {};
global.document = { addEventListener() {} };
const quiet = console.log; console.log = () => {};
require(path.join(__dirname, "../config/recvoc.js"));
const r = global.recvoc, G = path.join(__dirname, "../dist/data/games/adibou2/anglais/INSTALL2/Gram/");
const files = fs.readdirSync(G), gram = (n) => fs.readFileSync(G + files.find((f) => f.toLowerCase() === n.toLowerCase()), "latin1");
const load = (set) => { for (const id of r.state().grammars) r.free(id); for (const [id, f] of Object.entries(set)) r.grammar(id, gram(f)); };
console.log = quiet;

// expect: "JUSTE" / "ELOIGNE" / "COMMUN" / "MaGrammaire" / "lexic" = accepted in that grammar,
// "-" = not accepted, "!JUSTE" = anything but an accepted JUSTE. words: the words sent to the game.
const suites = [
  { name: "Cabane ex. 6, question 'mother'", set: { JUSTE: "M1a6_D05.bnf", ELOIGNE: "M1a6_C05.bnf", COMMUN: "M1a6_exo.bnf" }, cases: [
    ["She's the mother.", "JUSTE"], ["mother", "JUSTE"], ["The mother", "JUSTE"], ["This is the mother!", "JUSTE"],
    ["she is ze mozeur", "JUSTE"], ["zeu mozeur", "JUSTE"], ["She's, She's, The, Mother,", "JUSTE"], ["mother mother", "JUSTE"],
    ["She's not the mother.", "!JUSTE"], ["She isn't the mother", "!JUSTE"], ["It's not a mother", "!JUSTE"],
    ["She's the other.", "!JUSTE"], ["other", "!JUSTE"], ["smother", "!JUSTE"], ["brother", "!JUSTE"],
    ["It's a dog.", "COMMUN"], ["She's my mother.", "!JUSTE"], ["She's the grandmother.", "!JUSTE"],
    ["Undefined", "-"], ["Thank you.", "-"], ["you", "-"], ["", "-"], ["Thanks for watching!", "-"], ["[BLANK_AUDIO]", "-"], ["(music)", "-"],
  ] },
  { name: "Cabane ex. 6, question 'sister'", set: { JUSTE: "M1a6_D01.bnf", ELOIGNE: "M1a6_C01.bnf", COMMUN: "M1a6_exo.bnf" }, cases: [
    ["She's the sister.", "JUSTE", "She's the sister"], ["sister", "JUSTE"], ["a sister", "JUSTE"], ["She is a sister", "JUSTE", "She is a sister"],
    ["she is ze sistair", "JUSTE"], ["She's not the sister", "!JUSTE"], ["She's my sister.", "!JUSTE"], ["mister", "!JUSTE"],
  ] },
  { name: "Workshop (Atelier) Cabane 3", set: { MaGrammaire: "BA_CAB3A.BNF" }, cases: [
    ["cat", "MaGrammaire", "cat"], ["Cat.", "MaGrammaire"], ["the cat", "MaGrammaire", "cat"], ["brother", "MaGrammaire", "brother"],
    ["hat", "-"], ["not the cat", "-"], ["you", "-"],
  ] },
  { name: "Lexique", set: { lexic: "LEXIC.BNF" }, cases: [
    ["son", "lexic", "Son"], ["Son.", "lexic", "Son"], ["cat", "lexic", "Cat"], ["airport", "lexic", "Airport"],
    ["Loch Ness lake", "lexic", "Lochness lake"], ["Loch Ness Lake.", "lexic", "Lochness lake"], ["Saint Paul's Cathedral", "lexic", "Saint Paul's Cathedral"],
    ["orange", "lexic", "Orange"], ["oranges", "lexic", "Oranges"], ["ice cream", "lexic", "Ice Cream"],
    ["Thank you.", "-"], ["you", "-"],
  ] },
];

let fail = 0, n = 0, worst = 0;
for (const s of suites) {
  load(s.set);
  console.log("# " + s.name);
  for (const [text, expect, words] of s.cases) {
    const t0 = process.hrtime.bigint();
    const d = r._test.match(text);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6; worst = Math.max(worst, ms);
    const got = d.accept ? d.id : "-";
    let ok = expect === "-" ? !d.accept : expect.startsWith("!") ? got !== expect.slice(1) : got === expect;
    if (ok && words && d.emitted !== words) ok = false;
    n++; if (!ok) fail++;
    console.log(`${ok ? "ok  " : "FAIL"} ${JSON.stringify(text).padEnd(34)} -> ${got.padEnd(11)} ${d.emitted ? JSON.stringify(d.emitted) : "(" + d.reason + ")"}` +
      ` score ${d.score !== undefined ? d.score.toFixed(2) : "-"} margin ${d.margin !== undefined ? d.margin.toFixed(2) : "-"}` +
      `${d.scores ? " word scores " + d.scores.join(",") : ""}  [expect ${expect}${words ? " " + JSON.stringify(words) : ""}]`);
  }
}
console.log(`\n${n - fail}/${n} passed, slowest match ${worst.toFixed(1)} ms`);
process.exit(fail ? 1 : 0);
