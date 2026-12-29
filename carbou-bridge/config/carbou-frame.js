// Keep PHO values out of the URL and HTTP logs.
if (window.frameElement) {
  window.carbouPho = frameElement.dataset.pho;
  const notify = type => parent.postMessage({ type }, location.origin);
  const fail = () => notify("carbou-failed");
  addEventListener("error", fail);
  addEventListener("unhandledrejection", fail);
  addEventListener("webglcontextlost", fail, true);
  function ready() {
    if (window.carbou?.renderer.info.render.frame) notify("carbou-ready");
    else requestAnimationFrame(ready);
  }
  requestAnimationFrame(ready);
}
