// Run: bun scripts/fetch-traffic-signals.js
// Fetches real traffic signals for the served area and writes data/traffic-signals.json.
import { writeFileSync, mkdirSync } from "node:fs";

// South, West, North, East. Default: Metro Manila.
const BBOX = { south: 14.3, west: 120.8, north: 14.9, east: 121.2 };

const query = `[out:json][timeout:60];
node["highway"="traffic_signals"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
out;`;

const mirrors = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

async function fetchMirror(url) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "LocalDanger/1.0" },
    body: "data=" + encodeURIComponent(query),
    signal: AbortSignal.timeout(70000),
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const data = await res.json();
  return (data.elements || []).map((e) => ({ lat: e.lat, lng: e.lon }));
}

async function main() {
  for (const url of mirrors) {
    try {
      console.log("Trying", url);
      const raw = await fetchMirror(url);
      if (raw.length === 0) {
        console.log("No signals returned from", url);
        continue;
      }
      const seen = new Set();
      const signals = [];
      for (const s of raw) {
        const key = s.lat.toFixed(6) + "," + s.lng.toFixed(6);
        if (seen.has(key)) continue;
        seen.add(key);
        signals.push({ lat: s.lat, lng: s.lng });
      }
      mkdirSync("data", { recursive: true });
      writeFileSync("data/traffic-signals.json", JSON.stringify(signals, null, 2));
      console.log("Wrote", signals.length, "signals to data/traffic-signals.json");
      return;
    } catch (err) {
      console.log("Failed:", url, "-", err.message);
    }
  }
  console.error("All mirrors failed. No file written.");
  process.exit(1);
}

main();
