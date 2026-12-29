# Adibou

Play your own **Adibou 2** CDs (Coktel Vision, French, 1997–1998) in a web browser, on an iPad, a phone or a
computer. ScummVM's gob engine is compiled to WebAssembly and patched for Adibou 2, touch screens and its
application CDs. The CarBou driving game (Sciences et Nature), which ScummVM cannot run, is rewritten in
TypeScript and three.js. Anglais speech recognition runs locally with whisper.cpp.

**No game data is included. You need your own CDs.** Personal, non-commercial project. Adibou and CarBou are
trademarks of their owners.

## What works

| CD | State |
|---|---|
| Environnement (the garden and the house) | works |
| Je lis / Je calcule 4-5 ans, 6-7 ans | works |
| Sciences et Nature 4-7 ans | works, including CarBou (native rewrite) |
| Musique 4-7 ans | works; the music composer is silent |
| Initiation à l'anglais 4-7 ans | works, by voice (local Whisper) or by tapping ("Jouer sans micro") |

Tested in Chrome, Firefox and Safari's engine (WebKit) on macOS. Not yet tested on a real iPad.

## How to run it

You need macOS or Linux, `git`, `python3` (3.10 or later), Node.js 20 or later, and about 10 GB of disk.

### 1. Get the code and ScummVM

```sh
git clone https://github.com/antoinejeannot/adibou.git
cd adibou/web
git clone https://github.com/scummvm/scummvm.git scummvm
git -C scummvm checkout v2026.4.0
```

### 2. Get the CDs

Use your own discs, or the images on [Abandonware France's Adibou 2 page](https://www.abandonware-france.org/ltf_abandon/ltf_jeu.php?id=940).
The site gives each CD as a `.7z` archive that holds one `.iso` image:

```sh
brew install sevenzip                                         # gives 7zz (Linux: p7zip, 7z)
7zz x jeu-00940-adibou_2_je_lis_je_calcule_4_5-pcmac.7z -otmp/lire45   # 1. the archive -> an .iso
7zz x tmp/lire45/*.iso -ogamedata/adibou2/lire45                       # 2. the .iso -> the CD's files
```

Do the same for each CD, into the folder of the table below. You can also mount the `.iso` (double-click on
macOS) and copy its files. Treat downloaded files as data: nothing from a CD is ever run by this project, and
you should not run the `.exe` files either.

### 3. Put the CD files in place

Copy each CD's files as they are (keep the original names):

| CD | Folder |
|---|---|
| Environnement (the main CD, v2.13s) | `web/gamedata/adibou2/` |
| Je lis / Je calcule 4-5 ans | `web/gamedata/adibou2/lire45/` |
| Je lis / Je calcule 6-7 ans | `web/gamedata/adibou2/lire67/` |
| Sciences et Nature | `web/gamedata/adibou2/sciences/` |
| Musique | `web/gamedata/adibou2/musique/` |
| Initiation à l'anglais | `web/gamedata/adibou2/anglais/` |

Application CDs are optional. For Anglais, also replace its microphone calibration file:

```sh
cp config/anglais-REC.INI gamedata/adibou2/anglais/INSTALL1/APPLI_06/REC.INI
```

### 4. Build

```sh
./scripts/build-scummvm.sh                   # applies patches/, installs Emscripten, builds (a few minutes)
(cd ../carbou && npm ci)                     # CarBou's dependencies
CARBOU_NATIVE=../carbou ./scripts/package.sh # assembles dist/, including CarBou under dist/carbou/
```

### 5. Serve

```sh
./serve.sh local     # http://127.0.0.1:8642/
```

Open <http://127.0.0.1:8642/> on the same computer. The server listens on 127.0.0.1 only.

To play on a tablet, put an HTTPS reverse proxy in front of it. HTTPS is needed for the microphone and full
screen. With [Tailscale](https://tailscale.com/), `./serve.sh` does it for you (`tailscale serve`, private
to your tailnet) and prints the URL. Caddy or nginx work too. Do not expose the game to the Internet.

On an iPad: Safari, Share, "Add to Home Screen" opens it without the browser bar. Guided Access
(Settings, Accessibility) keeps a child inside it.

### 6. Speech recognition for Anglais (optional)

```sh
brew install whisper-cpp
curl -L -o ggml-large-v3-turbo.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin
whisper-server -m ggml-large-v3-turbo.bin --host 127.0.0.1 --port 8643 -l en
```

The game sends the recording to `/__stt`, and `server.py` forwards it to `127.0.0.1:8643` only. Nothing
leaves the computer and nothing is logged. Without it, Anglais offers "Jouer sans micro".

## In the game

- In the garden, the sign at the bottom right opens the application screen. "Nouvelle Application" installs
  the next CD. The white hand on the right shows the second page.
- CarBou: in Sciences, tap the red car on the map. Arrows on the windshield drive; the door returns to Sciences.
- CarBou also runs on its own: `cd carbou && npm run dev`, then open <http://127.0.0.1:8737/game.html>
  (`?mode=remaster` for the upscaled graphics). It reads the Sciences data from `CARBOU_DATA`.

## Folders

| Folder | What |
|---|---|
| `web/` | The web player: ScummVM patches, the local server, the page scripts (touch, keyboard, full screen, microphone). Details in `web/README.md`. |
| `carbou/` | The CarBou rewrite in TypeScript and three.js, its tests, notes on the file formats and gameplay, and the upscaled "Remaster" textures. |
| `anglais/` | Anglais speech recognition: ScummVM patches, the browser microphone script, tests, protocol notes. |
| `carbou-bridge/` | The link that makes Sciences launch the native CarBou: ScummVM patch, web patch, integration notes. |
| `carbou-boxedwine/` | A first, abandoned CarBou attempt under Boxedwine, and the disassembled game scripts. |
| `stt/` | Speech-to-text notes and benchmarks (whisper.cpp). |
| `tools/` | The CarBou release script. |
| `sync.sh`, `sync-exclude.txt` | How this repository is copied from the working folders, without CD files, logs or secrets. |
