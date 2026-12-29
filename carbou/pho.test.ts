import assert from "node:assert/strict";
import test from "node:test";
import { readDev } from "./src/game/pho";

test("negative [DEV] values read as 0, then FUN_0040f1a0's clamps apply (child who never visited the garage)", () => {
  const dev = readDev("[DEV]\r\nLieu=666\r\nFirstTime=0\r\nEssence=-1\r\nEtatVoiture=-1\r\nKlaxon=-1\r\nCouleurVoiture=-1\r\nNiveau=1\r\n");
  assert.equal(dev.couleur, 4); // 0 -> 4 (carbou.c:10847-10850)
  assert.equal(dev.essence, 100); // 0 -> 100 (carbou.c:10824-10828)
  assert.equal(dev.etatVoiture, 0); // no clamp (carbou.c:10832)
  assert.equal(dev.klaxon, 1); // 0 -> 1 (carbou.c:10834-10837)
  assert.equal(dev.slot, 1);
});

test("missing [DEV] keys take the GetPrivateProfileIntA defaults", () => {
  const dev = readDev("[DEV]\r\nLieu=3\r\n");
  assert.deepEqual([dev.essence, dev.etatVoiture, dev.klaxon, dev.couleur, dev.niveau], [10000, 100, 1, 4, 1]);
});
