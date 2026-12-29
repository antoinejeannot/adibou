import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { basename, join } from "node:path";

export async function productionRoutes(page) {
  const origin = "http://127.0.0.1:8737";
  await page.route(url => url.origin === origin && url.pathname === "/game.html",
    r => r.fulfill({ path: "dist/game.html", contentType: "text/html" }));
  for (const asset of readdirSync("dist/assets").filter(name => name.endsWith(".js"))) {
    await page.route(origin + "/assets/" + asset, r => r.fulfill({
      path: join("dist/assets", basename(asset)), contentType: "application/javascript",
    }));
  }
}

export function webkitMemory(serverPid, rows) {
  const ui = rows.find(p => (p.parent === serverPid || p.pid === serverPid) && p.path.endsWith("/MacOS/Playwright"));
  if (!ui) throw Error(`Missing WebKit UI process for launchServer PID ${serverPid}`);
  // XPC processes are parented to launchd. This domain belongs to this UI process alone.
  const domain = execFileSync("launchctl", ["print", `pid/${ui.pid}`], { encoding: "utf8" });
  const processes = [{ ...ui, role: "UI" }];
  for (const match of domain.matchAll(/^\s*(\d+)\s+\S+\s+com\.apple\.WebKit\.(WebContent|GPU|Networking)(?:\.[\w-]+)?\s*$/gm)) {
    if (+match[1] === 0) continue;
    const row = rows.find(p => p.pid === +match[1] && p.path.includes(`/MacOS/com.apple.WebKit.${match[2]}`));
    if (!row) throw Error(`WebKit process changed during RSS snapshot: ${match[1]}`);
    processes.push({ ...row, role: match[2] });
  }
  if (processes.filter(p => p.role === "WebContent").length !== 1) throw Error("Ambiguous page WebContent PID");
  return { unit: "KiB RSS (ps rss), not JS heap", uiDomain: `pid/${ui.pid}`, processes };
}

// Evaluate in the page. Three.js renders synchronously into the default framebuffer.
export function changedFrameProbe({ durationMs, width = 64, height = 64 }) {
  const renderer = window.carbou.renderer;
  const gl = renderer.getContext();
  const x = Math.floor((gl.drawingBufferWidth - width) / 2);
  const y = Math.floor(gl.drawingBufferHeight * .60 - height / 2);
  const pixels = new Uint8Array(width * height * 4);
  const previous = new Uint8Array(pixels.length);
  const render = renderer.render;
  let first, frames = 0, changed = 0, readbackMs = 0;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      renderer.render = render;
      reject(Error("Timed out waiting for rendered frames"));
    }, durationMs + 5000);
    renderer.render = function (...args) {
      const result = render.apply(this, args);
      if (gl.getParameter(gl.FRAMEBUFFER_BINDING) !== null) return result;
      const now = performance.now();
      first ??= now;
      gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      readbackMs += performance.now() - now;
      if (frames && pixels.some((v, i) => v !== previous[i])) changed++;
      previous.set(pixels);
      frames++;
      const elapsedMs = now - first;
      if (elapsedMs >= durationMs) {
        clearTimeout(timeout);
        renderer.render = render;
        const error = gl.getError();
        if (error || gl.isContextLost()) reject(Error(`WebGL readback failed: ${error}`));
        else resolve({ frames, changed, elapsedMs, changedFPS: changed * 1000 / elapsedMs,
          readbackMs, regionFromBottomLeft: { x, y, width, height },
          caveat: "Synchronous GPU readback can reduce FPS. Changes outside the sampled region are not counted. This measures rendered pixels, not compositor presentation." });
      }
      return result;
    };
  });
}
