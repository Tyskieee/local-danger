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

test("admin delete requires token and deletes report", async () => {
  const port = 3600 + Math.floor(Math.random() * 500);
  const dbPath = `${process.env.TMPDIR || process.env.TEMP || "/tmp"}/ld-admin-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`;
  const proc = spawn(["bun", "server.js"], {
    env: { ...process.env, PORT: String(port), DB_PATH: dbPath, ADMIN_TOKEN: "secret123" },
    stdout: "pipe",
    stderr: "pipe",
  });
  try {
    await waitForServer(port);
    const reportRes = await fetch(`http://127.0.0.1:${port}/api/reports`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "flood", lat: 14.6, lng: 121.0, clientId: `c-${Date.now()}` }),
    });
    const report = await reportRes.json();
    const id = report.id;

    // No token -> 403
    const noToken = await fetch(`http://127.0.0.1:${port}/api/admin/reports/${id}`, { method: "DELETE" });
    expect(noToken.status).toBe(403);

    // Wrong token -> 403
    const wrong = await fetch(`http://127.0.0.1:${port}/api/admin/reports/${id}`, {
      method: "DELETE",
      headers: { "x-admin-token": "wrong" },
    });
    expect(wrong.status).toBe(403);

    // Correct token -> ok
    const ok = await fetch(`http://127.0.0.1:${port}/api/admin/reports/${id}`, {
      method: "DELETE",
      headers: { "x-admin-token": "secret123" },
    });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.ok).toBe(true);
  } finally {
    proc.kill();
    try { require("node:fs").unlinkSync(dbPath); } catch {}
    try { require("node:fs").unlinkSync(dbPath + "-wal"); } catch {}
    try { require("node:fs").unlinkSync(dbPath + "-shm"); } catch {}
  }
}, 30000);