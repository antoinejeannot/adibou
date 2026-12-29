// Called once by Gob 501. The interpreter stays suspended until the frame is removed.
window.runCarBou = function (pho) {
  // A child who never went to the garage has CouleurVoiture=-1, Essence=-1, EtatVoiture=-1. The EXE read them
  // unsigned (GetPrivateProfileIntA) and fell back to its defaults; the rewrite reads -1 and crashes on the colour.
  // Drop them so it uses its defaults (blue, full tank, intact car).
  pho = pho.replace(/^(?:CouleurVoiture|Essence|EtatVoiture|Klaxon)=-\d+\r\n/gm, "");
  return new Promise(resolve => {
    const canvas = document.getElementById("canvas");
    const width = canvas.width, height = canvas.height;
    const frame = document.createElement("iframe");
    frame.title = "Conduite";
    frame.dataset.pho = pho;
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0;background:#000;z-index:2147483647";
    const timer = setTimeout(() => finish(null), 45000);
    function finish(result) {
      if (!frame.isConnected) return;
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      frame.remove();
      canvas.width = width;
      canvas.height = height;
      canvas.focus({ preventScroll: true });
      window.dispatchEvent(new Event("resize"));
      resolve(result);
    }
    function receive({ origin, source, data }) {
      if (origin !== location.origin || source !== frame.contentWindow) return;
      if (data?.type === "carbou-ready") clearTimeout(timer);
      if (data?.type === "carbou-failed") {
        console.error("Conduite failed: " + data.reason);
        finish(null);
      }
      if (data?.type !== "carbou-exit") return;
      const raw = data.pho;
      const valid = typeof raw === "string" && raw.startsWith(pho) && raw.length < 1024 &&
        /^Temps=\d+\r\nEtatVoiture=\d+\r\nLieu=(?:[1-578]|51|666)\r\nEssence=\d+\r\nQuitteVolontaire=[01]\r\nNiveau=\d+\r\nDistance=\d+\.\d{2}\r\n$/.test(raw.slice(pho.length));
      finish(valid ? raw : null);
    }
    window.addEventListener("message", receive);
    frame.onerror = () => finish(null);
    frame.src = "/carbou/game.html";
    document.body.append(frame);
    // Drop SDL's multisampled drawing buffer while Asyncify holds the game state.
    canvas.width = 0;
    frame.focus();
  });
};
