// Keep PHO values out of the URL and HTTP logs.
if (window.frameElement) {
  window.carbouPho = frameElement.dataset.pho;
  const notify = (type, reason) => parent.postMessage({ type, reason }, location.origin);
  // The reason goes to the host page, whose remote log records it.
  const fail = e => notify("carbou-failed", `${e.type}: ${e.message || e.reason || ""} ${e.error?.stack || e.reason?.stack || ""}`.slice(0, 1500));
  addEventListener("error", fail);
  addEventListener("unhandledrejection", fail);
  addEventListener("webglcontextlost", fail, true);
  function ready() {
    if (window.carbou?.renderer.info.render.frame) notify("carbou-ready");
    else requestAnimationFrame(ready);
  }
  requestAnimationFrame(ready);
}
