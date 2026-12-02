// Creates the owner account through the admin API (works even when sign-ups are closed).
// Usage: APP_URL=https://habits.example.com ADMIN_API_TOKEN=... OWNER_USERNAME=samrat OWNER_PASSWORD=... npm run create-owner
// Remove OWNER_PASSWORD from your shell/environment afterwards.
const { APP_URL = "http://localhost:8788", ADMIN_API_TOKEN, OWNER_USERNAME, OWNER_PASSWORD, OWNER_TIMEZONE } = process.env;
if (!ADMIN_API_TOKEN || !OWNER_USERNAME || !OWNER_PASSWORD) {
  console.error("Set ADMIN_API_TOKEN, OWNER_USERNAME and OWNER_PASSWORD (and APP_URL for production).");
  process.exit(1);
}
const res = await fetch(new URL("/steady/api/admin/users", APP_URL), {
  method: "POST",
  headers: { Authorization: `Bearer ${ADMIN_API_TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ username: OWNER_USERNAME, password: OWNER_PASSWORD, timezone: OWNER_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone }),
});
const data = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`Failed (${res.status}): ${data.error?.message ?? "unknown error"}`);
  process.exit(1);
}
console.log(`Created ${data.username}.`);
console.log(`Recovery key (shown once, save it now): ${data.recoveryKey}`);
console.log("Now remove OWNER_PASSWORD from your environment.");
