// Starts an isolated local stack for end-to-end tests: fresh D1 state, migrations, Pages dev server.
import { execSync, spawn } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const PERSIST = ".wrangler/e2e";
rmSync(PERSIST, { recursive: true, force: true });
if (!existsSync(".dev.vars")) {
  const r = () => randomBytes(32).toString("base64url");
  writeFileSync(".dev.vars", `CRON_SECRET=${r()}\nADMIN_API_TOKEN=${r()}\nVAPID_SUBJECT=mailto:ci@example.com\n`);
}
execSync(`npx wrangler d1 migrations apply steady-db --local --persist-to ${PERSIST}`, { stdio: "inherit" });
const child = spawn(`npx wrangler pages dev out --port 8789 --persist-to ${PERSIST}`, { stdio: "inherit", shell: true });
const stop = () => child.kill();
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
