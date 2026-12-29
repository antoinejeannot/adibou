#!/bin/sh
set -eu
b=Boxedwine-26R2-Web-build28/www
bash scripts/package.sh
cp car.html "$b/drive.js" dist/
cp -R "$b/fast" dist/
cp "$b/data/compact.zip" "$b/data/drive.zip" dist/data/
