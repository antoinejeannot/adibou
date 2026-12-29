#!/bin/bash
# speak.sh NAME "text" : macOS say -> 16 kHz mono WAV with 0.5 s of silence around, in build/dist/__t/NAME.wav
set -e
R="$(cd "$(dirname "$0")" && pwd)"
D="$R/build/dist/__t"; mkdir -p "$D" "$R/wav"
T="${TMPDIR:-/tmp}/stt"; mkdir -p "$T"
say -v Samantha -o "$T/$1.aiff" "[[slnc 500]] $2 [[slnc 1200]]"
afconvert -f WAVE -d LEI16@16000 -c 1 "$T/$1.aiff" "$D/$1.wav"
cp "$D/$1.wav" "$R/wav/"
