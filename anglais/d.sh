#!/bin/bash
# d.sh WORKDIR "cmd1" ... : append commands, then wait until a unique marker eval is echoed
W=$1; shift
M="m$RANDOM$RANDOM"
for c in "$@"; do echo "$c" >> "$W/cmd"; done
echo "eval '$M'" >> "$W/cmd"
for i in $(seq 1 2400); do grep -q "\"$M\"" "$W/console.log" && break; sleep 0.5; done
grep -- '--- FAIL' "$W/console.log" | tail -3
