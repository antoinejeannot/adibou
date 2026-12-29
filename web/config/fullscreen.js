// Full screen, so a child stays in the game. A page cannot lock itself; this does what it can:
// - a faint button (top right corner, or in the black bar beside the 4:3 game) puts the whole page
//   (game, keyboard button, microphone overlay) in full screen. Hidden while in full screen, in the
//   installed app (already full screen) and where the API is missing (iPhone Safari);
// - in full screen, Chromium's keyboard lock sends Esc and Cmd/Ctrl shortcuts to the game
//   (a long press on Esc still exits: that is the parents' way out);
// - no long-press menu and no pinch zoom (Safari ignores user-scalable=no; see also touch-action).
(function () {
  var d = document, root = d.documentElement, btn = null;
  var req = root.requestFullscreen || root.webkitRequestFullscreen;
  var app = window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone;
  function inFs() { return !!(d.fullscreenElement || d.webkitFullscreenElement); }
  d.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  d.addEventListener("gesturestart", function (e) { e.preventDefault(); });
  function changed() {
    if (inFs() && navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock().catch(function () {});
    if (btn) btn.style.display = inFs() ? "none" : "";
    window.dispatchEvent(new Event("resize")); // SDL re-reads the canvas size
  }
  d.addEventListener("fullscreenchange", changed);
  d.addEventListener("webkitfullscreenchange", changed);
  if (!req || app) return;
  function go(e) {
    e.preventDefault(); e.stopPropagation();
    try { var p = req.call(root); if (p && p.catch) p.catch(function () {}); } catch (x) {}
  }
  window.addEventListener("DOMContentLoaded", function () {
    btn = d.createElement("button");
    btn.id = "fs-btn"; btn.type = "button"; btn.textContent = "⛶"; btn.setAttribute("aria-label", "Plein écran");
    btn.style.cssText = "position:fixed;z-index:10;width:44px;height:44px;border-radius:22px;border:0;padding:0;" +
      "background:rgba(255,255,255,.35);color:#000;font-size:26px;line-height:44px;touch-action:manipulation";
    // Same rule as the keyboard button: in the black bar when there is room, else a faint corner
    // button over scenery (game x 606-634, y 4-32 on a 4:3 screen: sky or leaves in every hub).
    function place() {
      var bar = (window.innerWidth - window.innerHeight * 4 / 3) / 2, inBar = bar >= 56;
      btn.style.right = inBar ? Math.round((bar - 44) / 2) + "px" : "6px";
      btn.style.top = inBar ? "calc(50% - 22px)" : "6px";
      btn.style.opacity = inBar ? ".8" : ".4";
    }
    btn.addEventListener("click", go);
    btn.addEventListener("touchend", go); // SDL cancels the click of a touch
    window.addEventListener("resize", place); place();
    d.body.appendChild(btn);
  });
})();
