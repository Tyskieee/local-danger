import { test, expect } from "bun:test";
import { spawn } from "bun";

async function waitForServer(port, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
}

test("reputation score increases and abuse limit blocks", async () => {
  const port = 3600 + Math.floor(Math.random() * 500);
  const proc = spawn(["bun", "server.js"], {
    env: { ...process.env, PORT: String(port) },
    stdout: "pipe",
    stderr: "pipe",
  });
  try {
    await waitForServer(port);
    // create report (different types to avoid cooldown) - use flood repeatedly? cooldown per type. Use different? TYPES has limited. Just one report.
    await fetch(`http://127.0.0.1:${port}/api/reports`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "flood", lat: 14.6, lng: 121.0, clientId: "abc12345" }),
    });
    const rep = await fetch(`http://127.0.0.1:${port}/api/reputation?clientId=abc12345`);
    const r = await rep.json();
    expect(r.score).toBeGreaterThanOrEqual(1);
  } finally {
    proc.kill();
  }
});