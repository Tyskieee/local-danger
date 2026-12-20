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

test("photo upload validates and stores", async () => {
  const port = 3200 + Math.floor(Math.random() * 500);
  const dbPath = `${process.env.TMPDIR || process.env.TEMP || "/tmp"}/ld-photo-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`;
  const proc = spawn(["bun", "server.js"], {
    env: { ...process.env, PORT: String(port), DB_PATH: dbPath },
    stdout: "pipe",
    stderr: "pipe",
  });
  try {
    await waitForServer(port);

    const clientId = `test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const reportRes = await fetch(`http://127.0.0.1:${port}/api/reports`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "power", lat: 14.6, lng: 121.0, clientId }),
    });
    const report = await reportRes.json();
    const id = report.id;

    const good = "data:image/png;base64," + Buffer.from("hello").toString("base64");
    let res = await fetch(`http://127.0.0.1:${port}/api/reports/${id}/photo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId, photo: good }),
    });
    expect(res.status).toBe(200);

    const summaryRes = await fetch(`http://127.0.0.1:${port}/api/summary?lat=14.6&lng=121.0&radius=5`);
    const summary = await summaryRes.json();
    const stored = summary.reports.find((r) => r.id === id);
    expect(stored && stored.photo).toBe(good);

    const big = "data:image/png;base64," + "A".repeat(210000);
    res = await fetch(`http://127.0.0.1:${port}/api/reports/${id}/photo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId, photo: big }),
    });
    expect(res.status).toBe(400);

    const bad = await fetch(`http://127.0.0.1:${port}/api/reports/${id}/photo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId, photo: "not-an-image" }),
    });
    expect(bad.status).toBe(400);
  } finally {
    proc.kill();
    try { require("node:fs").unlinkSync(dbPath); } catch {}
    try { require("node:fs").unlinkSync(dbPath + "-wal"); } catch {}
    try { require("node:fs").unlinkSync(dbPath + "-shm"); } catch {}
  }
}, 30000);