// Every 15 minutes: POST the Steady tick (reminders, auto-freeze, demo cleanup).
const worker = {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      fetch(env.TICK_URL, { method: "POST", headers: { Authorization: `Bearer ${env.CRON_SECRET}` } }).then(async (r) => {
        if (!r.ok) console.error(`tick failed: ${r.status} ${await r.text()}`);
      }),
    );
  },
};

export default worker;
