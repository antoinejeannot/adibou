// Remote error reporter (debug aid, tailnet-only). Sends console output, errors and
// memory size to POST /__log on scripts/server.py, which appends to .run/client.log.
// To remove: delete this file, its <script> line in config/head-inject.html, and
// do_POST in scripts/server.py.
(function () {
  var sid = Math.random().toString(36).slice(2, 8), queue = [], sent = 0, MAX = 3000;
  function mem() {
    try { return window.HEAP8 ? Math.round(HEAP8.length / 1048576) : null; } catch (e) { return null; }
  }
  function push(level, args) {
    if (sent + queue.length >= MAX) return;
    var msg = Array.prototype.map.call(args, function (a) {
      if (a instanceof Error) return a.name + ": " + a.message + "\n" + (a.stack || "");
      if (typeof a === "object") { try { return JSON.stringify(a); } catch (e) { return String(a); } }
      return String(a);
    }).join(" ");
    queue.push({ t: new Date().toISOString(), lvl: level, msg: msg.slice(0, 4000), wasmMB: mem() });
    if (level === "error" || level === "fatal") flush();
  }
  function flush() {
    if (!queue.length) return;
    // The server takes at most 64 KB per POST: send batches of about 40 KB (UTF-8 bytes).
    var batch = [], bytes = 0, enc = new TextEncoder();
    while (queue.length && (batch.length === 0 || bytes < 40000)) {
      bytes += enc.encode(JSON.stringify(queue[0])).length; batch.push(queue.shift());
    }
    if (queue.length) setTimeout(flush, 0);
    var body = JSON.stringify({ sid: sid, href: location.href, vw: innerWidth + "x" + innerHeight, entries: batch });
    sent += batch.length;
    try { fetch("__log", { method: "POST", body: body, keepalive: body.length < 60000, headers: { "Content-Type": "application/json" } }).catch(function () {}); } catch (e) {}
  }
  ["log", "warn", "error"].forEach(function (lvl) {
    var orig = console[lvl];
    console[lvl] = function () { push(lvl, arguments); return orig.apply(console, arguments); };
  });
  window.addEventListener("error", function (e) {
    push("fatal", ["window.error: " + e.message + " @ " + e.filename + ":" + e.lineno + ":" + e.colno, e.error || ""]);
  });
  window.addEventListener("unhandledrejection", function (e) { push("fatal", ["unhandledrejection:", e.reason]); });
  setInterval(function () {
    push("info", ["heartbeat", window.__audioKeepalive ? window.__audioKeepalive() : null]); flush();
  }, 15000);
  // Timer gaps: the page's timers did not run for a while (throttled, frozen, or tab hidden).
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now(), gap = now - lastTick;
    lastTick = now;
    if (gap > 2500) push("warn", ["timer gap " + gap + " ms (hidden=" + document.hidden + ")"]);
  }, 1000);
  setInterval(flush, 2000);
  window.addEventListener("pagehide", flush);
  push("info", ["page start", navigator.userAgent]);
})();
