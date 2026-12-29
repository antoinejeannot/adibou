# Adibou 2 — Initiation à l'anglais: the speech recognizer, and why the island map ignores taps

Scope: the French Anglais application CD (Coktel Vision, 1999, application 06). Its scripts are GOB v7 and run inside the
Adibou 2 environment. Every fact below comes from the disc's scripts, disassembled here, or from the ScummVM sources.
Offsets are script byte offsets in the `.TOT` file, as degob prints them (`dis/<TOT>.txt`).

## 0. Short answers

1. **The interface is a set of draw opcodes. It is not a DLL call.** These opcodes are stubs in ScummVM: `0xDC` connect,
   `0xDD` disconnect, `0xDE` load grammar, `0xDF` free grammar, `0xE0` mic on, `0xE1` mic off, `0xE2` poll the next message,
   `0xCE` read the message payload, `0xCC` free the message, `0xE3` flush the queue, `0xE4` discard the audio. All the
   calls go through one library, `BA_LIB.TOT` (functions `lib RV*`). The script expects an **asynchronous message queue**.
   A message has a code and a payload. A recognition is code **175**. Its payload is a list of (word, grammar-name, score)
   records. The script uses the **word strings** and the **grammar name**. It does not use an index. Code 117 is the audio
   level. The "too quiet" and "too loud" conditions come from the script's own timer and from code 16.
2. **Vocabularies** are the 384 BNF files in `INSTALL2/Gram` (full list in `VOCAB.md`). The game checks an answer in three ways:
   - In the Atelier, it runs `strstr(phrase, keyword)`. The keyword comes from `ATELIER.DBF`.
   - In exercise 6, it uses the name of the grammar that matched: `JUSTE`, `ELOIGNE` or `COMMUN`.
   - In the Lexique game, the phrase is a database key.
3. **The island map does not use the recognizer at all.** `BA_MODUL.TOT` makes no RV call. No recognizer stub warning
   appears in any of the proof logs. The screenshot of the map that "ignores taps" shows the first-visit **help mode**
   ("?" cursor, all 7 icons). In this mode, a tap on a place only plays a help voice, by design. Only a *click* on the door
   icon leaves help mode. Separately, the speech flag `var32_16384` ("Machine") is undefined under ScummVM (§3.2).
4. **Design:** implement the 11 opcodes as a non-blocking queue that JS fills: getUserMedia, an energy VAD,
   `POST /__stt`, then a fuzzy match against the loaded BNF expansions. No Asyncify is needed, because the scripts poll.
   Always answer mic-on/off at once (104/103), and emit 13 ("listening") so that the timers of the exercises run. Then
   silence ends as a "wrong answer" or as "next try", which the scripts already handle.
5. **No voice needed:** exercises 1–5 of the 5 places (25 exercises) and the Lexique browser. Voice is needed for exercise 6
   of each place, the Atelier (workshop) and the Lexique game. The scripts also have a complete **Mac mode**
   (`var32_16384 = 1`) in which every voice step becomes "click and record". In Mac mode an answer is always correct.

## 1. Method and artefacts (all in `adibou-re/`)

| Artefact | What |
|---|---|
| `unstk.py` | STK/ITK unpacker (format of `engines/gob/dataio.cpp`). `INTRO_AP.STK` → `intro_ap/` (50 TOT, 4 EXT). |
| `scummvm-tools/degob` + `degob-adibou-anglais.patch` | degob with 3 local fixes: unknown gob opcodes are printed with their parameters, unknown gob opcodes no longer desync, and **`0xCE` takes 4 var-index parameters** (upstream degob and ScummVM both have 3, which is wrong). |
| `dis/*.txt` | disassembly of every TOT (UTF-8). `BA_LIB.txt` now decodes cleanly to the end. Before the `0xCE` fix it stopped with "No such opcodeFunc 2.9". |
| `bnf.py` | parses and expands the RecVoc BNF grammars. `VOCAB.md` = the table of all 384 grammars (role, number of phrases, terminal words). |
| `dbf.py` | dBase reader (`ATELIER.DBF`, `COMMUN.DBF`, …). |
| `scummvm-master/` | shallow clone of ScummVM master (sparse checkout of `engines/gob`), commit `0ad9a7e`. The Anglais stubs are byte-identical to `adibou-web/scummvm`. |

No Windows binary was run. `REC.INI` names the engine: `Smapi.dll` and `VTBNFC31.DLL` are IBM ViaVoice (SMAPI) components,
and `RECVOC50/` holds the ViaVoice en_US models.

## 2. The recognizer interface

### 2.1 The `BA_LIB.TOT` wrapper. All application TOTs call these functions through `o7_callFunction("BA_LIB", "lib RV…")`

| Function (offset) | Opcodes | Behaviour |
|---|---|---|
| `RVConnecter` @43366 | `gob_5101()`, then `0xDC("IBM", &cfg)` | Reads `<ME>APPLI_06\REC.INI [MOTEUR]` into a struct at `var8_50916` (layout below), then calls `0xDC`. If `VAR(27)` (= `var32_108`) is 1, it sets `var32_50904 \|= 1`. Otherwise, if `var32_16384==0` (PC), it retries with user `family22` and then calls **`RVInitError`**. |
| `RVDeconnecter` @43857 | `0xDD("IBM")` | Clears bit 1. |
| `RVChargeGrammaire` @43907 | `0xDE(id, "<ME>APPLI_06\GRAM\"+file)` | Only when `var32_16384==0`. On `VAR(27)==1`: `var32_50908++` (grammar count), `var32_50904 \|= 2`. Before the call, `var8_6684` = grammar ID and `var8_6764` = file name. |
| `RVLibereGrammaire` @44026 | `0xDF(id)` | Decrements the count and clears bit 2 when the count reaches 0. |
| `RVOuvrirMicro` @44111 | `0xE0()` | PC: on `VAR(27)==1` sets bit 4, then **loops `keyFunc(-1); RVEtatMicro` until `var32_2920 == 104`**. Then arms the silence timer: `var32_840 = REC.INI SonTropFaible*1000` (default 17 s, the disc has 22 s; ≤0 → -1 = off), `var32_844 = now`. Mac or other values: sets `var32_840 = 0` and the bit, and does not wait. |
| `RVFermerMicro` @44354 | `0xE1()` | Loops until `var32_2920 == 103`. |
| `RVEtatMicro` @45841 | `0xE2(h, x, code)`, `0xCC(h)` | Polls one message. Stores its code in `var32_2920`. Logs 103/104 and drops any other code as "NON TRAITE". |
| `RVBoucleQcm` @44521 | `0xE2`, `0xCE`, `0xCC` | **The per-frame poll** that the activity loops call. Returns at once if `var32_16384 != 0`. Full logic in §2.3. |
| `RVVideMessages` @44515 / `DiscardData` @46097 | `0xE3()` / `0xE4()` | Flushes the queue / discards the audio. |
| `RVSpeechTooHigh` @46103 | — | Counts loud events (level ≥ 9 or code 16). After 8 events, if `REC.INI SonTropFort != 0`, it returns 151 ("too loud"). |
| `LancePBSon` @46389 | — | Shows "son trop faible" (153) or "son trop fort" (152), closes the mic, then runs **`BA_PBSON.TOT`** (the "test et réglage du micro" tool), then reopens the mic and rearms the timer. |
| `RVInitError` @46965 | — | A full-screen message from `COMMUN.DBF [RECVOC/INIT]`: *"La reconnaissance vocale ne fonctionne pas ! Il vous faut réinstaller votre application ; pour cela, cliquez OUI…"*. **OUI writes `APPLIS\appli_06.ini [appli] installed=0`**, which marks the app as not installed. Our `0xDC` must never fail. |

The connect struct that `0xDC` receives (`#50916#` is the variable offset): `char user[20]` @50916 (`family22`),
`int32 threshold` @50936 (3), `performance` @50940 (0), `saveAudio` @50944 (1), `reduceCPU` @50948 (0), `micro` @50952 (54 %),
`char audioFile[80]` @50956 (`<ME>save.ooo`), `char dllPath[80]` @51036 (`<ME>appli_06`). With `SaveAudio=1`, the engine
saves the last utterance to `save.ooo`. Exercises 1–5 play it back with `gob_5100("save.ooo", "N10?.VMD")`, which is
"listen to what you said" with Adibou lip-sync (for example `BA_BAS10` @11359). In Mac mode they play `RVSAXX99` instead.

State bits in `var32_50904`: 1 = connected, 2 = grammar(s) loaded, 4 = mic on. **Exercise 6 runs only if
`var32_50904 == 1` (exactly) or Mac mode** (`BA_MAI60` @136, same in the 5 places). The Atelier needs `(var32_50904 & 1)` or Mac
(`BA_ATELI` @775). The Lexique game needs `var32_50904 == 1` (`BA_LEXIC` @12161). If the test fails, the activity
silently returns.

### 2.2 Opcode semantics, deduced from every call site

`VAR(27)` (`var32_108`) is the success flag. The script tests it after `0xDC`, `0xDD`, `0xDE`, `0xDF`, `0xE0` and `0xE1`.

| Op | Parameters (script order) | Must do |
|---|---|---|
| `0xDC` | expr `"IBM"`, varIndex → config struct | Connect. Write `VAR(27)=1`. |
| `0xDD` | expr `"IBM"` | Disconnect. `VAR(27)=1`. |
| `0xDE` | expr grammarId, expr path | Load the BNF. **The path is `<ME>APPLI_06\GRAM\<file>`, but the files are on the CD in `INSTALL2/Gram/`, in mixed case.** Resolve the file by base name, ignoring case. `VAR(27)=1`. |
| `0xDF` | expr grammarId | Unload. `VAR(27)=1`. |
| `0xE0` | — | Start listening. Queue message **104** first. `VAR(27)=1`. |
| `0xE1` | — | Stop listening. Queue **103**, then drop all later recognition results. `VAR(27)=1`. |
| `0xE2` | varIndex `hOut`, varIndex `xOut`, varIndex `codeOut` | Dequeue: `hOut` = handle (0 = queue empty), `codeOut` = code. The script ignores `xOut`; write the payload size there. |
| `0xCE` | varIndex `h`, varIndex `off`, varIndex `len`, varIndex `dst` | If `off == -1`: write the total payload size (int32) to `dst`. Otherwise copy `len` payload bytes from `off` to the variable memory at `dst` (`len==4` gives an int32, `len==1` gives a char, otherwise a string). |
| `0xCC` | varIndex `h` | Free the message. The same opcode also frees the text handles of `0xBA` (`BA_LIBBD` @5920). |
| `0xE3` | — | Flush the queue. |
| `0xE4` | — | Discard the captured audio. |

ScummVM bug: `Inter_v7::o7_draw0xCE` reads only 3 var indices (`adibou-web/scummvm/engines/gob/inter_v7.cpp:1548`; master
is identical). The 4th index would then run as opcodes. This is harmless today only because the stubbed `0xE2` never
returns a handle.

### 2.3 Message codes and the payload of a recognition (`RVBoucleQcm` @44521)

On a message: `var32_1164 = 150`, `var32_49736 = code`, then the vocal buffers are cleared (`RVRazgVocale`). Then:

| Code | Script handling |
|---|---|
| **175** (recognition) | Reads `size` with `0xCE(h,-1,…)`. Then, for each record, at most 20: `u32 lenA; char word[lenA]` → `var8_49820[i]` (25 bytes per slot) and appended with a trailing space to `var8_49740` (the phrase); `u32 lenB; char gram[lenB]` → `var8_50404[i]`; `i32 score` → `var32_50320[i]`. **If the mean score is < -5, the result is rejected** (`var32_1164=0`). Otherwise `var32_844 = now` (resets the silence timer). Strings include their NUL (the copy loops stop at 0). |
| 117 (audio level) | Reads 1 byte. The ASCII digit gives `var32_50400 = c-'0'` (the VU meter). **A level ≥ 9 counts as "too loud"** (8 such events → 151). A level > 1 resets the silence timer. |
| 16 | "Too loud" (`RVSpeechTooHigh`, `var32_49736=16`). The caller plays a "speak softer" voice and reopens the mic. |
| 12, 13, 14, 15, 101, 107 | Passed to the caller as 150 with `var32_49736 = code`. **13 starts the answer timer of exercise 6** (`BA_MAI60.GereRecVoc` @14781 → `StartTimer` @10676). **15** = not understood, which plays `RVMXNA04` and relaunches. |
| 103 / 104 | Mic off / on. Logged only. |
| other | Dropped. |

Silence timer: when no result has arrived and `now - var32_844 >= var32_840`, the poll returns 151 with `var32_840 = 153`.
That runs `LancePBSon` → "son trop faible" → `BA_PBSON`. This is the "too quiet" path. It runs only if `SonTropFaible > 0`.

### 2.4 Calibration ("réglage micro")

The game does not require a calibration first. `BA_PBSON.TOT` runs only on 151 ("too quiet" or "too loud"), from the
Atelier, exercise 6 and the Lexique game (`BA_ATELI` @8554, `BA_xx60` `TraiteBarre`, `BA_LEXIC` @12977). It needs
`gob_5104` (a mixer get/set, keys 11–14, 21–26, 112, 113; return code in `var32_51336`, value in `var32_51332`) and `gob_5103`
(test recording). ScummVM implements neither. The recommendation in §4.4 makes this screen unreachable.

## 3. The two flags that decide the mode

### 3.1 First-visit help mode (`var32_732`)

`BA_MODUL.BEGIN` @181–465 reads `GIE06_xx.pho [appli] NbrFoisApp`. If it is 0, the script sets `var32_732 = 1` (help
mode), sets the cursor to "cur Aide" (the "?" cursor), shows all icons (`"1111111"`) and plays the intro `WCXIT01X`
(PC) or `WCXIT99X` (Mac). It writes `NbrFoisApp+1` at once. ScummVM saves `DATA/GIE06_xx.pho`
(`save/saveload_v7.cpp`), so a second visit starts in normal mode (`WCXIT02X`).

### 3.2 PC/Mac flag `var32_16384` (`VAR(4096)`): undefined under ScummVM

`INTRO_AP.InitVarGlobales` @15813 (also `BA_LIB` @27236) reads `<ME>INIT\PROJET.PHO [General] Machine`, with -1 as the
default. On -1 it runs **draw opcode `0x0C`** and then reads **`VAR(17)`** (`var32_68`). There is no `PROJET.PHO`.
ScummVM's `o7_draw0x0C` (`inter_v7.cpp:182`) writes `VAR(11)=0`, and `VAR(17)` is whatever `Hotspots` last wrote there:
the id of the last hotspot entered, or its negative on leave (master `hotspots.cpp:558/591`). So `var32_16384` is usually neither
0 (PC) nor 1 (Mac). The scripts test `==0` for the PC paths, `==1` for the Mac paths and `!=0` to skip polling. With a
garbage value, no voice activity runs correctly: `RVBoucleQcm` returns at once, and exercise 6, the Atelier and the
Lexique game run or skip depending on the stale `VAR(27)`. **Fix: ship a `PROJET.PHO` with `[General] Machine=0`
(voice) or `1` (click mode).** `o7_getINIValue` strips the path and finds the file by base name, as it found `REC.INI`
in `proof/apps/console.log` line 657. The other fix is to make `0x0C` write `VAR(17)`.

## 4. Vocabularies and the mapping to correct/incorrect

All grammars: `VOCAB.md`. Three families:

**a) Atelier of exercises 1–5 of each place: grammar ID `MaGrammaire`, file `BA_<PLACE><n>A.BNF`** (25 files: places
BAS, CAB, MAI, OBS, VIL; for example `BA_MAI10` @7385 loads `BA_MAI1A.BNF`). Examples: MAI1 "*(go) (to the)
kitchen|bedroom|dining room|… (please)*", OBS2 animal sounds "*woof-woof, quack-quack, moo…*", VIL1 "*It's two/seven/…
o'clock*", OBS4 colours, VIL5 instruments. **Mapping:** `At_GereVocale` (`BA_MAI10` @7946, the same in every
exercise) builds, for each of the 3 pictures, `INFO_C4+" ;"+INFO_C2+";"+INFO_C3` from `TABLES/ATELIER.DBF`
(for example `kitchen ;M1_X02EX;M1AU02JX`). It cuts at `;`, which keeps the lowercase keyword *with a trailing space*
(`"kitchen "`), and runs `o1_strstr(var8_49740, keyword)`. A hit means the child named that picture. Mac mode sends
`1000+zone` instead (codes 1005–1007).

**b) Exercise 6 (`Interactivite=RV,RV,RV`, `APPLI.PHO [exo_16…56]`, `Timer=20000,20000,30000`)**. For each question it
loads 3 grammars (`BA_MAI60` @11769, @11995): **`JUSTE` = `M<m>A6_D<nn>.BNF`** (the exact model answer, for example
"*She's an astronaut*"), **`ELOIGNE` = `M<m>A6_C<nn>.BNF`** (accepted variants, for example "*it's a spaceman / my
airman…*") and **`COMMUN` = `M<m>A6_EXO.BNF`** (all the vocabulary of the module). There are 176 D/C pairs (M1 57,
M2 37, M3 30, M4 30, M5 22). **Mapping:** `GramInEChain` @12120 reads `var8_50404[0]`: JUSTE=1, ELOIGNE=2, MAUVAIS=3,
COMMUN=4, other=5. `TraiteReponse` @15192 counts **≤ 2 as correct** and anything else as wrong. A timeout (197) also
counts as wrong.

**c) Lexique game: ID `lexic`, file `LEXIC.BNF`** (289 headwords, capitalised as in the database). The phrase
`var8_49740` is the `LEXIC` key (`BA_LEXIC` @13694). The returned spelling must keep the BNF case.

Places and modules (`BA_MODUL`, `BA_ATELI.InfoExo` @1149): 1 = Cabane (`BA_CABAN`, C), 2 = Maison (`BA_MAISO`, M),
3 = Base (`BA_BASE`, N), 4 = Village (`BA_VILLA`, V), 5 = Observatoire (`BA_OBSER`, O). Exercise *k* of module *m* is
`BA_<PLACE>k0.TOT`.

## 5. Why the island map ignores taps

* **The map does not touch the recognizer.** `BA_MODUL.TOT` calls no `RV*` function and no recognizer opcode. In
  `INTRO_AP` → `BA_MODUL`, the only recognizer-related ops are `gob_5101` (install end) and the `gob_5104` mixer
  calls, which are skipped (`proof/apps/console.log` 635–656). **No `STUB: o7_draw0xDC…E4` warning appears in any proof log.**
* **The screen in `proof/apps/anglais-map-no-response.png` and `k1.png` is help mode** (§3.1): a "?" cursor and 7 icons.
  In help mode `TraiteTabZon` (`BA_MODUL` @1766–2136) only plays `WC?AI01X` and runs `Relache` for a place, then resets
  `var32_1164=0`. **No place opens in help mode**, even in the original game.
* **Help mode ends only through the door icon:** a move into the icon bar → 200 → `ICO_Gestion` (`BA_LIB` @13625, a nested
  `evaluate` over the icon table). Then a click on the door: the icon's leave function `sub_19977` requires
  `var32_64 == 1` (`VAR(16)` = a click, master `hotspots.cpp:2281`). Then `ICO_UserTraite` with `var32_852 == 256`
  (`BA_LIBST` @54876, case 255) runs `ExpliqueIco("WCXIC07X")`, sets icons `"1100011"`, the normal cursor and
  `var32_732 = 0`. The icon's enter function is `ICO_PlayIcon` (`BA_LIB` @14039, which plays the icon's VMD). In the
  proof, the door tap (21:43:57) brought no state change: k1 is still in help mode. The VMD warnings of that period recur every ~36 s
  (21:43:36, 44:12, 44:49, 45:25, 46:02). This is consistent with the 30 s idle relaunch (`NoAction` @752), so the
  `BA_MODUL` loop is alive and the door tap triggered no extra VMD. A single tap therefore produces at most the
  hover. It does not produce the click that `sub_19977` needs.
* **Where to look next. This is input handling, not voice.** The main `evaluate` of `BA_MODUL` @585: hotspot 0 =
  off-screen 1×1 key catcher; hotspot 1 = type 11 (`kTypeEnable2`, @0x2AD), which re-enables the `o2_addHotspot` zones of
  `InitChoixMod` @1393 (ids 1–5, 7, 20, 21, 255) with action block @0x2BC = `sub_1708_InMyZones` (`var32_1164 = VAR(16)`);
  hotspot 2 = type `0xC2` (window byte `0xA0`), full screen. Test: on a second visit (normal mode), tap a place. To leave
  help mode, tap the bar, wait for the icon animation, then tap the door again. If the help voice `WC?AI01X` never plays
  for a place tap, the hit test of the Enable2 zones is broken under touch (the area of patch 0009).
* Not the map, but in the same area: `0xA5`, `0xA6` and `0xBA` (drawing a database memo text, in `BA_LIBBD.AfficheTxt`
  @4940 and `BA_CAB40` @4365) are still unregistered in ScummVM and would desync. They seem to be reached only from
  debug code. `0xAB` (close database) is now registered in `adibou-web/scummvm` (in progress by the other agent).

## 6. Integration design (ScummVM wasm + local Whisper)

### 6.1 Principle

The scripts poll `0xE2` from their own loops (`keyFunc(-1)` each frame). So **nothing blocks**: the opcodes push and pull
on a queue, and JS fills it asynchronously. **No Asyncify and no `EM_ASYNC_JS`.** The game keeps animating, the VU
meter works and the child can always click the door. Native builds get a null backend that answers 104/103 and nothing
else, so they never hang either.

### 6.2 C++ surface (about 250 lines)

`engines/gob/recvoc.{h,cpp}` (new), and `inter_v7.cpp` + `inter.h` (replace the 11 stubs, fix `0xCE` to 4 parameters).

```cpp
class RecVoc {                       // one instance per Inter_v7
public:
  bool connect();                    // always true
  void disconnect();
  bool loadGrammar(const Common::String &id, const Common::String &path); // basename, case-insensitive via SearchMan; send text to JS
  void freeGrammar(const Common::String &id);
  void micOn();                      // _local.push({104}); js mic(1)
  void micOff();                     // _local.push({103}); js mic(0); _micOn=false (drops late results)
  void flush(); void discard();
  uint32 poll(int32 &code, int32 &size);   // _local first, then js poll(); returns handle (>0) or 0
  int32 size(uint32 h) const;
  int32 read(uint32 h, int32 off, int32 len, byte *dst) const;
  void release(uint32 h);
private:
  struct Msg { int32 code; Common::Array<byte> data; };
  Common::Queue<Msg> _local; Common::HashMap<uint32, Msg> _live; uint32 _next = 1; bool _micOn = false;
};

// inter_v7.cpp (readVarIndex returns a byte offset; write with WRITE_VARO_UINT32 / _variables->copyFrom, bounds-checked)
void Inter_v7::o7_draw0xDC() { evalString(); readVarIndex(); WRITE_VAR(27, _recvoc.connect() ? 1 : 0); }
void Inter_v7::o7_draw0xDD() { evalString(); _recvoc.disconnect(); WRITE_VAR(27, 1); }
void Inter_v7::o7_draw0xDE() { Common::String id = evalString(), p = evalString(); WRITE_VAR(27, _recvoc.loadGrammar(id, p)); }
void Inter_v7::o7_draw0xDF() { _recvoc.freeGrammar(evalString()); WRITE_VAR(27, 1); }
void Inter_v7::o7_draw0xE0() { _recvoc.micOn();  WRITE_VAR(27, 1); }
void Inter_v7::o7_draw0xE1() { _recvoc.micOff(); WRITE_VAR(27, 1); }
void Inter_v7::o7_draw0xE2() { uint16 h = readVarIndex(), x = readVarIndex(), c = readVarIndex();
  int32 code = 0, size = 0; uint32 handle = _recvoc.poll(code, size);
  WRITE_VARO_UINT32(h, handle); if (handle) { WRITE_VARO_UINT32(x, size); WRITE_VARO_UINT32(c, code); } }
void Inter_v7::o7_draw0xCE() { uint16 h = readVarIndex(), o = readVarIndex(), l = readVarIndex(), d = readVarIndex();
  int32 off = READ_VARO_UINT32(o);
  if (off == -1) WRITE_VARO_UINT32(d, _recvoc.size(READ_VARO_UINT32(h)));
  else { /* copy min(len, size-off) bytes to variables at d */ } }
void Inter_v7::o7_draw0xCC() { _recvoc.release(READ_VARO_UINT32(readVarIndex())); }
void Inter_v7::o7_draw0xE3() { _recvoc.flush(); }
void Inter_v7::o7_draw0xE4() { _recvoc.discard(); }
```

Emscripten bridge (synchronous `EM_JS`, exactly like `http-fs.cpp` uses `EM_ASYNC_JS`, minus the async part):
`recvoc_js_grammar(id, text)`, `recvoc_js_free(id)`, `recvoc_js_mic(on)`, `recvoc_js_poll()`. The last one returns a
`_malloc`'d block `[i32 code][i32 len][bytes]` or 0; C++ copies it and calls `free()`. Pass the BNF text as ASCII (the
accents are only in `;` comments).

Optional and small: `gob_5104` → `WRITE_VAR(12834, 0)` (mixer success); `gob_5100` → JS plays the last utterance (the
`save.ooo` feature); `gob_5101`, `gob_5103`, `gob_5008`, `gob_3002` and `gob_3003` stay no-ops.

### 6.3 JS side (`Module.recvoc`, injected with the page)

* **Grammars:** on `loadGrammar(id, text)`, expand the BNF (the same algorithm as `bnf.py`; worst case 9,552 phrases,
  `M1a6_exo`). Keep `{id, canonicalWords[], norm}` per phrase. Normalisation, applied to both sides: lowercase; `’`→`'`;
  expand `it's/she's/he's/that's/I'm/I'd/let's/don't/o'clock`; replace `-` with a space; digits → words ("8" → "eight");
  drop punctuation.
* **Mic:** on the first `mic(1)`, call `getUserMedia({audio:{channelCount:1, echoCancellation:true, noiseSuppression:true}})`
  and keep the stream. Read the RMS from an `AnalyserNode` every 50 ms.
  - Every 250 ms queue **117** with one ASCII digit **capped at '8'** ('9' counts as "too loud").
  - ~300 ms after `mic(1)`, queue **13**. This starts the answer timer of exercise 6 (20/20/30 s). Without 13 the
    question would wait for ever.
  - VAD: speech starts after 120 ms above the threshold (keep 300 ms of pre-roll). It ends after 800 ms of silence or 6 s
    at most. Then build a 16 kHz mono WAV and `POST /__stt` (multipart `file`, plus `response_format=json`,
    `temperature=0` and, if the whisper-server version accepts it, `language=en` and `prompt=<terminal words of the
    active grammars>`). Abort after 8 s. Queue 14 at speech end.
* **Match:** score every candidate phrase: word-level edit distance on the normalised tokens, plus a bonus when all the
  content words of the candidate appear in the transcript. Keep the best one. **On a tie, prefer `JUSTE` > `ELOIGNE` >
  others.** The same word can be in `JUSTE` and in `COMMUN`, and `COMMUN` means "wrong". If the score ≥ threshold (start
  at 0.75), queue **175** with, for each canonical word (≤ 20 words, ≤ 24 chars each, **BNF spelling and case**, quotes
  removed): `u32 len+1, word\0, u32 len+1, grammarId\0, i32 0`. Otherwise queue **15**.
* **After `mic(0)`**, drop the in-flight result (state check), as ViaVoice would.
* **Server:** `scripts/server.py` proxies `POST /__stt` → `http://127.0.0.1:8643/inference` (whisper.cpp `whisper-server`,
  an English model). The same origin avoids CORS.

### 6.4 No mic, silence, a child who does not speak

| Case | What happens (all of it already handled by the scripts) |
|---|---|
| Silence in exercise 6 | 13 starts the 20–30 s timer. On expiry → 197 → `EndRec` + `TraiteReponse` with no grammar → "wrong", then the normal next try / correction (`BA_MAI60.InMyQcm` @5516). |
| Silence in the Atelier | `BA_ATELI` @13409: over the allowed time, `GestionEssai` plays hints and leaves the Atelier after the 4th try (`var32_64=266`). |
| Not understood | 15 → "je n'ai pas compris", the mic reopens (`GereRecVoc` case 15). |
| Calibration screen | Make it unreachable: serve an `APPLI_06/REC.INI` with `SonTropFaible=-1` and `SonTropFort=0` (data only; `var32_840=-1` disables the 151 timer), and never send '9' or 16. |
| Mic denied or missing | Still queue 104/103/13, so nothing hangs: questions time out as "wrong" and the door stays usable. Store `voice=off` (localStorage). At the next app start, serve `Machine=1` (Mac mode). Note: `PROJET.PHO` is a static file, so a JS-dependent choice needs a 3-line `0x0C` hook that writes `VAR(17)` from `recvoc_js_machine()`. |
| Must never fail | `0xDC` returns 1 (or `RVInitError` offers to *uninstall*). `0xE0`/`0xE1` always queue 104/103 (or `RVOuvrirMicro` and `RVFermerMicro` spin for ever). |

Platform note: `getUserMedia` needs a secure context. Use `localhost`, or HTTPS on the tailnet (`tailscale serve`).
Plain HTTP to a tailnet IP gets no mic.

### 6.5 The fallback with no C++ voice code: Mac mode

`Machine=1` turns every voice step into a click, using code the scripts already contain:
- Atelier `ModeMicroMac` @9773: the child clicks a picture, "records" (`gob_5103`, 5–15 s or a click), and the answer
  is accepted as `1000+zone`.
- Exercise 6 `RecordMAC` @17522: records for `Timer` ms or until a click after 1 s, then `ReponseGood`, so it always
  counts as correct.
- The playback steps play `RVSAXX99`, `$$$.VMD` or `RVSAXX98`; a missing `$$$.VMD` only logs a warning.

This makes the whole CD playable today, without voice.

## 7. Activities that do not need the voice

| Need voice | No voice |
|---|---|
| Exercise 6 of each place (`BA_CAB60`, `BA_MAI60`, `BA_BAS60`, `BA_VIL60`, `BA_OBS60`) | Exercises 1–5 of each place, 25 in total: `DD` drag-and-drop, `CS`/`CM` single/multiple choice, `T`, `REOR` reorder, `MEMORY` (`APPLI.PHO`) |
| Atelier (workshop): map zone 21 → `BA_GATEL` → `BA_ATELI`, or the Atelier icon (259) inside an exercise | The island map, the place hubs, the score (`BA_SCORE`), quitting (`BA_QUITT`) |
| Lexique **game** (`JeuDuLexique`, `BA_LEXIC` @11945) | Lexique browsing (map zone 20) |
| "Listen to what you said" (`save.ooo`, `gob_5100`): optional | |

## 8. Other unimplemented items met on the way (by risk)

1. `0xCE` takes 4 parameters. ScummVM and degob both use 3 (§2.2).
2. `var32_16384` is undefined (§3.2).
3. Draw `0xA5`, `0xA6` and `0xBA` are unregistered: a desync if the text-display path runs (§5).
4. Gob opcodes, with their parameter count, and how they are used:
   - `5100(str,str)`: play back `save.ooo` with a lip-sync VMD.
   - `5101()`: after install and before connect.
   - `5103(var)`: start a recording; writing to the file `RECORDDMA` stops it.
   - `5104(var)`: mixer get/set through `var32_51328`..`51336`.
   - `5008()`, `3002()`, `3003()`: unknown, no-op safe.

   All of them are skipped safely by `Inter::executeOpcodeGob`, which skips `paramCount` words.
