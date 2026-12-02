// Prints fresh secrets for .dev.vars / Cloudflare: CRON_SECRET, ADMIN_API_TOKEN and PROXY_SECRET.
import { randomBytes } from "node:crypto";

const secret = () => randomBytes(32).toString("base64url");
console.log(`CRON_SECRET=${secret()}`);
console.log(`ADMIN_API_TOKEN=${secret()}`);
console.log(`# PROXY_SECRET is only needed in production (shared with the portfolio gateway).`);
console.log(`# PROXY_SECRET=${secret()}`);
