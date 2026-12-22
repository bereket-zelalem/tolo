#!/usr/bin/env node
// Drives demo traffic against a running Tolo server: riders move, accept,
// pick up and deliver, and new orders arrive.
//   npm run simulate            (default http://localhost:3000, every 2 s)
//   APP_URL=http://host:3000 INTERVAL=1000 SPAWN=0.15 npm run simulate

const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const interval = Number(process.env.INTERVAL ?? 2000);
const spawn = process.env.SPAWN ?? "0.08";

console.log(`Simulating against ${base} every ${interval} ms. Ctrl+C to stop.`);
for (;;) {
  try {
    const res = await fetch(`${base}/api/dev/tick?spawn=${spawn}`, { method: "POST" });
    const { log = [], error } = await res.json();
    if (error) {
      console.error(error);
      process.exit(1);
    }
    for (const line of log) console.log(new Date().toLocaleTimeString(), line);
  } catch (err) {
    console.error("Server not reachable:", err.message);
  }
  await new Promise((r) => setTimeout(r, interval));
}
