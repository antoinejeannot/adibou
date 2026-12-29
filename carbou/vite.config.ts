import { defineConfig, type Plugin } from "vite";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { CARBOU_DATA } from "./datapath";

// The original game data stays where it is (read-only). The dev server exposes it under /gamedata/,
// with case-insensitive lookup (the game uses mixed-case paths like "Models\\route.ddd").
const GAMEDATA = CARBOU_DATA;

function gamedata(): Plugin {
  const index = new Map<string, string>();
  const walk = (dir: string, rel: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const r = rel ? `${rel}/${name}` : name;
      if (statSync(p).isDirectory()) walk(p, r);
      else index.set(r.toUpperCase(), p);
    }
  };
  walk(GAMEDATA, "");
  return {
    name: "carbou-gamedata",
    configureServer(server) {
      server.middlewares.use("/gamedata/", (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? "").split("?")[0]).replace(/^\/+/, "").replace(/\\/g, "/");
        if (rel === "" || rel === "INDEX") {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify([...index.keys()]));
          return;
        }
        const p = index.get(rel.toUpperCase());
        if (!p) return next();
        res.setHeader("content-type", "application/octet-stream");
        res.setHeader("cache-control", "max-age=3600");
        createReadStream(p).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [gamedata()],
  build: {
    target: "es2022",
    rollupOptions: { input: ["index.html", "game.html"] },
  },
  server: { host: "127.0.0.1", port: 8737, strictPort: true },
});
