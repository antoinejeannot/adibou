# 0017 — Sciences → Conduite

From `adibou-web` with 0016 and the existing Anglais patches applied, run:

```sh
src="$HOME/Workspace/adibou-2c"
git apply --check "$src/web-2c.patch"
git -C scummvm apply --check "$src/patches/0017-gob-native-carbou.patch"
git apply "$src/web-2c.patch"
cp "$src"/patches/0017-gob-native-carbou.patch patches/
git -C scummvm apply "$src/patches/0017-gob-native-carbou.patch"
scripts/build-scummvm.sh
scripts/package.sh
```

Keep the sibling `adibou-carbou-native` with its dependencies installed, or set `CARBOU_NATIVE` to its absolute path. Packaging runs Vite and puts the static build in `dist/carbou`. Restart `scripts/server.py` with the usual settings. It builds the case-insensitive `/gamedata/INDEX` at startup. No Vite server is required.

On the Sciences map, leave help with the door if the cursor shows `?`. Tap the car, select a level if prompted, then drive. Confirm Ville to open the town. The driving door and Oui return to the map. Leave Sciences normally to save totals.

Proof: `proof/round-trip.jpg`, `proof/events.jsonl`, `proof/{before,after}-reload.txt`. WebKit, 1024×768, DPR 2. Original is the default. The optional Remaster switch increases memory. Physical iPad testing remains open.
