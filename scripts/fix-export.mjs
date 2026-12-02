// Next 16 static export writes segment prefetch files as nested folders
// (today/__next.!KGFwcCk/today/__PAGE__.txt) while the client requests flat
// names (today/__next.!KGFwcCk.today.__PAGE__.txt). Write the flat copies so
// client navigation prefetches resolve on Cloudflare Pages instead of 404ing.
import { copyFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

let copied = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (name.startsWith("__next.")) flatten(dir, p);
    else walk(p);
  }
}
function flatten(parent, root) {
  const stack = [root];
  while (stack.length) {
    const d = stack.pop();
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) stack.push(p);
      else {
        copyFileSync(p, join(parent, relative(parent, p).split(sep).join(".")));
        copied++;
      }
    }
  }
}
walk("out");
console.log(`fix-export: wrote ${copied} flat prefetch files`);
