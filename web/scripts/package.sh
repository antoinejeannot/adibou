#!/bin/bash
# Assemble the web app in dist/ from the ScummVM build and the game data.
#   dist/                    <- copy of scummvm/build-emscripten/
#   dist/index.html          <- scummvm.html + config/head-inject.html (autostarts Adibou 2)
#   dist/scummvm.ini         <- config/scummvm.ini (first-run default settings)
#   dist/data/games/adibou2  -> symlink to gamedata/adibou2 (the CD files)
# Then it (re)generates the index.json files that ScummVM's HTTP filesystem needs.
# Run it again after you add an application CD to gamedata/adibou2/.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
BUILD="$HERE/scummvm/build-emscripten"
DIST="${1:-$HERE/dist}"   # optional argument: another output folder (for tests)
GAME="$HERE/gamedata/adibou2"

[[ -f "$BUILD/scummvm.wasm" ]] || { echo "No build in $BUILD. Run scripts/build-scummvm.sh first." >&2; exit 1; }
[[ -f "$GAME/INTRO.STK" || -f "$GAME/intro.stk" ]] || echo "WARNING: no intro.stk in $GAME (Environment CD missing?)" >&2

# Build into dist.new, then swap it in, so a running server never serves a half-built dist/.
FINAL="$DIST"
DIST="$FINAL.new"
rm -rf "$DIST"
mkdir -p "$DIST"
cp -R "$BUILD/." "$DIST/"
cp "$HERE/config/scummvm.ini" "$DIST/scummvm.ini"
cp "$HERE/config/manifest.webmanifest" "$HERE"/config/icon-{180,192,512}.png "$DIST/"   # installable app
cp "$HERE/config/remote-log.js" "$DIST/remote-log.js"   # remote error reporter (debug aid)
cp "$HERE/config/audio-keepalive.js" "$DIST/audio-keepalive.js"   # iOS audio stall fix
cp "$HERE/config/fullscreen.js" "$DIST/fullscreen.js"   # full-screen button, keyboard lock
cp "$HERE/config/recvoc.js" "$DIST/recvoc.js"   # Anglais speech recognition (POST /__stt)
cp "$HERE/config/carbou.js" "$DIST/"
NATIVE="${CARBOU_NATIVE:-$HERE/../adibou-carbou-native}"
CAR_DIST="$(cd "$DIST" && pwd)/carbou"
(
  cd "$NATIVE"
  CARBOU_DATA="$GAME/sciences/APPLI_05/CONDUITE" ./node_modules/.bin/vite build --base=/carbou/ --outDir="$CAR_DIST"
)
cp "$HERE/config/carbou-frame.js" "$DIST/carbou/"
python3 -I - "$DIST/carbou/game.html" <<'PY'
from pathlib import Path
import sys
page = Path(sys.argv[1])
html = page.read_text()
assert "<head>" in html
page.write_text(html.replace("<head>", '<head><script src="carbou-frame.js"></script>', 1))
PY

python3 -I - "$DIST/scummvm.html" "$HERE/config/head-inject.html" "$DIST/index.html" <<'PY'
import sys
src, inject, out = sys.argv[1:4]
html = open(src, encoding="utf-8").read()
extra = open(inject, encoding="utf-8").read()
assert "</head>" in html and "<title>ScummVM</title>" in html, "unexpected scummvm.html layout"
html = html.replace("<title>ScummVM</title>", "<title>Adibou 2</title>", 1)
html = html.replace('<html lang="en-us">', '<html lang="fr">', 1)
# Installable app with the game's icon; no pinch zoom (browsers that honour it)
for a, b in (("href=manifest.json", "href=manifest.webmanifest"), ("href=scummvm-192.png rel=apple-touch-icon", "href=icon-180.png rel=apple-touch-icon"),
             ("initial-scale=1,viewport-fit", "initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit")):
    assert a in html, a
    html = html.replace(a, b, 1)
html = html.replace("</head>", extra + "</head>", 1)
open(out, "w", encoding="utf-8").write(html)
PY

mkdir -p "$DIST/data/games"
ln -s "$GAME" "$DIST/data/games/adibou2"

# index.json in every folder (follows the symlink, so it also writes into gamedata/adibou2/**)
python3 -I "$HERE/scummvm/dists/emscripten/build-make_http_index.py" "$DIST/data"

rm -rf "$FINAL.old"
[[ -d "$FINAL" ]] && mv "$FINAL" "$FINAL.old"
mv "$DIST" "$FINAL"
rm -rf "$FINAL.old"
echo "dist ready: $(du -shL "$FINAL" | cut -f1) (incl. game data)"
