// Prints fresh secrets for .dev.vars / Cloudflare: CRON_SECRET, ADMIN_API_TOKEN and a VAPID key pair.
import { createECDH, randomBytes } from "node:crypto";

const b64url = (b) => Buffer.from(b).toString("base64url");
const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
console.log(`CRON_SECRET=${b64url(randomBytes(32))}`);
console.log(`ADMIN_API_TOKEN=${b64url(randomBytes(32))}`);
console.log(`VAPID_PUBLIC_KEY=${b64url(ecdh.getPublicKey())}`);
console.log(`VAPID_PRIVATE_KEY=${b64url(ecdh.getPrivateKey())}`);
