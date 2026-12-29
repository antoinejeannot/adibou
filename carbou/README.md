# CarBou native port: feasibility spike

This is a private port, for the family's own copy of *Adibou 2: Nature et Sciences*.
Do not publish the game data, the decoded audio or the screenshots.

The game data is read **in place**, read-only, from
`../adibou-web/gamedata/adibou2/sciences/APPLI_05/CONDUITE`. Set `CARBOU_DATA` to use
another folder.

| Path | What |
|---|---|
| `FORMATS.md` | every data format, with evidence and a confidence level |
| `GAMEPLAY.md` | what the game does, the controls, the physics, the race, the Adibou ↔ CarBou contract |
| `ESTIMATE.md` | the plan, the effort, the risks, and a comparison with Boxedwine |
| `src/formats/` | TS parsers: `ddd.ts`, `bmp.ts`, `text.ts` (INI/PTH/DPH/VRT/QAD/NFA), `sma.ts` (SMA/POF), `sound.ts` (S8B/TAC) |
| `src/engine/` | `scene.ts` (DDD to three.js), `car.ts` (the original AccelWheel physics) |
| `src/viewer/main.ts`, `index.html` | the WebGL viewer |
| `tools/parse-all.ts` | parses all 923 data files: `npx tsx tools/parse-all.ts` |
| `tools/shot.mjs` | Playwright screenshots (Chromium or WebKit) |
| `screenshots/` | renders and decoded assets |
| `re/` | reverse-engineering aids: `ddd.py`, `s8b_mc.py`, `zone_table.py`, `r2.sh`, Ghidra scripts; `re/out/carbou.c` = the full decompilation |
| `samples/` | decoded WAVs and `transcripts.tsv` (175 voice lines, transcribed locally) |

## Run

```sh
npm install
npm run dev            # http://127.0.0.1:8737/game.html
```

Use `/game.html` to play. The 3D view uses 640×480 pixels by default.
Use the **HD** button or open `/game.html?scale=2` for 1280×960 pixels. The cockpit stays at 640×480.
The following options apply to the model viewer at `/`.

| Option | Effect |
|---|---|
| `?module=Circuit` | start place: Envi, Ville, Chateau, Espace, Labo, Ferme, Garage or Circuit |
| `&detail=s` | detail level: x, s or l |
| `&paths` | show the PTH racing lines and the QAD road quads |
| `&route` | show `ROUTE.DDD` |
| `&viewzones` | apply the VIEWZON culling |
| `&drive` | start in Drive mode |
| `&colour=ff4040` | body colour of the car |
| `&nofog` | turn the fog off |
| `&cam=x,y,z,tx,ty,tz` | fixed camera, in DDD coordinates |

**Controls:**
- **Orbit** mode: mouse, or one finger to orbit and two fingers to pinch and pan.
- **Fly** mode: WASD and Q/E keys, and drag to look.
- **Drive** mode: the arrow keys, or the four on-screen pads.

## Driving simulation

The original uses the elapsed time per frame (`FUN_00428230`). Wheel boost and wall
slide depend on that interval. Fuel use rounds toward zero on every update.
The port deliberately uses a fixed 66 ms tick (`dt = 1`) to keep steering and fuel
use consistent across displays. The renderer interpolates position and heading.
The game's heading is `atan2(x, z)`. Negate `InHeading` and VxMoveable yaw to get
this heading. After the Z reflection for three.js, increasing it turns right on screen.

The initial analysis used radare2, Ghidra and hexdumps. The reference tests run
the original game only inside Boxedwine.

## Milestone 2a tests and replay

Install the Playwright WebKit browser with `npx playwright install webkit`. Run these commands from the project root:

```sh
npm run build
npm test
node tools/replay-native.mjs windshield-envi
node tools/replay-native.mjs tunnel
```

These commands use local game data and saved guest references. They do not need a live Boxedwine guest.
The numeric tests read the Envi traces in `.m1b/instrument/` and the tunnel trace in `.m2a/guest/run-zXT4Y7/trace.json`.
The windshield checks use these guest captures:

| Replay | Guest captures |
|---|---|
| Envi idle | `screenshots/oracle-envi-2026-12-26T09-11-16.055Z/boxedwine-start.png` |
| Envi wall | `.m2a/guest/run-mFxr9O/`. Frame 102 is pre-dialog. This fixture has no dialog PNG. |
| Envi straight | `.m2a/guest/run-nGPUK3/` |
| Tunnel | `.m2a/guest/run-wziHn6/` |

The windshield checks match `present-*.png` to successful `BackToFront` returns.
The replay renders the native snapshot 65.99 ms after each matched 66 ms tick, without advancing the simulation.
For a guest dialog PNG, the replay draws the dialog after the Door tap at the same pose.
The report records the guest frame, native capture phase, and any actor flags.
The checks keep the same limits for every frame. They save the PNGs and `trace.json` in `.m2a/native/` even on failure.
The historical audits in `.m2a/native/windshield-historical-*/` are separate from these checks.

The native replay advances the clock by 66 ms per tick. Keep the idle ticks before the first accelerator input.
The first idle tick moves the car down to the road and adds 0.70 to the distance.
For a different tunnel reference, use `node tools/replay-native.mjs tunnel <trace.json>`.
The trace must start at Ferme (`Lieu=1`) and contain consecutive 66 ms driving ticks through entry, fade and exit.

For the other driving checks and the smoke test, start the data server with `npm run dev`. Then run:

```sh
node tools/drive-proof.mjs
node tools/replay-native.mjs
node .m1/smoke.mjs m2a-resident
```

### WebKit performance

The benchmark serves its own data on `127.0.0.1:8744`. It uses a 1024×768 viewport at DPR 2.
It checks the fixed 640×480 WebGL buffer by default, or 1280×960 with `PERF_SCALE=2`.
It measures the Envi turn and wall contact across three drives and returns.
The benchmark reports CPU milliseconds per rendered frame for the WebContent and GPU processes.
It reports the peak sampled GPU physical footprint across seven samples: the settled start, three drive ends, and three settled returns.

```sh
node tools/perf-webkit.mjs
PERF_SCALE=2 node tools/perf-webkit.mjs
PERF_ONE_TICK=1 node tools/perf-webkit.mjs
PERF_EVICTION=1 node tools/perf-webkit.mjs .m2a/perf/eviction-dist
```

The default expects textures to stay resident after upload. `PERF_EVICTION=1` selects the old benchmark for the 2048×1536 eviction build.
The one-tick run checks that each rendered frame contains one 66 ms tick. It uses macOS `ps` for process CPU time.
Both modes report mipmap bytes and macOS physical footprint for WebContent and GPU.

### Refresh the guest references

The private Boxedwine test build controls the `timeGetTime` return at the AccelWheel
and AGROUND call sites. It leaves Wine's scheduler and dialog timers running.
Compare distance, fuel, exit flags and voice triggers by tick. `Temps` includes
elapsed time outside the simulation. S8B opens can include preloads.

To repeat the reference runs, start the private Boxedwine server on port 8769.
Use the local SDK and checkout described in `../adibou-carbou/README.md`.

```sh
cd .m1b/instrument
bash build.sh
node verify.cjs exact30
node verify.cjs wall
node verify.cjs straight
node verify.cjs cancel
```

For the milestone 2a Ferme reference, use the private build in `.m2a/guest/` and local Google Chrome for Playwright.
From the project root, run:

```sh
bash .m2a/guest/build.sh
node .m2a/guest/replay.cjs clean-fuel66.json
```

Use the new run's `trace.json` with the tunnel replay. Keep the PNGs in the same run directory.
