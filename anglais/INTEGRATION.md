# Integration: Anglais click mode + speech recognition

Base: scummvm with adibou-web 0001–0013. Each patch applies with `git apply`, in order.

## 1. ScummVM patches (`patches/`)

| Patch | + / − | What |
|---|---|---|
| 0100-gob-anglais-click-mode-and-0xce-params | +13 / −0 | `0x0C` writes VAR(17)=1 (Mac "click and record") only for Anglais: Adibou 2, BA_LIB.TOT present, called from INTRO_AP.TOT or BA_*.TOT. Other callers keep VAR(17) untouched (upstream behaviour). `0xCE` reads its 4th parameter. Stands alone: Anglais in click mode. |
| 0101-gob-anglais-recvoc-speech-recognition | +229 / −27 | `recvoc.{h,cpp}` (queue + EM_JS bridge to `globalThis.recvoc`), the 11 opcodes. `0x0C` asks JS (`machine(false)`); `0xDC` asks again, strictly (`machine(true)`). Without Emscripten or recvoc.js: click mode. |
| 0102-gob-anglais-video-object-over-256-frames | +11 / −0 | Anglais only (Adibou 2 + BA_LIBMO.TOT): a hub video of 257–511 frames ends on `frameCount & 0xFF`, which is what GestionRegle waits for. From 512 frames it ends on 255; the script cannot count past 510 with any byte (no Anglais hub video is that long: the longest is O0MUUX01, 332). |
| 0103-gob-dbase-seek-with-trailing-space | +10 / −0 | dBase SEEK semantics for a query that ends with a space: compare with the padded key (`"Son "` finds `"Son"`, not `"Sonata"`). The Lexique appends that space to every recognized word. Queries without a trailing space are unchanged, and such a query could never match before. |

Engine total: +263 / −27.

## 2. Web app

| File | + / − | What |
|---|---|---|
| `config/recvoc.js` (new) | 530 | Permission overlay, capture only while the game listens, VAD, `/__stt`, matcher, queue. |
| `diffs/server.py.diff` | +74 / −3 | `/__stt` proxy, hardened: upstream http on 127.0.0.1 or ::1 only (checked at start), no proxy env, no redirects, upload ≤ 512 KB read in ≤ 10 s, upstream ≤ 8 s, reply ≤ 64 KB re-encoded as `{"text"}` only, 2 requests at once (else 503), nothing logged but the error type. Also `.lower()` on the no-cache suffixes (REC.INI was cached as immutable). |
| `diffs/head-inject.html.diff`, `diffs/package.sh.diff` | +1, +1 | load and ship recvoc.js |
| `diffs/driver.mjs.diff` | +4 | test tooling only |

Data step: serve `config/anglais-REC.INI` instead of `anglais/INSTALL1/APPLI_06/REC.INI`
(`SonTropFaible=-1`, `SonTropFort=0`), then rerun `package.sh`.

## Behaviour (recvoc.js)

- **Permission.** The first `0x0C` of Anglais checks `navigator.permissions`. If granted, nothing
  shows. If denied, click mode. Otherwise a full-screen button "🎤 Adibou veut t'entendre !"
  appears, with "Jouer sans micro". The tap calls getUserMedia and unlocks the AudioContext (iOS).
  The overlay blocks the game until it is answered, so the answer exists before any activity
  connects (`0xDC`).
- **Capture only while the game's mic is on.** The tracks are acquired at 104 and stopped at 103,
  on `pagehide` and on hidden visibility (which also aborts the upload in flight).
- **Interruptions.** Track `ended` → partial audio dropped → re-acquired. `mute` / AudioContext not
  running → partial audio dropped; a tap resumes. Device busy → "Touche pour rallumer le micro"
  button. Revoked or refused → click mode from the next activity (`0xDC`).
- **Listening.** 300 ms room calibration per turn. Adaptive noise floor (fast down, slow up even
  above the threshold), speech = 3× floor. One request in flight at a time, 6 s max per segment,
  6 s deadline per request. While an answer is on its way the level meter stays ≥ 2, so the game's
  reminder does not close the mic. An answer that arrives after mic-off is kept 8 s and delivered at
  the next mic-on if no grammar changed (same question). 2 service failures in a row → click mode
  from the next activity.
- **Decision.** Repeats collapsed. Accents through a sound key ("ze mozeur" = "the mother").
  Every content word must be heard. Negation must agree. Margin 0.12 over the best phrase with
  other content in another grammar (the vocabulary grammar counts). Real per-word scores (the
  script drops < −5). No Whisper prompt. Known silence outputs ("you", "Thank you.", …) rejected.
  Lexique alias `LochNess` → `Lochness` (the only grammar entry without its exact DB key).
- **Privacy.** Logs carry the decision (grammar, score, margin, latency), never the transcript.

## Disputed or changed from the review

- **Finding 1, where to fix the delimiter.** I fixed it in dBase (0103), not by stripping it at
  the Lexique lookup. The space is the script reproducing dBase SEEK on the padded `CONTENU` key
  (index KEY2). A query ending in a space could never match in ScummVM, so nothing that works
  changes. The workshop's strstr on the same string keeps its delimiter.
- **Finding 4, "one request per listening turn".** Implemented as one request in flight, with at
  most 3 per turn. The Lexique keeps its mic open across words and ignores 15, so a strict single
  request would deafen it after one noise.
- **Finding 7, 512+ frames.** Ends on 255, not on a wrapped value. Completion is impossible in the
  script itself (see the model test).

## Not proven

- Interruption → re-acquire failure → click mode at the next activity: code only. Chrome showed the
  recovery, not the failure.
- Finding 4 in Chrome (noise floor, deadline, held answer, service-failure fallback): implemented,
  not run (audio-quality testing was out of scope).
- Regression on the Environment, Lire and Sciences CDs by touch: not run. The 0x0C and 0102
  changes are now scoped to Anglais, and 0103 only changes queries that could never match before.
- Real iOS device, real child voice: not tested.
