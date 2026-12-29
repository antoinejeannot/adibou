// Audio keep-alive for iOS/WebKit.
// The game waits for sounds to end, and ScummVM's mixer only advances when Web Audio asks
// SDL3 for samples (ScriptProcessorNode.onaudioprocess). iOS puts the AudioContext in
// "interrupted" or "suspended" state (lock, notification, silent switch, another app's audio...),
// and Emscripten resumes it only once, on the first input, and only from "suspended".
// Then the mixer stops and the game freezes until the tab goes to the background and back.
// Fix: (1) try resume() on every input and state change; (2) while the real callback is stale,
// feed the mixer from a wall-clock timer with a throwaway buffer, so game time never stops.
(function () {
  var node = null, ctx = null, play = null, orig = null, lastReal = 0, channels = 2, buf = null, pumping = false, lastFed = 0, pumps = 0, reals = 0;

  function resume() {
    if (ctx && ctx.state !== "running" && ctx.state !== "closed") ctx.resume().catch(function () {});
  }

  function hook() {
    var S = window.Module && Module.SDL3;
    var n = S && S.audio_playback && S.audio_playback.scriptProcessorNode;
    if (!n || n === node || !n.onaudioprocess) return;
    node = n; ctx = S.audioContext; play = S.audio_playback; orig = n.onaudioprocess; buf = null;
    n.onaudioprocess = function (e) {
      lastReal = performance.now(); reals++;
      channels = e.outputBuffer.numberOfChannels;
      return orig.call(this, e);
    };
    console.log("audio: hooked, state=" + ctx.state + " bufferSize=" + n.bufferSize + " rate=" + ctx.sampleRate);
    ctx.addEventListener("statechange", function () {
      console.log("audio: state -> " + ctx.state + " (hidden=" + document.hidden + ")");
      resume();
    });
    resume();
  }

  ["touchstart", "touchend", "pointerdown", "mousedown", "keydown"].forEach(function (t) {
    window.addEventListener(t, resume, { capture: true, passive: true });
  });
  document.addEventListener("visibilitychange", function () {
    console.log("audio: visibility " + document.visibilityState + ", state=" + (ctx && ctx.state));
    if (!document.hidden) resume();
  });

  var disabled = /[?&]nopump=1/.test(location.search);   // test switch: ?nopump=1 turns the pump off
  setInterval(function () {
    hook();
    if (!node || document.hidden || disabled) return;
    var ms = node.bufferSize / ctx.sampleRate * 1000;
    // Pump only when the browser really stopped asking for audio: the context is not running,
    // or it is "running" but silent for more than 1 s. A busy main thread (scene loading) also
    // delays callbacks by a few hundred ms; pumping then would throw away real speech.
    // SDL runs its own silence timer when the context starts suspended: never pump on top of it.
    var since = performance.now() - lastReal;
    var stale = play.silenceTimer === undefined && (ctx.state !== "running" ? since > 4 * ms : since > 1000);
    var now = performance.now();
    if (stale !== pumping) {
      pumping = stale;
      lastFed = now - ms;
      console.log("audio: " + (stale ? "callback stalled, pumping silence" : "callback back, pump off") + " (state=" + ctx.state + ")");
    }
    if (!stale) return;
    if (!buf || buf.numberOfChannels !== channels) buf = ctx.createBuffer(channels, node.bufferSize, ctx.sampleRate);
    // One buffer per `ms` of wall-clock time; at most 4 per tick to catch up after a slow tick.
    lastFed = Math.max(lastFed, now - 4 * ms);
    for (var i = 0; i < 4 && now - lastFed >= ms; i++) {
      lastFed += ms;
      pumps++;
      orig.call(node, { outputBuffer: buf });
    }
  }, 20);

  window.__audioKeepalive = function () {
    return { state: ctx && ctx.state, pumping: pumping, pumps: pumps, reals: reals };
  };
})();
