# CarBou in Chrome

Keep this directory private. It contains files from the family CDs.
Run `python3 server.py` here if port 8769 is free. Open http://127.0.0.1:8769/drive.html.
Tap Démarrer. Allow about 20 seconds for startup. Use arrow keys or hold two arrows.
Tap the door on the dashboard and then OUI to return the result. Retour discards the drive.
The demonstration prints the result and starts fresh each time.

`node test.cjs final HOST '' page` uses the adjacent project's Playwright and installed Chrome.
It drives with two simultaneous touches and checks distance, fuel and voluntary exit.
See `final-{start,move,door,end}.png` and `final.log`. For keyboard evidence compare
`drive-30.png` and `drive-50.png` (earlier host with the same default inputs).

## What ran

[Official release 26.1.1](https://github.com/danoon2/Boxedwine/releases/tag/26.1.1),
Boxedwine Web 26R2 build 28, TinyCore15Wine11.0-web.zip. Use `Boxedwine-26R2-Web-build28/www/`.
ST-JIT with WineD3D's WebGL profile rendered the cockpit. Explicit `registry=gl`
also worked. MT-JIT drew the scene (`mt-50.png`); worker draws escape the page counter.
Boxedwine documents `registry=gdi` as disabling Direct3D, so I excluded it.
The local server sets COOP and COEP for AudioWorklet and MT. ST-JIT supports SDL without them.
`node test.cjs plain HOST '' page` removed both headers on the HTML responses.
It passed with 52.2–57 draw-active refreshes/s, 48 kHz stereo output at the door,
and `[1,100,9848,23740,22.6,1,1]` returned. See `plain.log` and `plain-*.png`.

In `final.log` Chrome on Mac at 1024×768 drew on 46.6–51.8 animation callbacks/s
after loading. This counts refresh intervals with WebGL draws, not distinct game frames.
The Wasm heap reached 637,599,744 bytes. JIT, JS, GPU and ScummVM memory are extra.
ST-JIT is 4.7 MiB, Wine 92 MiB zipped, drive.zip 34 MiB (54,481,389 bytes unpacked).
Audio began at the door (stereo 11025 Hz, peak 0.571). Driving audio was silent in this test.
No physical tablet, Safari, frame pacing or total memory test.

## Exchange

Built `scummvm-tools/degob` locally. `extract_gob_stk` extracted Sciences `INTRO_AP.STK`.
`scummvm-tools/degob Adibou2 INTRO_AP.TOT` gives `INTRO_AP.TOT.txt`. Offsets below are decimal.
The disassembler omits these goblin calls. Check the bytes with `xxd -s OFFSET -l 7 INTRO_AP.TOT`.
`Inter_v2::o2_goblinFunc` reads a little-endian command and argument count.

* 13385: require CARON.BOU, CARBOU.EXE and Machine != 1. If CARBOU.C3D is missing,
  13690 calls `totSub` with flags 96 on CCARBOU.EXE. This sets graphics options.
  `save-CARBOU.C3D` came from clicking Sauvegarder in Boxedwine (`config-15.png`).
* 14064: `e5 f4 01 01 00 54 03` = 500, one argument: variable 852 (byte 3408)
  holds `<ME>APPLI_05\conduite\Carbou.exe`. VAR(17) must become 1.
* 860–1593: copy DATA\CARBOU.PHO to TEMP if missing. Write [DEV] Firsttime, Lieu,
  Essence, Klaxon, CouleurVoiture, EtatVoiture, Maquette, Niveau. Flush with empty strings.
  Firsttime depends on Statistic/Utilisation; Maquette depends on Session/NbFois and variable 28340.
* 1634: `e5 f5 01 00 00` = 501, no arguments. 14362: `e5 f8 01 00 00` = 504, release.
  The original Windows engine command line is unknown. The tested host passes no switches.
* `host.c` runs inside Wine, in C:\files\APPLI_05\CONDUITE. CARBOU.INI points two
  directories up to MDO.INI and CARBOU.C3D, and to TEMP for the PHO. The hidden
  MDOwindowClass window named Adibou 2 receives 0x69c with the car HWND in lParam.
  Send 0x69a to drive. On 0x69b copy the completed PHO to RESULT.PHO and send 0x69d.
  See `car.asm` addresses 401215, 401373, 4018d3, 4014e4, 401946. `sh build.sh`
  cross-compiles this host and updates the existing drive.zip. Only Boxedwine runs the EXEs.
* 1640–2159: increment Statistic/Utilisation and Session/NbFois. Read [CONDUITE]
  Niveau, EtatVoiture, Essence, Temps, Distance, QuitteVolontaire, Lieu (page result order).
  Add time and distance to totals. Voluntary exit selects 50, keeps 7 if Lieu=8, else 0.
  Otherwise follow Lieu; 666 writes 100 to DATA\retour.inf and exits to the environment.
  14113 saves vehicle state and totals to DATA\CARBOUnn.PHO. No separate reward seen.
  14542 also concerns the child portrait; the prototype omits it.

## Private page swap (work in progress)

Package the existing ScummVM build and private Boxedwine files from this directory:

```sh
sh install.sh
python3 scripts/server.py dist 127.0.0.1 8770
```

Open [Adibou 2](http://127.0.0.1:8770/) and enter Conduite in French Sciences.
At opcode 501, ScummVM flushes saves, stores the handoff in `sessionStorage`, and
replaces its page with `car.html`. That page runs Boxedwine with `compact.zip` in an iframe.
On return, ScummVM reloads and re-enters Sciences.
It restores the child and vehicle data and writes the result to the cached Gob INI.
This path uses offsets specific to the French script. Distance truncates to an integer
at the C++ boundary. On cancellation, fuel and vehicle state stay the same, travel is
zero, and the script can still count a visit.

The standalone drive tests do not cover the page swap. First-visit behavior, existing
profiles without `DATA/enfant.inf`, save persistence, and destinations still need testing.
The server on port 8770 supplies HTTP Range support but omits the isolation headers
that enable AudioWorklet on port 8769.

### Rebuild the private Boxedwine runtime

In Bash or Zsh, build from the patched `upstream/` sources with the local SDK:

```sh
. sdk/emsdk_env.sh
make -C upstream/project/emscripten -j 8 release OPTIMIZATION_FLAGS=-O3 \
  RUNTIME_MEMORY_FLAGS='-sALLOW_MEMORY_GROWTH -sMAXIMUM_MEMORY=3221225472 -sINITIAL_MEMORY=67108864 -sMEMORY_GROWTH_LINEAR_STEP=4194304 -sMALLOC=emmalloc'
b=Boxedwine-26R2-Web-build28/www
cp upstream/project/emscripten/Build/Release/boxedwine.{js,wasm} "$b/fast/"
```

Keep the private `fast/boxedwine-shell.js`. It passes `-sound-at-start` for
`soundAtStart=true` and calls `FS.createDataFile(dir, name, buf, true, true, true)`
to let MEMFS take ownership of the file buffer.
`drive.js` adds `soundAtStart=true`. The patched startup code opens guest audio without
a mouse click. The browser still controls playback permission.

### Standalone Chrome evidence

Use `python3 server.py` for port 8769. In a separate shell, run:

```sh
node test.cjs audio HOST '' page >audio.log 2>&1
AUDIO_INPUT=keyboard node test.cjs audio HOST '' page >.run/audio-keyboard.log 2>&1
node qa-canvas.cjs >.run/qa-canvas-repro.log 2>&1
```

The audio tests use `tools/node_modules`. The existing canvas helper imports Playwright
from the adjacent project. PCM peaks before the door were 0.157 (touch) and 0.166
(keyboard). Both drives returned `QuitteVolontaire=1`. Without the startup audio option,
the PCM check timed out while the game kept drawing (`.run/audio-regression.log`).

`qa-canvas.log` and `qa-repeat.log` record an earlier audio-enabled `fast` build.
In each 18-second drive, 119 sampled frames differed from the previous frame: about 6.6 changed FPS.
Peak Wasm heap was 264 MiB, excluding browser and GPU memory. About 31–32 animation
callbacks per second contained WebGL draws. Draw counts and active callbacks are proxies
for rendering work. The crop measures visible pixel changes within the sample.
