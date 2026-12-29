// Standalone play loop (not in the EXE): with no host bridge, an arrival at a place shows a card with the place's
// picture and Adibou's line about it, then drives on FROM that place. No reading needed: tap anywhere, or wait.
import { SLOTS, type ConduiteResult } from "./pho";

/** The next [DEV] block, from the exit's [Conduite] values. The door's "quit" restarts at the house (666). */
export function nextPho(c: ConduiteResult, dev: { klaxon: number; couleur: number; niveau: number }): string {
  const lieu = c.QuitteVolontaire === "1" || !SLOTS.some((s) => s.slot >= 1 && s.slot <= 8 && String(s.lieu) === c.Lieu) ? "666" : c.Lieu;
  // Refill on arrival: until punctures/fuel (2b item 2) bring the pump truck, a kid never starts a drive near empty.
  return `[DEV]\r\nLieu=${lieu}\r\nFirstTime=0\r\nEssence=10000\r\nEtatVoiture=${c.EtatVoiture}\r\n` +
    `Klaxon=${dev.klaxon}\r\nCouleurVoiture=${dev.couleur}\r\nNiveau=${dev.niveau}\r\n`;
}

export function showArrival(stage: HTMLElement, picture: HTMLCanvasElement | null, voice: () => Promise<unknown>, next: () => void) {
  const card = document.createElement("div");
  card.id = "arrival";
  Object.assign(card.style, {
    position: "absolute", inset: "0", zIndex: "10", display: "flex", flexDirection: "column", alignItems: "center",
    justifyContent: "center", gap: "4%", background: "rgba(16,40,96,0.94)", touchAction: "none",
  });
  if (picture) {
    Object.assign(picture.style, { position: "static", width: "62%", height: "auto", borderRadius: "18px", border: "6px solid #fff" });
    card.append(picture);
  }
  const go = document.createElement("div"); // a big green "play" disc
  Object.assign(go.style, {
    width: "16%", aspectRatio: "1", borderRadius: "50%", background: "#3fbf4a", border: "6px solid #fff",
    display: "grid", placeItems: "center", color: "#fff", font: "700 9vmin system-ui", animation: "none",
  });
  go.textContent = "▶";
  card.append(go);
  stage.append(card);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    next();
  };
  card.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    finish();
  });
  void voice().catch(() => {}).finally(() => setTimeout(finish, 2500)); // also goes on by itself
}
