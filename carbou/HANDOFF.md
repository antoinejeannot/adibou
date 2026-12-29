# Handoff: CarBou native MVP slice

Written by the spike agent, which becomes the reviewer. It can still read this folder but no longer edits `src/`.

Rules, unchanged:
- `adibou-web` is read-only.
- Never run the game binaries. Reading bytes from `CARBOU.EXE` as data is fine: the sound tables come from it.
- Vite runs on `127.0.0.1:8737`, and it can keep running.

Background reading: `FORMATS.md`, `GAMEPLAY.md` and `ESTIMATE.md` hold the reverse-engineering results. `ESTIMATE.md` is **not yet updated** for the MVP.

## Run and test

```sh
npm run dev                      # http://127.0.0.1:8737/game.html  (the game)   /index.html (the old viewer)
npx tsc --noEmit                 # passes at handoff time
npx tsx tools/parse-all.ts       # 923/923 data files parse (hierarchy layout now validated on every DDD)
node tools/game-shot.mjs out.png "debug" '[{"keys":"ArrowUp","ms":3000},{"eval":"carbou.state.log"}]' [chromium|webkit] [w] [h]
VIDEO=dir node tools/game-shot.mjs ...   # Playwright screen recording (.webm) of the run
```

**`game.html` URL parameters:**

| Parameter | Effect |
|---|---|
| `debug` | shows the HUD: fps, draw calls, textures, car position, quad, zone, fuel, last log lines |
| `pho=<url-encoded INI>` | the `[DEV]` input. Default: `Lieu=666` (Envi), `Essence=10000`, colour 4 |
| `detail=x\|s\|l` | the detail level |
| `noviewzones` | turns the VIEWZON culling off |

**Test hooks in `window.carbou`:**

| Hook | What it gives |
|---|---|
| `state` | fuel, distance, slot, `ask`, `exited`, and `log`, every event and voice with a timestamp |
| `car3`, `phys`, `corridor`, `events` | the car position, the physics, the road corridor, the event table; `events.current` is the zone |
| `lights` | the traffic-light script; `lights.flag('Feu02', 0)` |
| `teleport(x, z, headingDeg)` | moves the car |
| `answer(true\|false)` | answers the yes/no box |
| `exit()` | exits now |
| `keys`, `pads` | inject input |

On exit the page dispatches `window` event `carbou-exit` with `{conduite, pho}`. If it runs in an iframe it also posts the same message to the parent, same origin.

**Tools:**
- `tools/eval-shot.mjs`: the viewer, with a JS expression.
- `tools/coverage.ts`: a top-view check of ground coverage against `PLANINTER` roads. The output is a PPM; `NOHIER=1` gives the old behaviour.
- `re/zonemap.py`: the labelled zone map, run with `uv run --with pillow python -I re/zonemap.py <CONDUITE dir> out.png`.

## Where things are

| Path | What |
|---|---|
| `game.html`, `src/game/main.ts` | the game: 4:3 stage, fixed 66 ms tick (dt = 1, the AccelWheel nominal tick) with render interpolation, inside and outside camera, input, fuel, yes/no flow, exit |
| `src/game/road.ts` | `QuadCorridor`: port of the quad part of AGROUND (`Route85.vrt` + `Rcarbou.qad`, the wall slide) |
| `src/game/events.ts` | `ZoneEvents`, from `FUN_00420290`. For `PLANINTER.BMP`, multiply x and z by `0.0023496239446103573 × width` before truncation at `0x4215f9`. Add half the width to x and subtract z from half the height. |
| `src/game/script.ts` | the minimal SMA interpreter, used for `FEUX.SMA` (traffic lights: material colours and flags) |
| `src/game/audio.ts` | WebAudio S8B playback; voice channel with the TAC mouth; the iOS unlock |
| `src/game/cockpit.ts` | the 640×480 cockpit canvas: original BMPs, positions and click zones from the EXE |
| `src/game/pho.ts` | `CARBOU.PHO`: read `[DEV]`, format and write `[Conduite]`; the slot ↔ Lieu table |
| `src/formats/ddd.ts` | the hierarchy section, now decoded; `worldMatrices()` |
| `src/engine/scene.ts` | composes hierarchy matrices (see Bug 1); `allMaterials` by name |
| `re/out/carbou.c` | the full decompile (line numbers below) |
| `re/out/aground.c` | `FUN_00430680` |
| `re/out/zone_events.json` | the zone table extract. It misses zones 10 and 110–148: use `events.ts` as the reference |
| `re/fconst.sh ADDR LEN` | disassembles and decodes the float constants. Positions in the decompile are hidden behind `__ftol` |
| `re/dec.sh` | Ghidra decompile at an address |

## MVP items: state

1. **Keep the car on the road: partly done, not verified.**
   - `road.ts` ports the AGROUND quad test and the wall slide, and it is wired into `tick()`. It has not been driven or tested yet.
   - Not ported:
     - `FUN_00432bf0`: when the car crosses a cross-section (bit 1 or 4) with no quad behind it, the original looks for adjacent quads. We block instead.
     - `FUN_00432da0` and `FUN_00432e90`: the extra validation of the slide target.
   - Ground height is a raycast on `ROUTE.DDD`, not the NFA triangle walk; the result should be the same.
   - Leads:
     - `FUN_00430680` (AGROUND tick, in `re/out/aground.c`)
     - `FUN_00432ab0` (edge flags)
     - `FUN_004329a0` (inside test)
     - `FUN_00432920` (global search)
     - `FUN_00430230` (parameters 5.0, 0.05, 0.02, 0.9; called at carbou.c:12634)
     - The corridor objects are built at carbou.c:15960–15990: `this+0xd00` = Route85 (player), `+0xd04` = Route65 (AUTODRIVE).
   - **Check:** the slide uses `|move·edge| × 0.9 × dt`, and `dt` is the tick factor. That is why the game runs fixed 66 ms ticks: at 60 fps with a variable dt, the slide would be 4× too slow.
2. **Cockpit: done for display; partly done for interaction.** Screenshot: `screenshots/20-game-start.png`.
   - The picture follows the car colour.
   - Positions come from the EXE: eyes, mouth, help, door, camera, the wheel (±45° × wheel/MaxWheel) and the fuel gauge.
   - Wired: horn (also the Space key), radio, the camera toggle (outside view shows only the camera and door icons, as in `FUN_0040dcd0`), the door, and the yes/no box.
   - Not done: map (`Carte`), help mode (`Aide`), and the eyes click.
   - Touch pads are HTML `.pad` elements in the windshield's lower corners.
    - The inside camera uses an eye offset of 0.70 above the car position, from camera 0 in `FUN_004261f0` in `CARBOU.EXE`. The windshield replays in `README.md` compare it with the guest.
3. **Zone events and voices: implemented, not verified by driving.**
   - Implemented:
     - all announcement pairs
     - the stop (zones 21/22/82)
     - the 9 traffic lights (110–148, driven by `FEUX.SMA`)
     - the roundabout (89–98)
     - no fuel use in zone 100
     - the module zones 10–17
     - the start line `KADIT01` or `KADIT02..09` (`FUN_0041d880`)
   - TAC mouth order confirmed: `FUN_0041f260` loads OrdiRien, A, E, I, O, U in that order.
   - The corrected map scale places the Envi start in zone 100. The earlier unscaled lookup gave zone 82. The labels in `screenshots/10-planinter-zones.png` are centroids. Zones 21/22/82 appear at several places.
   - Leads:
     - dispatch `FUN_004215f0`
     - table `FUN_00420290` (carbou.c:22270–22640)
     - functions: `0x4037a0` In_Panneau, `0x403820` Out_Panneau, `0x4039b0` Check_Vitesse, `0x403b60` Over_Test, `0x403e60` Out_Test, `0x4041c0` Init_RP, `0x404280` Test_RP, `0x402a30` Fonction_Module
4. **Fuel: done, except the breakdown sequences.**
   - Port of `FUN_004103e0`: −trunc(4·distance) per tick; −1 every > 89 ms when stopped.
   - `KORET01` plays once below 1250. Below 1, the tank refills to 10000.
   - The gauge colour and height match the EXE.
   - Simplified: out of fuel plays `KORET02..05` without the pump-truck VMD (`CX-POM*`, carbou.c:11486–11660).
   - Not ported: the random puncture (`FUN_0040faf0`: every 1500–4999 units, `KORET20-22`, VMD `CX-GAR*`).
5. **Exit and the PHO contract: implemented, not tested end to end.**
   - `[DEV]` is read with the defaults and clamps of `FUN_0040f1a0`.
   - `[Conduite]` is written as in `FUN_0040f960`: Temps, EtatVoiture ("50" if state < 100 or > 300 000 ms), Lieu, Essence (0 becomes 100), QuitteVolontaire, Niveau, and Distance as `%10.2f`, padded.
   - Lieu ids by slot (`FUN_00421800`): Envi 666, Ville 3, Château 2, Espace 5, Labo 4, Ferme 1, Garage 51, Circuit 7.
   - The door sets `QuitteVolontaire=1` (carbou.c:14854) after the `KADQU01` yes/no box.
   - A module zone asks the yes/no question with `KOR?X01`.
     - Yes: exit with Lieu = that place.
     - No: back to the place's `MODULES.INI` start, then `KORXX01`.
     - Yes at the circuit starts the race (2b item 1, `src/game/race.ts`, `race.test.ts`):
       - Intro voices KADNX1x, KADNX20–23, KADNX3x; countdown videos DEPAR0–4.
       - 3 opponents on CIRCUIT30/50/70 at REGLAGES `[NivN]` speeds; laps = Niveau × 2.
       - During the race the car slides on the CIRCUIT90.DPH ribbon (`ASeqRaceGround`, carbou.c:12673).
       - Voices: lap (KORNX2x), encouragement (KORNX10–17), wrong way (KORRP03 once).
       - At the finish: KORNX25, place KADNX70–73, a win plays DANSE15 + KADNX60, then KADNX81 "race again?".
         Oui restarts from the countdown. Non puts the car back at the circuit gate, turned round, drivable.
       - Guesses: one fixed line per opponent (CHOOSEPATH and BOUZY.DOD not ported), flat ground at the start
         height, win line KADNX60. No podium screen (`Map_PodFond.bmp`) and no lap/rank panel yet.
       - Checked in WebKit 1024×768 with touch taps, in both modes.
   - Map and help (2b item 6, `src/game/map.ts`, `map.test.ts`):
     - The cockpit map opens CARTE.BMP + BARICO.BMP with the blinking car and MAPARROW (FUN_00404860), and plays KADCA01.
     - A place plays its KADCAnn line; the map does not choose a destination. The bar's door closes it and driving resumes.
     - Guesses: the map's Aide plays KADCA03; Niveau plays KADCA13 only (the level choice is not ported).
     - The "?" turns help mode on (KADAI01). Each element plays its KADICnn line, the touch pads too. The door turns it off.
     - The eyes (on-board computer, FUN_0040add0) still do nothing.
   - Standalone loop (`src/game/arrival.ts`), not in the EXE. It applies with no `?pho`, no `window.carbouPho` and no parent frame, or with `?loop=1`; `?loop=0` turns it off.
     - On exit, a card shows the place (its box cut from CARTE.BMP) with its KADCA line. A tap, or 2.5 s after the line, reloads with `?loop=1&pho=` and the next [DEV].
     - Next [DEV]: Lieu = the exit id; the door's quit goes to 666. Essence = 10000 (refilled until item 2). EtatVoiture comes from the exit; Klaxon, CouleurVoiture and Niveau are kept.
     - Host mode is unchanged: same [Conduite], same `carbou-exit` event and message.
     - Proof: `node --import tsx tools/connect-proof.mjs [from-to ...]` (autopilot on the road quads, WebKit 1024×768).
   - Kid safety, not from the EXE:
     - A road point with no ground triangle keeps the car's height instead of blocking. A crack near the Envi start (−75.9, 149.8) pinned the car.
     - Out of fuel: each KORET line has an 8 s timeout and the car unfreezes in a `finally`. A failed or suspended voice froze the car forever before.
6. **Ground holes: mostly fixed, with one regression (Bug 1).**
   - The `Hierarchy_*` section is decoded (`ddd.ts`), and child matrices are composed with their parent.
   - Uncovered ground drops from 34,918 to 14,742 px², and uncovered road pixels from 1,408 to 313 (`screenshots/11-…`, `12-…`).
   - What is left is mostly outside the play area, plus crater or field holes that show the background colour (0.607, 0.678, 1.0), which the EXE also sets.
7. **WebKit performance: measured in milestone 2a.**
    - `tools/perf-webkit.mjs` measures the production bundle at DPR 2. See `README.md` for the commands.
    - The benchmark reports WebGL texture count, mipmap bytes and macOS process footprint. The footprint is not JS heap size.
8. **`ESTIMATE.md` update: not started.**

## Known bugs

1. **Envi start obstruction (resolved in milestone 1).** Negating `InHeading` aligned the car with the tunnel exit. The original hierarchy hypothesis below was incorrect.
   - Some children carry world matrices, not local ones. Example: `xenvi.ddd` `x3ds_tunnenv` (child F8 of `x3ds_tunnelenv` at (22.5, 0, −26.6)) has the local translation (−82.3, 0, 176.5), which is already in world space.
   - The car faced the tunnel wall. Keep the composed transforms.
   - The `pontcirc` bridge children are truly local: (−5.4, −0.9, 10).
   - Leads:
     - Compare the raw hierarchy bytes; only byte 3 of each type word is read today.
     - Check whether a child is also listed under another hierarchy.
     - Use `tools/coverage.ts`, per hierarchy, to decide which rule covers the `PLANINTER` roads.
     - The EXE calls `VxSceneManager::BuildHierarchies` after each load (carbou.c:15946). The rule is inside `VX3D.DLL` (not decompiled yet).
2. Road pixels without geometry are left near the labo road (zones 37–40, around x 80..105, z −185..−210). Check after Bug 1.
3. `game.html` is not in a `vite build` multi-page input yet; only dev mode works.
4. A new voice line stops the current one. The original queue or priority rules (`FUN_00444920` / `FUN_00444b90`) are not read.

## Open guesses

- Lieu = 0 or unknown: the EXE leaves the car in place. We start at Envi.
- Engine sound pitch = 0.8 + speed / 0.6. The original is `ASeqPitchMoteur`, not read.
- The fuel function's argument is assumed to be the distance per tick.
- `Reset_Panneaux` (zone 255) is guessed as "disarm all announcements"; its body is at vtable `0x475928`.
- `Over_Test` reads "stopped" as speed == 0.0 exactly (`_DAT_00475828` = 0). AccelWheel snaps to 0 below 0.01.
- The traffic-light flag values are 0 red, 1 green, 2 orange, from `FEUX.SMA`. The events treat anything non-zero as "may go".

## Requests to R1

- **Race opponents** (`main.ts` `drawOpponents`): three `MODELS/CARPLOP|CARGLOU|CARFAN.DDD` groups, added to `world` after `makeRemaster`. They render in Remaster mode already. Shadows and materials are worth a look.
- **Video hook** (`RaceHost.video`): `DEPAR0–4` and `DANSE15` only wait 800 ms. Item 2 adds a VMD decoder in `src/formats/`. A full-screen video layer above the stage, in both modes, is the rendering part.
- **Race panels**: the help (KADAI20–22) names a circuit plan, a ranking and a lap counter, and the podium is `Map_PodFond.bmp`. `race.place`, `race.lapsDone`, `race.laps` and `race.opponents` are ready for them.
- **Map screen** (`map.ts`): its own 640×480 canvas `#map` (z-index 4) above the cockpit and pads, using the original bitmaps in both modes. A remaster image of `CARTE`/`BARICO` can replace them in `MapScreen.init`.
- **Build**: `src/engine/verges.ts` fails `tsc` (`pixels` possibly null, lines 60 and 62), so `npm run build` fails and the 5 WebKit oracle tests fail at their build hook.
- 2026-12-26 Lead: src/engine/scene.ts GameData.buffer now limits to 8 requests in flight and retries 5xx (Tailscale HTTP/2 burst → 502). Keep it.
