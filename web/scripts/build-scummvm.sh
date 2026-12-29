#!/bin/bash
# Build ScummVM (gob engine only) for WebAssembly with ScummVM's own Emscripten script.
# Applies the patches in patches/ first (each only once).
# Output: scummvm/build-emscripten/
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HERE/scripts/bin:$PATH"   # nproc shim for macOS (build.sh calls nproc)
cd "$HERE/scummvm"

# The patches are applied in order (some touch the same file). Apply them to a temporary
# index: if the working tree already equals that result, it is patched; if the tree is
# clean, apply them; otherwise stop rather than mix unknown changes into the build.
TMPIDX="$(mktemp)"; trap 'rm -f "$TMPIDX"' EXIT
GIT_INDEX_FILE="$TMPIDX" git read-tree HEAD
for p in "$HERE"/patches/*.patch; do
  GIT_INDEX_FILE="$TMPIDX" git apply --cached "$p" || { echo "patch does not apply: $(basename "$p")" >&2; exit 1; }
done
if GIT_INDEX_FILE="$TMPIDX" git diff --quiet; then
  echo "patches: already applied ($(ls "$HERE"/patches/*.patch | wc -l | tr -d ' '))"
elif git diff --quiet; then
  for p in "$HERE"/patches/*.patch; do git apply "$p" && echo "patch applied: $(basename "$p")"; done
else
  echo "scummvm/ has changes that are not in patches/. Update patches/ or reset: git -C scummvm checkout ." >&2
  exit 1
fi

./dists/emscripten/build.sh build --disable-all-engines --enable-engine=gob "$@"
