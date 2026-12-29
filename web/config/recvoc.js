// Speech recognition for Adibou 2 "Initiation à l'anglais" (replaces IBM ViaVoice).
// ScummVM (engines/gob/recvoc.cpp) calls globalThis.recvoc synchronously; the game polls the
// queue of messages that this file fills:
//   104/103 mic on/off (sent by ScummVM), 13 listening (starts the answer timer of exercise 6),
//   117 audio level '0'..'8', 175 recognized words, 15 not understood.
// Speech: getUserMedia -> energy VAD -> 16 kHz WAV -> POST /__stt (server.py forwards it to a
// whisper.cpp-compatible server, answer {"text": ...}) -> match against the phrases of the grammars
// that the game loaded -> 175 with the words of the phrase, as the grammar writes them.
// machine(final): 0 = voice, 1 = the game's "click and record" mode. At the start of Anglais a
// button asks for the microphone with a real tap; while it is open, machine(false) says voice and
// machine(true), read again when an activity connects, says click.
// Privacy: audio is captured only while the game's mic is on; transcripts stay in memory and are
// never logged.
(function () {
  "use strict";
  var LOG = function () { console.log.apply(console, ["[recvoc]"].concat([].slice.call(arguments))); };

  // Decision
  var ACCEPT = 0.75;         // minimum similarity of the transcript with a grammar phrase
  var MARGIN = 0.12;         // over the best phrase that would mean something else
  var WORD_OK = 0.85;        // every content word of the phrase must be heard at least this well
  var PRIORITY = { JUSTE: 3, ELOIGNE: 2, COMMUN: 0 }; // exercise 6: COMMUN is the module vocabulary
  var ALIAS = { LochNess: "Lochness" }; // LEXIC.BNF spelling -> LEXIC.DBF key (its only mismatch)
  // Listening
  var CALIB_MS = 300, START_MS = 150, END_MS = 700, MAX_MS = 6000, PREROLL_MS = 300;
  var MIN_THR = 0.012, SNR = 3, MAX_TRIES = 3;
  // Service
  var STT_TIMEOUT_MS = 6000, HOLD_MS = 8000, MAX_FAILURES = 2;

  var grammars = {}, gramGen = 0; // id -> [{id, words, norm}]; gramGen changes at every load/free
  var queue = [];                 // [{code, data: Uint8Array}]
  var on = false, session = 0;
  var perm = "unknown";           // unknown | asking | granted | declined | denied | unavailable
  var lost = false;               // the mic stopped and could not come back
  var stream = null, ctx = null, source = null, node = null, levelTimer = 0, acquiring = false;
  var vad = null, floor = 0, level = 0, muted = false, tries = 0;
  var inflight = null;            // {abort, session, gen, done}
  var held = null;                // {text, gen, until}: an answer that arrived after mic-off
  var failures = 0;               // consecutive /__stt failures
  var lastDecision = null;        // for tests only, never logged
  var feeding = false, said13 = -1; // test feed in progress; session that got its 13

  // ---- Grammars (IBM BNF: <rule>=a b|<other> c?. ; comments) ----
  function parseBnf(text) {
    text = text.split(/\r?\n/).map(function (l) { return l.split(";")[0]; }).join("\n");
    var rules = {}, first = null, re = /(<[^>]+>)\s*=([\s\S]*?)\.(?=\s*(?:<|$))/g, m;
    while ((m = re.exec(text))) {
      var name = m[1].toLowerCase(), alts = [[]];
      (m[2].match(/<[^>]+>\??|"[^"]*"\??|[^\s|.<>"]+\??|\|/g) || []).forEach(function (t) {
        if (t === "|") alts.push([]); else alts[alts.length - 1].push(t);
      });
      rules[name] = alts;
      first = first || name;
    }
    return { rules: rules, first: first };
  }
  function expand(rules, sym, cap) {
    var out = [];
    (rules[sym.toLowerCase()] || [[sym]]).forEach(function (alt) {
      var acc = [[]];
      alt.forEach(function (t) {
        var opt = t.slice(-1) === "?"; if (opt) t = t.slice(0, -1);
        var parts = t[0] === "<" ? expand(rules, t, cap) : [t.replace(/"/g, "").split(/\s+/)];
        if (opt) parts = parts.concat([[]]);
        var next = [];
        acc.forEach(function (a) { parts.forEach(function (p) { if (next.length < cap) next.push(a.concat(p)); }); });
        acc = next;
      });
      out = out.concat(acc);
    });
    return out.slice(0, cap);
  }

  // ---- Matching ----
  var NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
  var CONTRACT = { "it's": "it is", "she's": "she is", "he's": "he is", "that's": "that is", "what's": "what is",
    "there's": "there is", "i'm": "i am", "you're": "you are", "we're": "we are", "they're": "they are",
    "don't": "do not", "doesn't": "does not", "can't": "can not", "isn't": "is not", "aren't": "are not",
    "wasn't": "was not", "won't": "will not", "let's": "let us", "i'd": "i would" };
  var NEG = { not: 1, no: 1, never: 1, nope: 1 };
  var FUNC = {};
  // Possessives are not here: "my mother" is the "close" answer of exercise 6, "the mother" the right one.
  ("a an the is are am be it its this that these those she he him i you we they me " +
   "and of to in on at for with do does what there here so oh uh um er ah yes well " +
   "ze zeu de da zis dis zat dat iz eez eet shee").split(" ").forEach(function (w) { FUNC[w] = 1; }); // + accents
  // What a speech-to-text model writes on silence or noise.
  var NOISE = { "": 1, "you": 1, "thank you": 1, "thanks": 1, "thank you very much": 1, "thanks for watching": 1,
    "thank you for watching": 1, "bye": 0, "undefined": 1, "music": 1, "applause": 1, "silence": 1 };

  function tokens(s) {
    s = s.toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/o'clock/g, "oclock").replace(/[-_]/g, " ")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    var out = [];
    s.split(/\s+/).forEach(function (w) {
      w = w.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
      if (!w) return;
      if (CONTRACT[w]) { out.push.apply(out, CONTRACT[w].split(" ")); return; }
      if (/^\d+$/.test(w) && +w <= 20) { out.push(NUM[+w]); return; }
      if (/n't$/.test(w)) { out.push(w.slice(0, -3), "not"); return; }
      w = w.replace(/'s$/, "").replace(/'/g, "");
      if (w) out.push(w);
    });
    return out;
  }
  function collapse(t) { // "she is she is the mother" -> "she is the mother"
    for (var n = 3; n >= 1; n--)
      for (var i = 0; i + 2 * n <= t.length;) {
        if (t.slice(i, i + n).join(" ") === t.slice(i + n, i + 2 * n).join(" ")) t.splice(i + n, n); else i++;
      }
    return t;
  }
  // A coarse sound key, so that a French accent still matches: "ze"/"the" -> z, "mozeur"/"mother" -> mzr.
  function phon(w) {
    var s = w.replace(/th/g, "z").replace(/ph/g, "f").replace(/ck/g, "k").replace(/sh|ch/g, "x")
      .replace(/c(?=[eiy])/g, "s").replace(/[cq]/g, "k").replace(/v/g, "f").replace(/d$/, "t");
    if (s.length > 3) s = s.replace(/s$/, "");
    var head = /[aeiouy]/.test(s[0]) ? "a" : s[0];
    return head + s.slice(1).replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");
  }
  function charSim(a, b) {
    if (a === b) return 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) d[i] = [i];
    for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
  }
  var simCache = {};
  function wordSim(a, b) {
    if (a === b) return 1;
    var k = a + "|" + b, v = simCache[k];
    return v !== undefined ? v : (simCache[k] = wordSimRaw(a, b));
  }
  function wordSimRaw(a, b) {
    if (phon(a) === phon(b)) return 0.9;
    var s = charSim(a, b);
    return a[0] === b[0] && a.length >= 7 && s >= 0.85 ? 0.88 : s * 0.8; // one letter off is another word, unless long
  }
  function isFunc(w) { return !!FUNC[w]; }
  // Two words written as one ("loch ness" / "lochness"): same letters or same sound only.
  function joinSim(a, b) { return a === b ? 1 : phon(a) === phon(b) ? 0.9 : 0; }
  function weight(w) { return isFunc(w) ? 0.3 : 1; }
  // Weighted word edit distance; a word can also match two joined words ("loch ness" ~ "lochness").
  function similarity(t, c) {
    if (!t.length || !c.length) return 0;
    var d = [], i, j, wt = t.map(weight), wc = c.map(weight);
    for (i = 0; i <= t.length; i++) { d[i] = []; d[i][0] = i ? d[i - 1][0] + wt[i - 1] * 0.7 : 0; }
    for (j = 1; j <= c.length; j++) d[0][j] = d[0][j - 1] + wc[j - 1];
    for (i = 1; i <= t.length; i++) for (j = 1; j <= c.length; j++) {
      var v = Math.min(d[i - 1][j] + wt[i - 1] * 0.7, d[i][j - 1] + wc[j - 1],
        d[i - 1][j - 1] + Math.max(wt[i - 1], wc[j - 1]) * (1 - wordSim(t[i - 1], c[j - 1])));
      if (i > 1) v = Math.min(v, d[i - 2][j - 1] + wc[j - 1] * (1 - joinSim(t[i - 2] + t[i - 1], c[j - 1])));
      if (j > 1) v = Math.min(v, d[i - 1][j - 2] + wt[i - 1] * (1 - joinSim(t[i - 1], c[j - 2] + c[j - 1])));
      d[i][j] = v;
    }
    var tw = wt.reduce(function (a, b) { return a + b; }, 0), cw = wc.reduce(function (a, b) { return a + b; }, 0);
    return Math.max(0, 1 - d[t.length][c.length] / Math.max(tw, cw));
  }
  function heard(t, w) { // how well the phrase word w was heard in the transcript t
    var best = 0;
    for (var i = 0; i < t.length; i++) {
      best = Math.max(best, wordSim(t[i], w));
      if (i + 1 < t.length) best = Math.max(best, joinSim(t[i] + t[i + 1], w));
    }
    return best;
  }
  function contentKey(n) { return n.filter(function (w) { return !isFunc(w); }).join(" "); }
  function hasNeg(t) { return t.some(function (w) { return NEG[w]; }); }
  function score(t, p) { // 0..1, with the hard rules: content words heard, same polarity
    var s = similarity(t, p.norm);
    if (hasNeg(t) !== hasNeg(p.norm)) return Math.min(s, 0.4);
    for (var k = 0; k < p.norm.length; k++)
      if (!isFunc(p.norm[k]) && heard(t, p.norm[k]) < WORD_OK) return Math.min(s, 0.5);
    return s;
  }
  // -> {accept, p, score, margin, scores: [per word, ViaVoice-like]} or {accept: false, reason}
  function match(text) {
    if (Object.keys(simCache).length > 200000) simCache = {};
    var t = collapse(tokens(text.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, " ")));
    var key = t.join(" ");
    if (NOISE[key]) return { accept: false, reason: "noise" };
    var best = null, rival = null, all = [];
    Object.keys(grammars).forEach(function (id) {
      grammars[id].forEach(function (p) { all.push({ p: p, s: score(t, p), pr: PRIORITY[id] !== undefined ? PRIORITY[id] : 1 }); });
    });
    all.forEach(function (c) {
      if (!best || c.s > best.s + 1e-9 || (Math.abs(c.s - best.s) < 1e-9 && c.pr > best.pr)) best = c;
    });
    if (!best || best.s < ACCEPT) return { accept: false, reason: "low", score: best ? best.s : 0 };
    // Phrases with the same content words mean the same answer ("she's"/"he's the mother"): the grammar
    // with the higher priority wins if it is nearly as close.
    var bestKey = contentKey(best.p.norm), top = best;
    all.forEach(function (c) {
      if (c.s >= top.s - 0.1 && c.pr > best.pr && contentKey(c.p.norm) === bestKey) best = c;
    });
    all.forEach(function (c) { // the best phrase that means something else: another grammar, other content
      if (c.p.id === best.p.id || contentKey(c.p.norm) === bestKey) return;
      if (!rival || c.s > rival.s) rival = c;
    });
    var margin = top.s - (rival ? rival.s : 0);
    if (margin < MARGIN) return { accept: false, reason: "ambiguous", score: top.s, margin: margin };
    bestKey = best.p.norm.join(" ");
    // Same words in the same grammar: keep the spelling closest to what was said ("She's", not "She is").
    var said = text.toLowerCase();
    all.forEach(function (c) {
      if (c.p.id === best.p.id && c.p.norm.join(" ") === bestKey &&
          charSim(c.p.words.join(" ").toLowerCase(), said) > charSim(best.p.words.join(" ").toLowerCase(), said)) best = c;
    });
    var scores = best.p.norm.length === best.p.words.length
      ? best.p.words.map(function (w, k) { return Math.round(100 * heard(t, best.p.norm[k]) - 65); })
      : best.p.words.map(function () { return Math.round(100 * best.s - 65); });
    return { accept: true, p: best.p, score: best.s, margin: margin, scores: scores };
  }

  // ---- Queue ----
  function push(code, bytes) {
    if (code === 117) queue = queue.filter(function (m) { return m.code !== 117; });
    queue.push({ code: code, data: bytes || new Uint8Array(0) });
    if (queue.length > 64) queue.shift();
  }
  function recognized(d) { // [u32 len][word\0][u32 len][grammar\0][i32 score] per word
    var out = [];
    var enc = function (s) { s = s.slice(0, 24); var u = [s.length + 1, 0, 0, 0]; for (var i = 0; i < s.length; i++) u.push(s.charCodeAt(i) & 0xff); u.push(0); return u; };
    var i32 = function (v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255]; };
    d.p.words.slice(0, 20).forEach(function (w, k) { out = out.concat(enc(ALIAS[w] || w), enc(d.p.id), i32(d.scores[k] | 0)); });
    return new Uint8Array(out);
  }

  // ---- Permission: one real tap at the start of Anglais ----
  var overlay = null;
  function showPrompt(kind) {
    if (!document.body) return;
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "recvoc-ask";
      overlay.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;" +
        "align-items:center;justify-content:center;background:rgba(16,32,96,.6);touch-action:manipulation;" +
        "font-family:'Comic Sans MS','Chalkboard SE',system-ui,sans-serif;-webkit-user-select:none;user-select:none";
      overlay.innerHTML = '<button id="recvoc-allow" style="font:inherit;font-size:min(6.5vw,44px);padding:.55em 1.1em;' +
        'border-radius:2em;border:5px solid #fff;background:#ffd21f;color:#3a2a00;box-shadow:0 8px 0 #c79400,0 12px 30px rgba(0,0,0,.35);cursor:pointer"></button>' +
        '<button id="recvoc-skip" style="font:inherit;margin-top:1.4em;background:none;border:none;color:#fff;' +
        'font-size:min(3.6vw,22px);text-decoration:underline;cursor:pointer">Jouer sans micro</button>';
      document.body.appendChild(overlay);
      overlay.querySelector("#recvoc-allow").addEventListener("click", onAllow);
      overlay.querySelector("#recvoc-skip").addEventListener("click", function (e) {
        e.stopPropagation(); hidePrompt(); perm = "declined"; lost = false; LOG("microphone declined");
      });
      ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "mouseup"].forEach(function (t) {
        overlay.addEventListener(t, function (e) { e.stopPropagation(); }, false); // keep taps off the game
      });
    }
    overlay.querySelector("#recvoc-allow").textContent = kind === "lost"
      ? "\uD83C\uDFA4 Touche pour rallumer le micro" : "\uD83C\uDFA4 Adibou veut t'entendre !";
    overlay.querySelector("#recvoc-skip").textContent = kind === "lost" ? "Continuer sans micro" : "Jouer sans micro";
    overlay.style.display = "flex";
  }
  function hidePrompt() { if (overlay) overlay.style.display = "none"; }
  function unlockAudio() { // inside a tap: iOS lets an AudioContext start only from a gesture
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      ctx.onstatechange = onContextState;
      if (ctx.state !== "running") ctx.resume();
    } catch (e) { /* no Web Audio: acquire() will fail and say so */ }
  }
  function getMic() {
    return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  }
  function onAllow(e) {
    e.stopPropagation(); hidePrompt(); unlockAudio();
    perm = "asking";
    getMic().then(function (s) {
      perm = "granted"; lost = false; LOG("microphone granted");
      if (on) useStream(s); else s.getTracks().forEach(function (t) { t.stop(); }); // capture only while the game listens
    }).catch(function (err) { perm = "denied"; LOG("microphone refused:", err.name); });
  }
  function ask() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) { perm = "unavailable"; return; }
    perm = "asking";
    var q = navigator.permissions && navigator.permissions.query
      ? navigator.permissions.query({ name: "microphone" }).catch(function () { return null; }) : Promise.resolve(null);
    q.then(function (st) {
      if (st && st.state === "granted") { perm = "granted"; LOG("microphone already granted"); }
      else if (st && st.state === "denied") { perm = "denied"; LOG("microphone refused: settings"); }
      else showPrompt("start");
    });
  }

  // ---- Capture, only while the game's mic is on ----
  function acquire() {
    if (acquiring || stream || perm !== "granted") return;
    acquiring = true;
    getMic().then(function (s) {
      acquiring = false;
      if (on && perm === "granted") useStream(s); else s.getTracks().forEach(function (t) { t.stop(); });
    }).catch(function (err) {
      acquiring = false;
      if (err.name === "NotAllowedError" || err.name === "SecurityError") { perm = "denied"; LOG("microphone revoked"); return; }
      lost = true; LOG("microphone unavailable:", err.name); // busy (call, other app): retry from a tap
      if (on) showPrompt("lost");
    });
  }
  function useStream(s) {
    if (feeding) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
    stopCapture();
    stream = s; lost = false; hidePrompt();
    s.getTracks().forEach(function (t) {
      t.onended = function () { if (stream === s) interrupted("ended"); };
      t.onmute = function () { if (stream === s) { muted = true; discard(); } };
      t.onunmute = function () { if (stream === s) { muted = false; calibrate(); } };
    });
    unlockAudio();
    source = ctx.createMediaStreamSource(s);
    attach(source);
    calibrate();
    var mine = session;
    setTimeout(function () { if (on && mine === session && stream === s) listening(); }, CALIB_MS);
  }
  function listening() { if (said13 !== session) { said13 = session; push(13); } }
  function stopCapture() {
    if (stream) stream.getTracks().forEach(function (t) { t.onended = t.onmute = t.onunmute = null; t.stop(); });
    stream = null; muted = false;
    if (source) try { source.disconnect(); } catch (e) {}
    source = null;
    if (node) { try { node.disconnect(); } catch (e) {} node.onaudioprocess = null; node = null; }
    vad = null;
  }
  function interrupted(why) { // the track ended (lock, other app, revoked): drop the partial audio, try again
    LOG("microphone interrupted:", why);
    stopCapture();
    if (on) acquire();
  }
  function onContextState() {
    if (ctx && ctx.state !== "running" && on) discard(); // "interrupted" (iOS) or "suspended": resumed on the next tap
  }
  function attach(src) {
    node = node || ctx.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = onAudio;
    src.connect(node);
    node.connect(ctx.destination); // needed for onaudioprocess to run; the output stays silent
  }
  function calibrate() { vad = { calib: CALIB_MS, rms: [], speaking: false, pre: [], preMs: 0, loudMs: 0, chunks: [], ms: 0, quietMs: 0 }; }
  function discard() { if (vad) calibrate(); }
  function threshold() { return Math.max(MIN_THR, floor * SNR); }
  function onAudio(e) {
    var x = e.inputBuffer.getChannelData(0), sum = 0, i;
    e.outputBuffer.getChannelData(0).fill(0);
    if (!on || !vad || muted) { level = 0; return; }
    for (i = 0; i < x.length; i++) sum += x[i] * x[i];
    var rms = Math.sqrt(sum / x.length), ms = 1000 * x.length / ctx.sampleRate;
    if (vad.calib > 0) { // learn the room for a moment before listening
      vad.rms.push(rms); vad.calib -= ms;
      if (vad.calib <= 0) { var r = vad.rms.slice().sort(); floor = Math.max(floor * 0.5, r[Math.floor(r.length / 2)]); }
      level = 0; return;
    }
    var thr = threshold(), loud = rms > thr;
    level = rms / thr; // the game's meter shows what the VAD hears: 1 = threshold
    // The noise floor follows the room: down fast, up slowly, even while it stays above the threshold,
    // so a constant noise stops counting as speech after a few seconds.
    floor += (rms - floor) * (rms < floor ? 0.3 : vad.speaking ? 0.004 : 0.03);
    if (inflight || tries >= MAX_TRIES) return; // one request at a time
    var chunk = new Float32Array(x);
    if (!vad.speaking) {
      vad.pre.push(chunk); vad.preMs += ms;
      while (vad.preMs - ms * 1.01 > PREROLL_MS) vad.preMs -= vad.pre.shift().length * 1000 / ctx.sampleRate;
      vad.loudMs = loud ? vad.loudMs + ms : 0;
      if (vad.loudMs >= START_MS) { vad.speaking = true; vad.chunks = vad.pre.slice(); vad.ms = vad.preMs; vad.quietMs = 0; }
      return;
    }
    vad.chunks.push(chunk); vad.ms += ms;
    vad.quietMs = loud ? 0 : vad.quietMs + ms;
    if (vad.quietMs >= END_MS || vad.ms >= MAX_MS) {
      var chunks = vad.chunks, rate = ctx.sampleRate;
      vad = { calib: 0, rms: [], speaking: false, pre: [], preMs: 0, loudMs: 0, chunks: [], ms: 0, quietMs: 0 };
      tries++;
      transcribe(chunks, rate);
    }
  }
  function meter() { // '0'..'8'; '2' while an answer is on its way, so the game does not nudge or close
    var v = Math.min(8, Math.round(level * 3));
    if (inflight && !inflight.done) v = Math.max(v, 2);
    return new Uint8Array([48 + v]);
  }

  function wav16k(chunks, rate) {
    var n = chunks.reduce(function (a, c) { return a + c.length; }, 0), all = new Float32Array(n), o = 0;
    chunks.forEach(function (c) { all.set(c, o); o += c.length; });
    var ratio = rate / 16000, len = Math.floor(n / ratio), buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
    var str = function (p, s) { for (var i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + len * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, len * 2, true);
    for (var i = 0; i < len; i++) { // box filter down-sampling
      var a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio)), s = 0;
      for (var k = a; k < b && k < n; k++) s += all[k];
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (b - a))) * 32767, true);
    }
    return new Blob([buf], { type: "audio/wav" });
  }
  function transcribe(chunks, rate) {
    // No prompt: a prompt with only the expected answers biases the model towards them.
    var form = new FormData(), t0 = performance.now(), req = { abort: new AbortController(), session: session, gen: gramGen, done: false };
    form.append("file", wav16k(chunks, rate), "speech.wav");
    form.append("response_format", "json");
    form.append("temperature", "0");
    inflight = req;
    var timer = setTimeout(function () { req.abort.abort(); }, STT_TIMEOUT_MS);
    fetch("/__stt", { method: "POST", body: form, signal: req.abort.signal, cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { failures = 0; finish(req, String(j.text || ""), performance.now() - t0); })
      .catch(function (e) {
        if (req.cancelled) return;
        failures++;
        LOG("stt failed:", e.name === "AbortError" ? "timeout" : e.message, "failures", failures);
        finish(req, null, performance.now() - t0);
      })
      .then(function () { clearTimeout(timer); });
  }
  function finish(req, text, ms) {
    req.done = true;
    if (inflight === req) inflight = null;
    if (req.cancelled) return;
    if (!on || req.session !== session) { // the game closed the mic meanwhile: keep the answer briefly
      if (text !== null) held = { text: text, gen: req.gen, until: Date.now() + HOLD_MS };
      return;
    }
    decide(text, ms);
  }
  function decide(text, ms) {
    if (text === null) { push(15); return; } // service failure: "not understood"; click mode after MAX_FAILURES
    var d = match(text);
    lastDecision = { accept: d.accept, id: d.p ? d.p.id : null, words: d.p ? d.p.words.join(" ") : null,
      score: d.score, margin: d.margin, scores: d.scores, reason: d.reason, ms: Math.round(ms || 0) };
    // Never the transcript: only the decision.
    LOG(d.accept ? "accepted" : "not understood (" + d.reason + ")", d.p ? d.p.id : "",
      d.score !== undefined ? "score " + d.score.toFixed(2) : "", d.margin !== undefined ? "margin " + d.margin.toFixed(2) : "",
      ms !== undefined ? "stt " + Math.round(ms) + " ms" : "");
    if (d.accept) { tries = MAX_TRIES; push(175, recognized(d)); } else push(15);
  }
  function cancelInflight() {
    if (inflight) { inflight.cancelled = true; inflight.abort.abort(); inflight = null; }
    held = null;
  }

  // Leaving the page or hiding it: stop the microphone and drop everything in flight.
  function hide() { if (stream || inflight || held) LOG("page hidden: microphone stopped"); stopCapture(); cancelInflight(); }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") hide();
    else if (on) acquire();
  });
  window.addEventListener("pagehide", hide);
  // A tap can restart what iOS stopped: the audio context, or a microphone that was busy.
  document.addEventListener("pointerdown", function () {
    if (ctx && ctx.state !== "running") try { ctx.resume(); } catch (e) {}
    if (on && !stream && perm === "granted") acquire();
  }, true);

  globalThis.recvoc = {
    machine: function (final) {
      if (perm === "unknown") ask();
      var voice = perm === "granted" && failures < MAX_FAILURES;
      if (final) return voice && !lost ? 0 : 1;
      return voice || perm === "asking" ? 0 : 1;
    },
    grammar: function (id, text) {
      var g = parseBnf(text), phrases = g.first ? expand(g.rules, g.first, 20000) : [];
      grammars[id] = phrases.filter(function (w) { return w.length; }).map(function (w) { return { id: id, words: w, norm: tokens(w.join(" ")) }; });
      gramGen++;
      LOG("grammar", id, grammars[id].length, "phrases");
    },
    free: function (id) { delete grammars[id]; gramGen++; },
    mic: function (state) {
      on = !!state; session++; queue = []; tries = 0; feeding = false;
      clearInterval(levelTimer);
      if (!on) { stopCapture(); return; } // in flight: finish() keeps the answer for HOLD_MS
      if (held) { // an answer to the same question arrived while the mic was off
        var h = held; held = null;
        if (h.gen === gramGen && Date.now() < h.until) decide(h.text);
      }
      if (perm === "granted") acquire();
      else if (lost) showPrompt("lost");
      levelTimer = setInterval(function () { push(117, meter()); }, 250);
    },
    poll: function (ptr, capacity, write) {
      var m = queue.shift();
      if (!m) return 0;
      var out = new Uint8Array(Math.min(capacity, 8 + m.data.length)), v = new DataView(out.buffer);
      v.setInt32(0, m.code, true); v.setInt32(4, out.length - 8, true); out.set(m.data.subarray(0, out.length - 8), 8);
      write(out, ptr);
      return out.length;
    },
    // ---- Test hooks (no transcript is ever returned or logged) ----
    // Play a WAV into the recognizer instead of the microphone: same VAD, upload and decision path.
    feed: function (url) {
      return fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (b) {
        unlockAudio();
        return ctx.decodeAudioData(b);
      }).then(function (buf) {
        if (!on) throw new Error("mic is off");
        feeding = true;
        if (stream) stream.getTracks().forEach(function (t) { t.onended = t.onmute = t.onunmute = null; t.stop(); });
        stream = null;
        if (source) try { source.disconnect(); } catch (e) {}
        source = ctx.createBufferSource(); source.buffer = buf; attach(source);
        calibrate();
        var mine = session;
        setTimeout(function () { if (on && mine === session) listening(); }, CALIB_MS);
        source.start();
        return buf.duration;
      });
    },
    last: function () { return lastDecision; },
    phrases: function (id) { return (grammars[id] || []).map(function (p) { return p.words.join(" "); }); },
    state: function () {
      return { perm: perm, lost: lost, on: on, capturing: !!(stream && stream.getTracks().some(function (t) { return t.readyState === "live"; })),
        inflight: !!inflight, held: !!held, failures: failures, ctx: ctx ? ctx.state : null, grammars: Object.keys(grammars), queued: queue.length,
        floor: +floor.toFixed(4), threshold: +threshold().toFixed(4) };
    },
    _test: {
      interrupt: function () { var t = stream && stream.getTracks()[0]; if (t && t.onended) t.onended(); return !!t; },
      phon: function (w) { return phon(w); }, wordSim: function (a, b) { return wordSim(a, b); }, tokens: function (s) { return tokens(s); },
      match: function (text) {
        var d = match(text);
        return { accept: d.accept, id: d.p ? d.p.id : null, emitted: d.p ? d.p.words.map(function (w) { return ALIAS[w] || w; }).join(" ") : null,
          score: d.score, margin: d.margin, scores: d.scores, reason: d.reason };
      }
    }
  };
})();
