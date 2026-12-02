// Creates a local account filled with the demo data set, for development.
// Needs `npm run preview` (or pages:dev) running, and ADMIN_API_TOKEN from .dev.vars.
// Usage: npm run seed:local   →  logs in as localdev / calm-river-stone-42 (or SEED_USERNAME / SEED_PASSWORD)
import { readFileSync } from "node:fs";

const vars = Object.fromEntries(
  readFileSync(".dev.vars", "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const base = process.env.APP_URL || "http://localhost:8788";
const username = process.env.SEED_USERNAME || "localdev";
const password = process.env.SEED_PASSWORD || "calm-river-stone-42";
const auth = { Authorization: `Bearer ${vars.ADMIN_API_TOKEN}`, "Content-Type": "application/json" };

const created = await fetch(`${base}/steady/api/admin/users`, { method: "POST", headers: auth, body: JSON.stringify({ username, password, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
if (!created.ok) {
  console.error(`Couldn't create ${username}: ${(await created.json()).error?.message}`);
  process.exit(1);
}
const list = await (await fetch(`${base}/steady/api/admin/users?q=${username}`, { headers: auth })).json();
const user = list.users.find((u) => u.username === username);
const seeded = await fetch(`${base}/steady/api/admin/users/${user.id}/seed`, { method: "POST", headers: auth });
if (!seeded.ok) {
  console.error("Seeding failed.");
  process.exit(1);
}
console.log(`Seeded ${username}. Log in at ${base}/steady/login with ${username} / ${password}`);
