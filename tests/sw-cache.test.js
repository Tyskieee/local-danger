import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

test("sw cache covers all local scripts and styles", () => {
  const html = readFileSync("public/index.html", "utf8");
  const sw = readFileSync("public/sw.js", "utf8");
  const localAssets = new Set();
  const srcRe = /src="(\/[^"]+)"/g;
  const hrefRe = /href="(\/[^"]+)"/g;
  let m;
  while ((m = srcRe.exec(html))) localAssets.add(m[1]);
  while ((m = hrefRe.exec(html))) {
    const p = m[1];
    if (p.endsWith(".css") || p.endsWith(".js") || p === "/manifest.json" || p === "/") localAssets.add(p);
  }
  // Extract SHELL array contents.
  const shellMatch = sw.match(/const SHELL = \[([^\]]+)\]/);
  expect(shellMatch).toBeTruthy();
  const shell = shellMatch[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
  const shellSet = new Set(shell);
  for (const asset of localAssets) {
    if (asset === "/icon.svg") continue;
    expect(shellSet.has(asset)).toBe(true);
  }
});