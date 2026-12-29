#!/bin/sh
set -eu
export ZIG_GLOBAL_CACHE_DIR="$PWD/zig-cache"
mkdir -p APPLI_05/CONDUITE TEMP
deps/ziglang/zig cc -target x86-windows-gnu -Os -s host.c -o APPLI_05/CONDUITE/HOST.EXE -luser32
cp save-CARBOU.C3D CARBOU.C3D
printf '[General]\r\nWindowName=Adibou 2\r\n' >MDO.INI
printf '%s\r\n' '[DEV]' Firsttime=0 Lieu=1 Essence=10000 Klaxon=1 CouleurVoiture=4 EtatVoiture=100 Maquette=0 Niveau=1 '[CONDUITE]' >TEMP/CARBOU.PHO
zip -q Boxedwine-26R2-Web-build28/www/data/drive.zip APPLI_05/CONDUITE/HOST.EXE CARBOU.C3D MDO.INI TEMP/ TEMP/CARBOU.PHO
