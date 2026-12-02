// After `next build`: fix flat prefetch names, then move the export under
// out/steady/ so Cloudflare Pages serves it at /steady (Next.js basePath).
import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import "./fix-export.mjs";

const OUT = "out";
const KEEP_AT_ROOT = new Set(["_headers", "_routes.json", "steady"]);
const target = join(OUT, "steady");
if (!existsSync(target)) mkdirSync(target);
for (const name of readdirSync(OUT)) {
  if (KEEP_AT_ROOT.has(name)) continue;
  renameSync(join(OUT, name), join(target, name));
}
console.log("postbuild: export moved under out/steady");
