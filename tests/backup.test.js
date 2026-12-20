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

test("export and import reports", async () => {
  const port = 3500 + Math.floor(Math.random() * 500);
  const dbPath = `${process.env.TMPDIR || process.env.TEMP || "/tmp"}/ld-backup-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`;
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
      body: JSON.stringify({ type: "flood", lat: 14.6, lng: 121.0, clientId }),
    });
    expect(reportRes.status).toBe(201);

    const exp = await fetch(`http://127.0.0.1:${port}/api/export`);
    const data = await exp.json();
    expect(Array.isArray(data.reports)).toBe(true);
    const mine = data.reports.filter((r) => r.client_id === clientId);
    expect(mine.length).toBeGreaterThanOrEqual(1);

    const imp = await fetch(`http://127.0.0.1:${port}/api/import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reports: mine }),
    });
    const r = await imp.json();
    expect(r.ok).toBe(true);
    expect(r.imported).toBeGreaterThanOrEqual(1);
  } finally {
    proc.kill();
    try { require("node:fs").unlinkSync(dbPath); } catch {}
    try { require("node:fs").unlinkSync(dbPath + "-wal"); } catch {}
    try { require("node:fs").unlinkSync(dbPath + "-shm"); } catch {}
  }
}, 30000);