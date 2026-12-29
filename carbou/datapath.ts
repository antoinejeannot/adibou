// Where the Sciences CD's CarBou data (APPLI_05/CONDUITE) is: $CARBOU_DATA, else the web player's copy next to
// this folder (`../web/` in the repository, `../adibou-web/` in the original working layout).
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SUB = "gamedata/adibou2/sciences/APPLI_05/CONDUITE";
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export const CARBOU_DATA =
  process.env.CARBOU_DATA ?? [here(`../web/${SUB}`), here(`../adibou-web/${SUB}`)].find((p) => existsSync(p)) ?? here(`../web/${SUB}`);
