#!/bin/zsh
# Release the native CarBou tree to the kids' copy (:8738, behind your HTTPS proxy) only if it is green.
set -euo pipefail
SRC=~/Workspace/adibou-carbou-native
DST=~/Workspace/adibou-carbou-play
cd $SRC
npx tsc --noEmit
npm test 2>&1 | tee /tmp/carbou-release-test.log | grep -E "^# (pass|fail)"
grep -q "^# fail 0" /tmp/carbou-release-test.log || { echo "tests failing: not released"; exit 1; }
rsync -a --delete --exclude node_modules --exclude dist --exclude .m1b --exclude .m2a --exclude screenshots \
  --exclude re --exclude samples --exclude vite.config.ts --exclude vite.log ./ $DST/
# The snapshot gets its own vite.config.ts: port 8738, no HMR, any Host header (it listens on 127.0.0.1 behind
# whatever HTTPS proxy you use).
sed 's|server: { host: "127.0.0.1", port: 8737, strictPort: true }|server: { host: "127.0.0.1", port: 8738, strictPort: true, hmr: false, watch: null, allowedHosts: true }|' \
  vite.config.ts > $DST/vite.config.ts
grep -q 8738 $DST/vite.config.ts || { echo "vite.config.ts patch failed"; exit 1; }
pkill -f "adibou-carbou-play.*vite" || true
for p in $(lsof -tiTCP:8738 -sTCP:LISTEN); do kill $p; done
sleep 1
cd $DST && (nohup npx vite --config vite.config.ts > vite.log 2>&1 &)
sleep 5
curl -sf -o /dev/null "${CARBOU_URL:-http://127.0.0.1:8738}/game.html" && echo "released $(date +%H:%M)"
