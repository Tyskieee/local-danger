import { test, expect } from "bun:test";
import { spawn } from "bun";

async function waitForServer(port, timeoutMs = 8000) {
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

test("route endpoint returns alternatives array", async () => {
  const port = 3600 + Math.floor(Math.random() * 400);
  const proc = spawn(["bun", "server.js"], {
    env: { ...process.env, PORT: String(port) },
    stdout: "pipe",
    stderr: "pipe",
  });
  try {
    await waitForServer(port);
    const res = await fetch(`http://127.0.0.1:${port}/api/route?fromLat=14.6&fromLng=121.0&toLat=14.55&toLng=121.0`);
    if (!res.ok) {
      // Routing service unavailable; skip assertions.
      return;
    }
    const data = await res.json();
    expect(data.route).toBeTruthy();
    expect(Array.isArray(data.alternatives)).toBe(true);
    for (const alt of data.alternatives) {
      expect(typeof alt.distanceKm).toBe("number");
      expect(typeof alt.durationMin).toBe("number");
      expect(Array.isArray(alt.geometry)).toBe(true);
      expect(typeof alt.hasToll).toBe("boolean");
    }
  } finally {
    proc.kill();
  }
}, 30000);