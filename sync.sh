#!/usr/bin/env bash
# Copy the Adibou source folders into this repository. Read-only on the sources.
# Usage: ./sync.sh [--dry-run]
set -euo pipefail

W="${ADIBOU_SRC:-$HOME/Workspace}"
D=$(cd "$(dirname "$0")" && pwd)
RS=(-a --delete --prune-empty-dirs --delete-excluded --filter=". $D/sync-exclude.txt")
[[ "${1:-}" == "--dry-run" ]] && RS+=(--dry-run --itemize-changes)

sync_dir() {
  mkdir -p "$D/$2"
  rsync "${RS[@]}" "$W/$1/" "$D/$2/"
}

sync_dir adibou-web web
sync_dir adibou-carbou-native carbou
sync_dir adibou-re anglais
sync_dir adibou-2c carbou-bridge
sync_dir adibou-stt stt
sync_dir adibou-carbou carbou-boxedwine
mkdir -p "$D/tools"
rsync "${RS[@]}" "$W/adibou-carbou-release.sh" "$D/tools/carbou-release.sh"
