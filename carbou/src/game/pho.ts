// TEMP\CARBOU.PHO: the INI file through which Adibou (gob scripts) and CARBOU.EXE exchange state.
// Read side: FUN_0040f1a0 reads section [DEV]. Write side: FUN_0040f960 writes section [Conduite].
import { parseIni } from "../formats/text";

/** Module slots of the EXE (FUN_00421800): slot index -> MODULES.INI section and the "Lieu" id Adibou uses. */
export const SLOTS = [
  { slot: 0, section: "", lieu: 0 },
  { slot: 1, section: "Envi", lieu: 666 }, // 0x29a: Adibou's house (the garden)
  { slot: 2, section: "Ville", lieu: 3 },
  { slot: 3, section: "Chateau", lieu: 2 },
  { slot: 4, section: "Espace", lieu: 5 },
  { slot: 5, section: "Labo", lieu: 4 },
  { slot: 6, section: "Ferme", lieu: 1 },
  { slot: 7, section: "Garage", lieu: 51 }, // 0x33
  { slot: 8, section: "Circuit", lieu: 7 },
  { slot: 9, section: "", lieu: 8 },
] as const;

export interface DevState {
  lieu: number;
  slot: number; // SLOTS index whose id equals Lieu, 0 if none
  firstTime: number;
  essence: number;
  etatVoiture: number;
  klaxon: number;
  couleur: number; // 1 yellow, 2 red, 3 green, 4 blue
  niveau: number;
}

/** [DEV] with the EXE defaults and clamps (FUN_0040f1a0). */
export function readDev(phoText: string): DevState {
  const dev = parseIni(phoText).DEV ?? {};
  const int = (k: string, def: number) => {
    // GetPrivateProfileIntA: leading digits, default if none, and 0 for a negative value ("-1" from a child who
    // never visited the garage). FUN_0040f1a0 (carbou.c:10821-10853) then applies its clamps below.
    const v = parseInt(dev[k] ?? "", 10);
    return Number.isNaN(v) ? def : Math.max(0, v);
  };
  const lieu = int("Lieu", 0);
  let essence = int("Essence", 10000);
  if (essence === 0) essence = 100;
  let klaxon = int("Klaxon", 1);
  if (klaxon === 0 || klaxon > 10) klaxon = 1;
  let couleur = int("CouleurVoiture", 4);
  if (couleur === 0 || couleur > 4) couleur = 4;
  return {
    lieu,
    slot: SLOTS.find((s) => s.lieu === lieu)?.slot ?? 0,
    firstTime: int("FirstTime", 0),
    essence,
    etatVoiture: int("EtatVoiture", 100),
    klaxon,
    couleur,
    niveau: int("Niveau", 1),
  };
}

export interface ConduiteResult {
  Temps: string;
  EtatVoiture: string;
  Lieu: string;
  Essence: string;
  QuitteVolontaire: string;
  Niveau: string;
  Distance: string;
}

/** The profile writer strips leading spaces from FUN_0040f960's "%10.2f" Distance. */
export function conduiteValues(s: {
  tempsMs: number;
  etatVoiture: number;
  slot: number;
  essence: number;
  quitteVolontaire: number;
  niveau: number;
  distance: number;
}): ConduiteResult {
  return {
    Temps: String(s.tempsMs >>> 0),
    EtatVoiture: s.etatVoiture < 100 || s.tempsMs > 300000 ? "50" : "100",
    Lieu: String(SLOTS[s.slot]?.lieu ?? 0),
    Essence: String((s.essence === 0 ? 100 : s.essence) >>> 0),
    QuitteVolontaire: String(s.quitteVolontaire),
    Niveau: String(s.niveau),
    Distance: s.distance.toFixed(2),
  };
}

/** WritePrivateProfileStringA semantics: replace or append keys of [Conduite], keep everything else. */
export function writeConduite(phoText: string, v: ConduiteResult): string {
  const lines = phoText.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  let start = lines.findIndex((l) => l.trim().toLowerCase() === "[conduite]");
  if (start < 0) {
    lines.push("[CONDUITE]");
    start = lines.length - 1;
  }
  let end = lines.findIndex((l, i) => i > start && /^\s*\[/.test(l));
  if (end < 0) end = lines.length;
  for (const [k, val] of Object.entries(v)) {
    const i = lines.findIndex((l, j) => j > start && j < end && l.split("=")[0].trim().toLowerCase() === k.toLowerCase());
    if (i >= 0) lines[i] = `${k}=${val}`;
    else lines.splice(end++, 0, `${k}=${val}`);
  }
  return lines.join("\r\n") + "\r\n";
}
