# Native web port of CarBou: plan, effort, risks

## Verdict

**A native port is feasible, and the data side carries little risk.** Every data format
is now understood well enough to use, and the TypeScript parsers read every file
(923 of 923).

The world renders in three.js at 60 fps in Chromium and in WebKit, the engine of Safari
on iPad. The scene has 5 000 to 11 000 triangles: two orders of magnitude below what an
iPad handles. The car drives with the original physics, decoded from the binary. The
scripts are plain text. The sounds decode with a 256-entry table taken from the EXE. The
VMD videos decode with ffmpeg or ScummVM.

**The real work is reimplementing the C++ game logic.** It is hard-coded in
`CARBOU.EXE`:
- the road events per zone
- the traffic-light, stop, roundabout and speed checks
- fuel and breakdowns
- the race manager
- the cockpit and map screens

Its *mechanisms* are clear: the event table is extracted, the voices are transcribed,
and the functions are named by their strings. But each behaviour needs reading the
decompiled code (`re/out/carbou.c`) function by function.

## What the spike shows

| Item | State | Proof |
|---|---|---|
| DDD parser: meshes, materials, sprites, frames | done; the hierarchy section is kept raw | `src/formats/ddd.ts`, all 49 files; screenshots 01–07 |
| BMP: 1/4/8 bit, RLE8, 24 bit, colour key at index 0 | done | all 427 BMPs (281 + 19 + 19 + 107 + COND3D) |
| PTH / DPH / QAD / VRT / NFA / INI | done | the overlay matches the 3D roads and circuit: `screenshots/02-overview-paths.png` |
| SMA / POF script parser, to a tree of actors and sequences | done; there is no interpreter yet | 25 scripts, 1 229 sequences in the SMA files |
| S8B decoder ("MC" companded PCM) and the TAC lip-sync parser | done | 281 sounds, 21 minutes; 175 voices transcribed |
| VMD | ffmpeg decodes them (`vmdvideo`); there is no TS decoder yet | `screenshots/vmd-*.png` |
| Zone map (`PLANVIEW.BMP`) and the VIEWZON culling | done in the viewer | `screenshots/09-drive-zone.png`, `?viewzones` |
| Zone event table | extracted to JSON from the decompiled code | `re/zone_table.py`, `re/out/zone_events.json` |
| Car physics (`AccelWheel`) | ported line by line | `src/engine/car.ts` |
| Ground following | raycast on `ROUTE.DDD` (the original walks `ROAD.NFA`) | Drive mode |
| Touch | OrbitControls (one finger orbits, two fingers pinch and pan); 4 on-screen driving pads | Orbit and Drive modes |
| WebKit at iPad size (1180×820) | 58–60 fps on a Mac with WebKit; **no real iPad tested yet** | `screenshots/06-webkit-ipad-chateau.png` |

## Plan and effort

The estimate assumes one experienced TypeScript and 3D developer, with the decompilation
available. "d" = developer-days. The range runs from "good enough for the kids" to
"faithful".

| # | Work package | Content | Effort |
|---|---|---|---|
| 1 | Asset pipeline | Keep runtime parsing for DDD, BMP, text and S8B (fast, small). Convert the 237 VMDs offline with ffmpeg into PNG sprite sheets or WebM, plus a JSON index. Or port the Coktel 8-bit codecs from ScummVM to TS (≈600 lines) and keep the original files at runtime | 2–4 d |
| 2 | Rendering fidelity | material flags (`0x12` chrome or wheels); D3DRM-like lighting; sky and mountains (`Ciel.vmd`, `Montagn.vmd`, `pl-ciel`); VMD-animated textures at 12 fps; the sprite orientation mode; the hierarchy section; the holes in the ground (light-blue areas: missing water or sea planes, or an unknown flag); fog and clip distance; detail levels X/S/L by device | 4–7 d |
| 3 | Driving | Physics done. Still to do: the reverse state; road-edge bounce with the `Route65/85` quad corridors (`Bounce`: BumpBack, CrashSpeed); ground following through NFA; collisions with actors (POF radii); inside and outside cameras (`CamIn`/`CamOut`, the cockpit overlay); skid and engine sounds | 4–6 d |
| 4 | Script interpreter (SMA/POF) | actors, sequences, the 19 action types in use, stimuli, flags, Loop/ImmediateStart, LaunchStims/ResetStims, Goto paths, PlayVMD on textures, 3D sounds; all 25 scripts | 5–8 d |
| 5 | Road and world logic (C++ to port) | the zone table (extracted) with its In/Out panel functions; traffic lights (red-light detection), stops (stopped and clear), roundabout direction test, speed checks, the module zones that end the game; fuel, breakdowns, puncture, pump and tow sequences; animal crossings; idle and advice lines with lip-sync; levels; ghost-world transitions and events (`CF-EVT*`, storm). Read ≈80 decompiled functions | 10–18 d |
| 6 | Circuit race | presentation, start lights, 3 AI cars on the 21 racing lines with line choice and bumps, speed per level, laps and ranking, mini-map, podium, photo, song, replay | 5–8 d |
| 7 | 2D interface and touch | cockpit (wheel, radio, computer with mouth, fuel gauge, horn, map, help, view, door); map screen with level choice and help hotspots; yes/no box; help mode. Then make it touch-first: large pads or tilt steering, tap targets ≥ 44 pt. The original positions of the 2D elements are in code, not in data | 5–8 d |
| 8 | Audio | WebAudio mixer with `VOLUMES.INI`, 3D distance attenuation, engine pitch, radio stations, mouth sync from TAC; unlock audio on the first tap (iOS) | 2–3 d |
| 9 | ScummVM bridge | find the gob opcode that launches `Conduite\carbou.exe` (not implemented in ScummVM; see Risks); patch it to: read `TEMP\CARBOU.PHO [DEV]` from the ScummVM file system, pause, open CarBou in the page, wait for the result, write `[Conduite]`, resume. Test the full loop (garage → drive → module) with the existing Playwright driver | 3–6 d |
| 10 | iPad performance and QA | real-device profiling (texture memory, draw calls: merge static meshes per material), Safari quirks, full-screen and PWA, a play-test with the kids | 4–6 d |
| | **Total** | | **44–74 d**, ≈ 2–3.5 months part-time-equivalent of focused work |

### A smaller first version (≈ 20–25 d)

Packages 1, 3, 8 and 9 in full, plus:
- a script interpreter limited to `PlayVMD`, flags, `Wait` and the horn stimulus
- the zone table with the direction announcements and the module exits
- traffic lights and stops
- a simplified race, with 3 AI cars on fixed lines and laps
- a minimal touch cockpit: pads, horn, map, quit

The kids can then drive from place to place with Adibou's voice guiding them, and come
back into Adibou in ScummVM.

## Main risks

1. **Game logic in C++ (high effort, medium risk).** About 80 functions to read in the
   decompilation: panel functions, red-light and stop checks, roundabout, race manager,
   cockpit. Behaviour can be inferred from the voices, which makes small differences
   acceptable. But exact timings, thresholds and 2D layouts need care. *Mitigation:* the
   decompilation is complete (2 MB of C) and has many debug strings. A Boxedwine run, if
   the other agent gets one, could serve as a reference video.
2. **The launch hook in ScummVM (medium risk).** The gob scripts launch
   `Conduite\carbou.exe`, but ScummVM's gob engine has no "execute program" opcode: the
   call is probably a stub or an unknown opcode. Finding the opcode is mechanical: log
   unknown opcodes and drive to the car with Playwright. The real risk is *wait
   semantics*: the script may expect the process to block, or poll a file. *Mitigation:*
   pause the engine's main loop in the opcode until JS resolves (Asyncify is available
   in the Emscripten build, or busy-wait on a flag).
3. **iPad memory and performance (low risk).** The geometry is tiny. The textures are
   small: 281 images at 32–128 px. The VMD sprite sheets would add 20–40 MB of RGBA in
   memory, so stream them per zone (the original uses `Distance` and FullCache).
   *Mitigation:* convert the VMDs to compressed sheets and decode them on demand.
4. **Fidelity details (low to medium risk).** Unknowns:
   - the exact Direct3D Retained Mode lighting and shading flags (`0x12`)
   - the orientation of `VxSprite3D`
   - the holes in the ground in the renders
   - the meaning of `BOUZY.DOD`
   - the TAC shape-to-image order
   - the `Lieu` numbering
   Each one is small, but all of them show on screen.
5. **Touch controls for small children (UX risk, not technical).** The original is
   keyboard and mouse. Steering with pads at 61°/s with no speed dependence is easy. Tilt
   steering may or may not suit the kids. *Mitigation:* play-test early.

## What would make it fail

- Trying to reproduce the C++ logic exactly rather than *by behaviour*. The effort would
  double, with little visible gain for the kids.
- No working hook between ScummVM and the page. Without it, CarBou can still run on its
  own, launched from the page with a profile file, but the "drive to a place, then the
  activity opens" loop is lost.
- Scope creep: the race, the ghost world and help mode are each a small game in itself.
  Ship the free-roam first version first.

## Compared with Boxedwine

`VX3D.DLL` imports `d3drm.dll` (Direct3D Retained Mode, `Direct3DRMCreate`) and
`ddraw.dll`. Running it in Boxedwine needs all of these, on WebAssembly, on an iPad:
- x86 emulation
- Wine's d3drm, which is incomplete
- DirectDraw
- Direct3D through Wine's OpenGL path
- DirectSound

That path gives exact behaviour for little code, but a high risk on performance and on
d3drm completeness. The native port costs more effort, but it runs at 60 fps with good
touch support. The two paths help each other: a working Boxedwine run is the best
reference to check the native port against.
