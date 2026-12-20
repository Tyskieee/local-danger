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

test("live share create/update/get/stop", async () => {
  const port = 3400 + Math.floor(Math.random() * 500);
  const proc = spawn(["bun", "server.js"], {
    env: { ...process.env, PORT: String(port) },
    stdout: "pipe",
    stderr: "pipe",
  });
  try {
    await waitForServer(port);
    const create = await fetch(`http://127.0.0.1:${port}/api/live-share`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId: "abc12345", lat: 14.6, lng: 121.0 }),
    });
    expect(create.status).toBe(201);
    const { token } = await create.json();
    expect(typeof token).toBe("string");

    const upd = await fetch(`http://127.0.0.1:${port}/api/live-share/${encodeURIComponent(token)}/update`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId: "abc12345", lat: 14.7, lng: 121.1 }),
    });
    expect(upd.status).toBe(200);

    const get = await fetch(`http://127.0.0.1:${port}/api/live-share/${encodeURIComponent(token)}`);
    const g = await get.json();
    expect(g.lat).toBeCloseTo(14.7, 4);

    const stop = await fetch(`http://127.0.0.1:${port}/api/live-share/${encodeURIComponent(token)}/stop`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId: "abc12345" }),
    });
    expect(stop.status).toBe(200);

    const get2 = await fetch(`http://127.0.0.1:${port}/api/live-share/${encodeURIComponent(token)}`);
    expect(get2.status).toBe(404);
  } finally {
    proc.kill();
  }
});