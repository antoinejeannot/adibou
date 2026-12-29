# Adibou 2 in the browser

Adibou 2 (Coktel Vision, French, "Disque Environnement" v2.13s) runs in a web browser
with ScummVM (gob engine) compiled to WebAssembly. Personal use only: the game data
comes from your own CDs. Never publish the game data.

## Layout

| Path | What |
|---|---|
| `downloads/` | your CD images, if you keep them here (data only, never executed) |
| `gamedata/adibou2/` | the files of the Environment CD, original names (the game root) |
| `gamedata/adibou2/<name>/` | one folder per application CD: `lire45/`, `lire67/`, `sciences/` |
| `scummvm/` | ScummVM `v2026.4.0` (git tag) + `patches/` applied |
| `patches/` | our changes to ScummVM (0001–0015 and 0100–0103, see below) |
| `config/` | `scummvm.ini` defaults, `manifest.json`, `head-inject.html` (page additions) |
| `scripts/` | build, package and local server scripts |
| `dist/` | what is served: ScummVM build + `index.html` + link to the game data |
| `serve.sh` | serve `dist/` and share it on the tailnet |
| `tools/` | Playwright test driver (`tools/driver.mjs`) used for the proofs |
| `proof/` | screenshots of the tests |

## Rebuild

```sh
./scripts/build-scummvm.sh   # applies patches/, installs emsdk 4.0.10, builds gob only (a few minutes)
./scripts/package.sh         # assembles dist/ (atomic swap: safe while serve.sh runs)
./scripts/package.sh /some/other/dir   # same, into another folder (to test without touching dist/)
```

The build is ScummVM's own `dists/emscripten/build.sh build --disable-all-engines --enable-engine=gob`.
`scripts/bin/nproc` is a macOS shim (build.sh calls `nproc`). Output: `scummvm.wasm` 12 MB,
`scummvm.js` 0.2 MB, ScummVM data 9 MB. The game data is 640 MB.

### ScummVM changes

`scripts/build-scummvm.sh` applies them in order to a clean `scummvm/` tree. If the tree already
equals tag + patches it builds as is; if it has other changes it stops.

`patches/0001-gob-adibou2-stop-at-end-of-video.patch` (`engines/gob/videoplayer.cpp`,
`VideoPlayer::lastFrameReached`). The Adibou 2 script sometimes asks a video for one frame past its
end (frames 0..279, last frame 280). The decoder cannot advance, `playFrame()` moves `startFrame`
back, and the loop in `VideoPlayer::play()` never ends: the game freezes (seen in the garden when
Plop the dog arrives, 4 freezes in 5 runs). The patch ends the loop when the video is at its last
frame. After the patch: 3 runs out of 3 without a freeze.

`patches/0002-emscripten-http-fs-range-requests.patch` (`backends/fs/emscripten/http-fs.cpp`, +102 lines).
ScummVM's web build downloaded each game file whole into the wasm heap, then into an in-memory file
system. Entering the garden loads `INTROENV.ITK` (433 MB): the wasm heap grew to 467 MB plus ~500 MB of
JS memory, very likely too much for iOS Safari. Files over 4 MB are now read with HTTP `Range` requests,
in 512 KB blocks, with a 16 MB LRU cache per open file. Smaller files keep the old path. Result in
Chromium, intro → profile → garden → house → garden: wasm heap 128 MB (no growth), JS heap 10 MB.
**The server must support `Range`** (answer `206`): `scripts/server.py` does; a plain
`python3 -m http.server` does not, and the game then fails to load the big files.

`patches/0003-emscripten-sdl3-key-listeners-leak.patch` (`backends/platform/sdl/emscripten/emscripten.cpp`, +10).
Each letter was typed up to 6 times. With no keyboard-element hint, SDL 3.2.4's
`Emscripten_UnregisterEventHandlers()` tests `*EMSCRIPTEN_EVENT_TARGET_WINDOW` (the pointer `2`, which
reads 0) and never removes its key listeners; ScummVM recreates its SDL window several times, so the
listeners piled up on `window` (6 sets) and one browser keydown became 1 press + 5 SDL "repeats". The patch
sets the hint to `"#window"` and maps that name to `window` (`specialHTMLTargets`), so SDL really removes
the old listeners. Now 1 set, 1 letter per key at any frame rate (tested at 121 fps).

`patches/0004-emscripten-beforeunload-guard.patch` (`dists/emscripten/custom_shell-post.js`, +3 −1).
Leaving or reloading the page before the wasm was ready called `Module._raise` before it existed and
showed the red "Exception thrown" banner.

`patches/0005-virtual-keyboard-for-text-inputs.patch` (gob `hotspots.cpp` +9, Emscripten backend +17).
Gob tells the backend while a text field waits for typing (`kFeatureVirtualKeyboard`); the Emscripten
backend sets `Module.scummvmTextInput` and fires a `scummvm-textinput` event. The page then opens the
tablet keyboard on the next tap (see "Touch and keyboard").

`patches/0006-http-fs-retries-shared-cache-readahead.patch` (`http-fs.cpp`, +86 −38, on top of 0002).
A block request now has a 15 s timeout and 5 attempts (backoff 1/2/4/8 s; retries bypass the browser
cache) and waits while the page is hidden; `read()` tries a block twice; a failed read no longer marks
the archive as broken for the session. One 32 MB block cache is shared by all open files (was 16 MB per
file, 7 files). Sequential reads fetch the next block in the background.

`patches/0007-gob-keep-keys-typed-during-click-and-live-video.patch` (gob, +22 −2). Letters typed right
after tapping the name field were lost, in three ways: `Util::waitMouseRelease()` popped and dropped
keys while the button was held (a tap holds it 150 ms); a live (background) video popped keys for its
break-key check; the hotspot script run by the click polled the keyboard and its `storeKey()` cleared
the key buffer. Now keys stay in the buffer during the button wait and during hotspot scripts run while
a text field is active, and live videos do not read the keyboard.

`patches/0008-emscripten-no-unsupported-addon-dialog.patch` (Emscripten backend, +6). ScummVM shows a
"not fully supported add-on" dialog before each start when a folder holds an add-on marked unstable
(Musique, Anglais). A child pressing "Annuler" lands in the ScummVM launcher. The backend turns
`enable_unsupported_game_warning` off unless the user's `scummvm.ini` sets it.

`patches/0009-gob-backport-skip-disabled-hotspots-recalculate.patch` (gob, +5, backport from ScummVM
master). `Hotspots::recalculate()` skips disabled hotspots in Adibou 2. Without it, the Sciences maps
ignore every click.

`patches/0010-emscripten-reload-page-when-game-quits.patch` (Emscripten backend, +7 −2). When the child
chooses Adibou's "goodbye" (bottom picture of an exit dialog), the game quits. The web backend said "no
quit" (`kFeatureNoQuit`), so ScummVM showed its launcher (with "Remove Game"). Now `main()` returns
and reloads the page: the game starts again at the profile screen.

`patches/0011-gob-free-video-bpp-conversion-surface.patch` (gob, +3 −1; the bug is also in ScummVM
master). A paletted video drawn on a high-colour surface gets a temporary 8-bit surface. It was released
without `free()`, so every video opened leaked 640×480 bytes: about 38 MB per visit to Sciences (heap
128 → 154 → 184 MB after two visits). It now uses `Graphics::SurfaceDeleter`.

Musique and Anglais (2026-12-26):

| Patch | + / − | What |
|---|---|---|
| `0012-gob-musique-opcode-parameters` | +41 −9 | Musique opcodes read their real parameters (0xAB, 0xAE, 0xE9, 0xEA–0xF8); the script desynchronised before (`Unknown block type`). |
| `0013-gob-larger-variable-stack` | +3 −1 | Variable stack 1000 → 10000 bytes (an activity's quit dialog aborted in `pushData`). |
| `0014-gob-sample-player` | +363 −17 | `sampleplayer.{h,cpp}`: VMD sounds decoded to PCM, 8 tracks, 24 MB cap (village ambiance and effects). The two unknown play arguments are ignored: play once, never loop. |
| `0015-gob-string-array-assign-stride` | +11 −3 | Musique only (`BZ_*.TOT`): a list of strings assigned in one go uses 4×animDataSize per slot (note names on the note-logs). Other CDs keep the upstream stride (Sciences needs it). |
| `0100`–`0103` (Anglais, from `adibou-re/`) | +51 −0, +265 −27 | Click mode and speech recognition (`recvoc`), long hub videos, dBase search with a trailing space. See `adibou-re/INTEGRATION.md`. |

Web side for Anglais: `config/recvoc.js` (microphone overlay, `POST /__stt` proxied by `server.py` to a
whisper server on 127.0.0.1:8643), and `config/anglais-REC.INI` copied over the disc's `REC.INI`.
Full screen: `config/fullscreen.js` and `config/manifest.webmanifest` (installable app "Adibou").

## Application CDs

Source: the five Adibou 2 application CDs, copied from the discs or their ISO images (nothing on them is
run). All are French, and ScummVM detects each one as an
add-on of our 2.13s French Environment disc: no version mismatch.

| Folder | Application (CD.INF ids) | State |
|---|---|---|
| `gamedata/adibou2/lire45/` | Je lis / Je calcule 4-5 ans (1, 2) | works |
| `gamedata/adibou2/lire67/` | Je lis / Je calcule 6-7 ans (3, 4) | works |
| `gamedata/adibou2/sciences/` | Sciences et Nature 4-7 ans (5) | works (needs 0009); the 3D driving activity is disabled upstream |
| `gamedata/adibou2/musique/` | Musique 4-7 ans (7) | works (0012–0015); the composer is silent (no sequencer); some activity-sheet pages are missing from the disc |
| `gamedata/adibou2/anglais/` | Initiation à l'anglais 4-7 ans (6) | works (0100–0103): speech through `/__stt`, or click mode ("Jouer sans micro"); the first visit stays in help mode (no place opens), as on the original |

In the garden, the sign at the bottom right opens the applications screen (two pages of four slots).
A tap on "Nouvelle Application" installs the next disc that is not installed yet.

Game behaviour that looks like a freeze but is not (traced in the scripts):

- **Sciences, first launch**: the map starts in help mode (cursor "?"). Each place only plays its spoken
  explanation. The door icon leaves help mode (it also explains itself first); then places open.
- **After a right answer** (Sciences "intrus", Lire "Le ou la ?"): the icon bar stays crossed out until
  the child taps the scene (or the closed frame). After a wrong answer, the wrong item stays red and the
  bar crossed out until the child taps the red item to remove it.
- The log line `Couldn't open video "E1"` / `"E5"` (many per second in Sciences) is harmless: the script
  asks for idle animations that are not on the disc and skips them.

To add or remove an application: move its folder in or out of `gamedata/adibou2/`, run
`./scripts/package.sh` (regenerates the `index.json` files; safe while serving), and reload the page.
ScummVM uses a subfolder only if it contains `intro_ap.stk`. A profile that installed an application
whose folder was later removed shows an empty slot for it.

## Serve

The game is static files plus `scripts/server.py`, which listens on 127.0.0.1 only. To reach it from a
tablet, put any HTTPS reverse proxy in front of it (Tailscale, Caddy, nginx, ...). HTTPS is needed for the
microphone (Anglais) and full screen.

```sh
./serve.sh local    # local server only: http://127.0.0.1:8642/
./serve.sh          # local server + optional `tailscale serve` HTTPS on :10443 (tailnet only)
./serve.sh status
./serve.sh stop     # stops the server, removes ONLY the :10443 tailscale serve entry
```

With Tailscale, `serve.sh` prints the URL (`https://<your-mac>.<tailnet>.ts.net:10443/`).

- Never use `tailscale funnel`: it would put the game on the public Internet.
- `serve.sh stop` never runs `tailscale serve reset` (other services use `tailscale serve` on this Mac).
- If `tailscale serve` fails (for example HTTPS certificates are off on the tailnet), `serve.sh` prints the
  error and serves plain `http://<mac-tailscale-ip>:8642/` on the Tailscale IP only. If Tailscale has no
  100.64.0.0/10 address (Tailscale off), it refuses to start; `server.py` also refuses to listen on all
  interfaces.
- Test only: `ADIBOU_TEST_FAIL_RANGE_FLAG=<file>` makes `server.py` answer 503 to Range requests while
  `<file>` exists (used to prove the retries; `serve.sh` never sets it).
- The build uses no threads: no SharedArrayBuffer and no COOP/COEP headers are needed.
- The Mac must be awake with the server running while the children play.

## Open it on a tablet

1. Make the tablet reach the server's HTTPS URL (for example: Tailscale on, same tailnet).
2. Open that URL (with Tailscale: `https://<your-mac>.<tailnet>.ts.net:10443/`) in Safari (iPad) or Chrome (Android).
   The game starts directly (the page adds `#adibou2`; no ScummVM launcher).
3. Fullscreen:
   - **iPad (Safari)**: Share button → *Sur l'écran d'accueil* / *Add to Home Screen*, then start it from the icon.
   - **Android (Chrome)**: menu ⋮ → *Ajouter à l'écran d'accueil* / *Add to Home screen* (or *Install app*).
   - In a normal tab, the first tap asks for fullscreen (not verified on a real tablet; iPad Safari may refuse).
4. The first start downloads about 45 MB. The big files (433 MB `INTROENV.ITK`, ...) are then read
   in small pieces only when needed.

## Screen

- Landscape: the 4:3 game fills the height, centred, with black bars. (SDL3 sizes its window once at
  start and the browser then stretched it; the page sends a `resize` when the canvas and its box differ.)
- Portrait on a touch screen: a black screen says "Tourne ta tablette 🔄". "Jouer comme ça" hides it
  (for a device with the rotation locked).

## Touch and keyboard

- A finger works as the mouse: touch = the cursor moves there, and the button goes down 200 ms later;
  move = drag (painting works); lift = button up (held at least 150 ms). ScummVM's own tap handling
  (50 ms clicks, none after 250 ms) is bypassed because Adibou missed those clicks. The 200 ms are for
  hotspots that Adibou builds only when the cursor hovers (icon bar, application maps): without them,
  the first tap only moved the cursor. A finger that moves more than 10 px before then is a drag: the
  button goes down at once where it started.
- **Automatic keyboard**: when the game waits for text (the child's name), a tap on the game opens the
  tablet keyboard (iOS opens it only from a tap). It closes when the name is confirmed. While it is open,
  the game is scaled down above it, and comes back full size when it closes.
- **⌨ button** (touch screens only, fallback): opens the tablet keyboard, for the child's name when a new
  profile is created. Tap the game to close it. It sits in the black bar left of the game when there is
  room (phones, wide tablets), otherwise faint in the top left corner (4:3 iPad).
- Like on the original, the game ignores taps while Adibou talks: wait and tap again.

## Saves

ScummVM writes the saves to `/home/web_user/saves/` (`adibou2.cfg`, `adibou2.vsg01`, ...), which is
stored in the browser's IndexedDB (database `/home/web_user`). They survive reloads and browser restarts.

- Saves belong to one browser on one device and one URL: the Home Screen app, Safari, and another
  URL (localhost, IP address) each have separate saves.
- Clearing the website data in the browser settings deletes the profiles.
- iOS can delete website data of a site not used for 7 days; the Home Screen app counts its own days
  of use. The page asks for persistent storage (`navigator.storage.persist()`).
- `scummvm.ini` is copied into IndexedDB on the first start only; later changes to `config/scummvm.ini`
  need the site data to be cleared (which also deletes the saves).

## Audio on iOS

`config/audio-keepalive.js`: iOS can stop the page's AudioContext ("interrupted"/"suspended"), and
ScummVM's sound mixer only runs when the browser asks for audio. The page retries `resume()` on every
touch and state change, and feeds the mixer silently on a timer only when the context is not running
(or is "running" but silent for more than 1 s), and never while SDL's own silence timer runs. `?nopump=1` turns this off (for tests).

## Remote error log (debug aid)

`/__log` accepts at most 64 KB per request (the page sends batches of ~40 KB); `client.log` is rotated
to `client.log.1` above 20 MB. `config/remote-log.js` sends console output, errors, AudioContext state changes, timer gaps and the wasm
memory size to `POST /__log`; `scripts/server.py` appends them to `.run/client.log` (tailnet only, like
the rest). To remove it: delete `config/remote-log.js`, its `<script>` line in
`config/head-inject.html`, its `cp` line in `scripts/package.sh`, and `do_POST` in `scripts/server.py`.

## Known issues

- Fixed by `0016-gob-ini-files-by-path` (2026-12-26): INI files of the application discs (`APPLI.PHO`...) were
  cached by bare name, so a disc read another disc's file (divide-by-zero crash on install, Musique's cave
  asking for Anglais's `BA_MAISO.TOT`, Anglais for Sciences's `BS_CAMPA.TOT`).
- Conduite (CarBou, `0017-gob-native-carbou` + `config/carbou*.js`, native build in `dist/carbou/`, from
  `adibou-2c/INTEGRATION.md`). `carbou.js` drops the `-1` values of a child who never went to the garage
  (the rewrite crashed on `CouleurVoiture=-1`); the proper fix is unsigned parsing in the rewrite's `pho.ts`.
- Musique: the composer plays no music (its sequencer is not implemented); the note-logs and the
  village sounds work.
- Anglais: "Jouer sans micro" is asked again at each visit; the log line `No such TOT "BS_CAMPA.TOT"`
  in help mode is not explained yet.

- Keys sent all at once (a paste, or a robot typing) are dropped by the name field: Adibou reads them
  one by one. Typing by hand and the ⌨ button work (the ⌨ button sends letters 120 ms apart).

- **Memory**: fixed by patches 0002 and 0006 (128 MB wasm heap in the garden, was 467 MB + ~500 MB JS).
  Not measured on a real iPhone/iPad yet.
- Big files are read over the network while playing (blocks of 512 KB): a slow or broken Wi-Fi shows
  as pauses. Small files (< 4 MB) are downloaded once and kept for the session.
- The page asks for Web MIDI access (ScummVM default); refuse it, the game does not need it.
