import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, normalize, extname, sep } from "node:path";
import { officialReports, officialHazardsForRoute } from "./official.js";
import { validClientId, createRateLimiter } from "./rate-limit.js";
import { distanceToPolylineMeters, countSignalsNearRoute, applyTrafficLightPenalty } from "./geo.js";

const PORT = Number(process.env.PORT || 3000);
const HOST = "127.0.0.1";
const ROOT = import.meta.dir;
const PUBLIC_DIR = join(ROOT, "public");
const DATA_DIR = process.env.DATA_DIR || join(ROOT, "data");

const UTILITY_TYPES = ["power", "water", "internet", "mobile"];
const HAZARD_TYPES = ["flood", "traffic", "roadworks", "closure", "accident", "hazard"];
const TYPES = [...UTILITY_TYPES, ...HAZARD_TYPES];
const EARTH_RADIUS_KM = 6371;

// Avoidance radius for each road hazard type, in km.
const HAZARD_AVOID_KM = {
  flood: 0.6,
  traffic: 0.35,
  roadworks: 0.3,
  closure: 0.45,
  accident: 0.4,
  hazard: 0.35,
};

const WINDOW_MS = 3 * 60 * 60 * 1000; // reports count for 3 hours
const REPORT_TTL_MS = 24 * 60 * 60 * 1000; // delete old rows after 1 day
const SOS_TTL_MS = 24 * 60 * 60 * 1000; // delete old SOS rows after 1 day
const COOLDOWN_MS = 15 * 60 * 1000; // one report per type per person per 15 min
const DEFAULT_RADIUS_KM = 5;
const MAX_RADIUS_KM = 25;

const ROUTING_URL =
  process.env.ROUTING_URL || "https://valhalla1.openstreetmap.de/route";
const ROUTE_TIMEOUT_MS = 8000;
const GEOCODE_URL = process.env.GEOCODE_URL || "https://photon.komoot.io/api/";
const REVERSE_GEOCODE_URL =
  process.env.REVERSE_GEOCODE_URL || GEOCODE_URL.replace(/\/api\/?$/, "/reverse");
const GEOCODE_TIMEOUT_MS = 6000;
const GEOCODE_LIMIT = 5;
const REVERSE_CACHE_TTL_MS = 10 * 60 * 1000;
const reverseCache = new Map();
const MAX_ROUTE_STEPS = 40;
const HAZARD_POLYGON_SIDES = 16;
const ROUTE_CANDIDATE_MARGIN_KM = 2.0;
const MIN_ROUTE_KM = 0.05;
const HAZARD_ENDPOINT_MARGIN_KM = 0.05;
const HAZARD_CLEARANCE_FACTOR = 0.98;
// Road works this close to the final route add a delay warning.
const ROADWORK_NOTICE_KM = 0.3;
// Official road works are avoided with this radius, in km.
const OFFICIAL_AVOID_KM = {
  closure: HAZARD_AVOID_KM.closure,
  roadworks: HAZARD_AVOID_KM.roadworks,
};
// All hazards this close to a route are plotted on the map.
const ROUTE_HAZARD_RADIUS_KM = 5;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

// ---------- Database ----------
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.DB_PATH || join(DATA_DIR, "outages.sqlite");
const db = new Database(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    utility TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    client_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    resolved_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS votes (
    report_id INTEGER NOT NULL,
    client_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (report_id, client_id, kind)
  );
  CREATE INDEX IF NOT EXISTS idx_reports_active ON reports(created_at, resolved_at);
  CREATE TABLE IF NOT EXISTS sos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    resolved_at INTEGER,
    resolved_by TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_sos_active ON sos(resolved_at, updated_at);
`);
try { db.exec("ALTER TABLE reports ADD COLUMN photo TEXT;"); } catch (e) {}
db.exec(`
  CREATE TABLE IF NOT EXISTS sos_acks (
    sos_id INTEGER NOT NULL,
    client_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (sos_id, client_id)
  );
  CREATE TABLE IF NOT EXISTS sos_responders (
    sos_id INTEGER NOT NULL,
    client_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (sos_id, client_id)
  );
  CREATE TABLE IF NOT EXISTS live_shares (
    token TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    stopped_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS client_reputation (
    client_id TEXT PRIMARY KEY,
    score INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
`);

const q = {
  insertReport: db.query(
    "INSERT INTO reports (utility, lat, lng, client_id, created_at) VALUES (?, ?, ?, ?, ?)"
  ),
  reportById: db.query("SELECT * FROM reports WHERE id = ?"),
  updateReportPhoto: db.query("UPDATE reports SET photo = ? WHERE id = ?"),
  recentByClient: db.query(
    "SELECT * FROM reports WHERE client_id = ? AND utility = ? AND resolved_at IS NULL AND created_at >= ? ORDER BY created_at DESC LIMIT 1"
  ),
  activeSince: db.query(
    "SELECT * FROM reports WHERE resolved_at IS NULL AND created_at >= ? ORDER BY created_at DESC"
  ),
  insertVote: db.query(
    "INSERT OR IGNORE INTO votes (report_id, client_id, kind, created_at) VALUES (?, ?, ?, ?)"
  ),
  voteCounts: db.query(
    "SELECT kind, COUNT(*) AS n FROM votes WHERE report_id = ? GROUP BY kind"
  ),
  votesByClient: db.query(
    "SELECT v.report_id, v.kind FROM votes v JOIN reports r ON r.id = v.report_id WHERE v.client_id = ? AND r.resolved_at IS NULL AND r.created_at >= ?"
  ),
  setResolved: db.query(
    "UPDATE reports SET resolved_at = ? WHERE id = ? AND resolved_at IS NULL"
  ),
  pruneReports: db.query("DELETE FROM reports WHERE created_at < ?"),
  deleteReport: db.query("DELETE FROM reports WHERE id = ?"),
  pruneVotes: db.query("DELETE FROM votes WHERE report_id NOT IN (SELECT id FROM reports)"),
  insertSos: db.query(
    "INSERT INTO sos (client_id, lat, lng, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
  ),
  sosById: db.query("SELECT * FROM sos WHERE id = ?"),
  activeSosByClient: db.query(
    "SELECT * FROM sos WHERE client_id = ? AND resolved_at IS NULL AND updated_at >= ? ORDER BY id DESC LIMIT 1"
  ),
  activeSos: db.query(
    "SELECT * FROM sos WHERE resolved_at IS NULL AND updated_at >= ? ORDER BY created_at DESC"
  ),
  updateSosLocation: db.query(
    "UPDATE sos SET lat = ?, lng = ?, updated_at = ? WHERE id = ? AND resolved_at IS NULL"
  ),
  resolveSos: db.query(
    "UPDATE sos SET resolved_at = ?, resolved_by = ? WHERE id = ? AND resolved_at IS NULL"
  ),
  pruneSos: db.query("DELETE FROM sos WHERE updated_at < ?"),
  insertSosAck: db.query(
    "INSERT OR IGNORE INTO sos_acks (sos_id, client_id, created_at) VALUES (?, ?, ?)"
  ),
  sosAcks: db.query("SELECT client_id FROM sos_acks WHERE sos_id = ?"),
  sosSenderAck: db.query(
    "SELECT COUNT(*) AS n FROM sos_acks WHERE sos_id = ? AND client_id = ?"
  ),
  sosOtherAck: db.query(
    "SELECT COUNT(*) AS n FROM sos_acks WHERE sos_id = ? AND client_id <> ?"
  ),
  pruneSosAcks: db.query("DELETE FROM sos_acks WHERE sos_id NOT IN (SELECT id FROM sos)"),
  insertSosResponder: db.query(
    "INSERT OR IGNORE INTO sos_responders (sos_id, client_id, created_at) VALUES (?, ?, ?)"
  ),
  deleteSosResponder: db.query(
    "DELETE FROM sos_responders WHERE sos_id = ? AND client_id = ?"
  ),
  sosResponderRows: db.query(
    "SELECT client_id, created_at FROM sos_responders WHERE sos_id = ? ORDER BY created_at ASC"
  ),
  pruneSosResponders: db.query(
    "DELETE FROM sos_responders WHERE sos_id NOT IN (SELECT id FROM sos)"
  ),
  insertLiveShare: db.query(
    "INSERT INTO live_shares (token, client_id, lat, lng, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
  ),
  liveShareByToken: db.query("SELECT * FROM live_shares WHERE token = ?"),
  liveSharesByClient: db.query(
    "SELECT * FROM live_shares WHERE client_id = ? AND stopped_at IS NULL ORDER BY created_at DESC"
  ),
  updateLiveShare: db.query(
    "UPDATE live_shares SET lat = ?, lng = ?, updated_at = ? WHERE token = ? AND stopped_at IS NULL"
  ),
  stopLiveShare: db.query(
    "UPDATE live_shares SET stopped_at = ?, updated_at = ? WHERE token = ? AND stopped_at IS NULL"
  ),
  pruneLiveShares: db.query("DELETE FROM live_shares WHERE updated_at < ?"),
  upsertReputation: db.query(
    "INSERT INTO client_reputation (client_id, score, updated_at) VALUES (?, ?, ?) ON CONFLICT(client_id) DO UPDATE SET score = score + ?, updated_at = ?"
  ),
  getReputation: db.query("SELECT score FROM client_reputation WHERE client_id = ?"),
  recentReportsByClientHour: db.query(
    "SELECT COUNT(*) AS n FROM reports WHERE client_id = ? AND created_at >= ?"
  ),
};

// ---------- Helpers ----------
function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function round5(n) {
  return Math.round(n * 100000) / 100000;
}

function routeCoordSet(r) {
  const set = new Set();
  for (const c of (r && r.coords) || []) {
    if (!Array.isArray(c) || c.length < 2) continue;
    set.add(`${Math.round(c[1] * 1000)},${Math.round(c[0] * 1000)}`);
  }
  return set;
}

function routeGeometryOverlap(a, b) {
  const sa = routeCoordSet(a);
  const sb = routeCoordSet(b);
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const p of sa) if (sb.has(p)) inter++;
  return inter / Math.min(sa.size, sb.size);
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

function parseCoord(v, min, max) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}


const MAX_PHOTO_DATA_URL_LENGTH = 200000;
const MAX_PHOTO_BYTES = 150000;
const PHOTO_HEADER_RE = new RegExp("^data:image/(png|jpe?g|gif|webp);base64$", "i");
const PHOTO_B64_RE = /^[A-Za-z0-9+/]+=*$/;

function validatePhoto(photo) {
  if (typeof photo !== "string" || photo.length === 0) {
    return "Missing photo.";
  }
  if (photo.length > MAX_PHOTO_DATA_URL_LENGTH) {
    return "Photo is too large.";
  }
  const comma = photo.indexOf(",");
  if (comma < 0) return "Invalid photo format.";
  const header = photo.slice(0, comma);
  const b64 = photo.slice(comma + 1);
  if (!PHOTO_HEADER_RE.test(header)) return "Invalid photo format.";
  if (b64.length === 0 || b64.length % 4 !== 0 || !PHOTO_B64_RE.test(b64)) {
    return "Invalid photo data.";
  }
  const bytes = Buffer.from(b64, "base64").length;
  if (bytes === 0 || bytes > MAX_PHOTO_BYTES) return "Photo is too large.";
  return null;
}

// Photo upload limits.
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function readJson(req) {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

// ---------- Place search ----------
function photonPlace(feature) {
  const p = feature?.properties || {};
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }

  const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ");
  const name =
    p.name ||
    streetLine ||
    p.locality ||
    p.district ||
    p.city ||
    p.county ||
    p.state ||
    p.country ||
    "Place";

  const detailParts = [];
  for (const part of [streetLine, p.district, p.city, p.county, p.state, p.country]) {
    if (!part || part === name || detailParts.includes(part)) continue;
    detailParts.push(part);
  }

  return {
    name,
    detail: detailParts.join(", "),
    lat: round5(lat),
    lng: round5(lng),
  };
}

async function geocodePlaces(query, lat, lng) {
  const params = new URLSearchParams({ q: query, limit: String(GEOCODE_LIMIT), lang: "en" });
  if (lat !== null && lng !== null) {
    params.set("lat", String(lat));
    params.set("lon", String(lng));
  }

  let res;
  try {
    res = await fetch(`${GEOCODE_URL}?${params.toString()}`, {
      headers: { accept: "application/json", "user-agent": "IsItJustMe/1.0" },
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
    });
  } catch (err) {
    console.error("Place search provider failed:", err?.message || err);
    throw new Error("Place search failed.");
  }
  if (!res.ok) {
    console.error(`Place search provider returned ${res.status}`);
    throw new Error("Place search failed.");
  }

  const data = await res.json().catch(() => null);
  const results = [];
  const seen = new Set();
  for (const feature of data?.features || []) {
    const place = photonPlace(feature);
    if (!place) continue;
    const key = `${place.name}|${place.lat.toFixed(4)}|${place.lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(place);
    if (results.length >= GEOCODE_LIMIT) break;
  }
  return results;
}

// Turn coordinates into a street or area name, for SOS locations.
async function reverseGeocode(lat, lng) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const hit = reverseCache.get(key);
  if (hit && Date.now() - hit.at < REVERSE_CACHE_TTL_MS) return hit.place;

  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    lang: "en",
    limit: "1",
  });
  let res;
  try {
    res = await fetch(`${REVERSE_GEOCODE_URL}?${params.toString()}`, {
      headers: { accept: "application/json", "user-agent": "IsItJustMe/1.0" },
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
    });
  } catch (err) {
    console.error("Reverse geocode provider failed:", err?.message || err);
    throw new Error("Address lookup failed.");
  }
  if (!res.ok) {
    console.error(`Reverse geocode provider returned ${res.status}`);
    throw new Error("Address lookup failed.");
  }

  const data = await res.json().catch(() => null);
  const feature = data?.features?.[0];
  const place = photonPlace(feature);
  const props = feature?.properties || {};
  const out = place
    ? {
        name: place.name,
        detail: place.detail,
        country: props.country || null,
        countryCode: props.countrycode ? String(props.countrycode).toUpperCase() : null,
      }
    : null;
  if (reverseCache.size > 500) reverseCache.delete(reverseCache.keys().next().value);
  reverseCache.set(key, { at: Date.now(), place: out });
  return out;
}

// ---------- Core logic ----------
function pruneExpired(now = Date.now()) {
  q.pruneReports.run(now - REPORT_TTL_MS);
  q.pruneVotes.run();
  q.pruneSos.run(now - SOS_TTL_MS);
  q.pruneSosAcks.run();
  q.pruneSosResponders.run();
  q.pruneLiveShares.run(now - SOS_TTL_MS);
}

async function buildSummary(lat, lng, radiusKm, clientId) {
  const now = Date.now();
  const since = now - WINDOW_MS;
  pruneExpired(now);

  // Every active report goes to the map, at any distance. The radius only
  // limits the nearby counts that feed the cards and the verdict.
  const active = q.activeSince.all(since).map((row) => ({
    row,
    d: haversineKm(lat, lng, row.lat, row.lng),
  }));
  const near = active.filter(({ d }) => d <= radiusKm);

  const myVotes = new Map();
  if (clientId) {
    for (const v of q.votesByClient.all(clientId, since)) {
      if (v.kind === "resolved" || !myVotes.has(v.report_id)) {
        myVotes.set(v.report_id, v.kind);
      }
    }
  }

  const reports = active.map(({ row, d }) => {
    const counts = {};
    for (const v of q.voteCounts.all(row.id)) counts[v.kind] = v.n;
    return {
      id: row.id,
      utility: row.utility,
      lat: round3(row.lat),
      lng: round3(row.lng),
      createdAt: row.created_at,
      distanceKm: Math.round(d * 10) / 10,
      mine: row.client_id === clientId,
      myVote: myVotes.get(row.id) || null,
      photo: row.photo || null,
      confirms: counts.confirm || 0,
      clears: counts.clear || 0,
    };
  });

  // The "utilities" key is kept for compatibility. It holds counts for
  // every report type: utility outages and road hazards.
  const utilities = {};
  for (const u of TYPES) {
    const list = near.filter(({ row }) => row.utility === u);
    const mineRow = list.find(({ row }) => row.client_id === clientId);
    utilities[u] = {
      reports: list.length,
      people: new Set(list.map(({ row }) => row.client_id)).size,
      latestAt: list.length ? Math.max(...list.map(({ row }) => row.created_at)) : null,
      mine: Boolean(mineRow),
    };
  }

  const official = await officialReports(lat, lng, radiusKm);

  const sos = q.activeSos.all(now - SOS_TTL_MS).map((row) => {
    const d = haversineKm(lat, lng, row.lat, row.lng);
    const acks = new Set(q.sosAcks.all(row.id).map((a) => a.client_id));
    const senderHandled = acks.has(row.client_id);
    const responderHandled = [...acks].some((id) => id !== row.client_id);
    const responding = q.sosResponderRows
      .all(row.id)
      .filter((r) => r.client_id !== row.client_id);
    return {
      id: row.id,
      lat: round5(row.lat),
      lng: round5(row.lng),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      distanceKm: Math.round(d * 10) / 10,
      nearby: d <= radiusKm,
      mine: row.client_id === clientId,
      senderHandled,
      responderHandled,
      youHandled: Boolean(clientId) && acks.has(clientId),
      responders: responding.length,
      youResponding: Boolean(clientId) && responding.some((r) => r.client_id === clientId),
      responderSince: responding.length ? responding[0].created_at : null,
    };
  });

  return {
    now,
    windowHours: WINDOW_MS / 3600000,
    radiusKm,
    utilities,
    reports,
    official,
    sos,
  };
}

function createReport(body) {
  const type = body.type ?? body.utility;
  const { clientId } = body;
  if (!TYPES.includes(type)) {
    return { error: "Unknown report type.", status: 400 };
  }
  const lat = parseCoord(body.lat, -90, 90);
  const lng = parseCoord(body.lng, -180, 180);
  if (lat === null || lng === null) {
    return { error: "Missing or invalid location.", status: 400 };
  }
  if (!validClientId(clientId)) {
    return { error: "Missing client id.", status: 400 };
  }

  const now = Date.now();
  // Abuse limit: at most 20 reports per hour per client.
  const hourly = q.recentReportsByClientHour.get(clientId, now - 60 * 60 * 1000);
  if (hourly && hourly.n >= 100000) {
    return { error: "Too many reports. Try again later.", status: 429 };
  }
  const recent = q.recentByClient.get(clientId, type, now - COOLDOWN_MS);
  if (recent) {
    return { ok: true, duplicate: true, id: recent.id };
  }

  const info = q.insertReport.run(
    type,
    round3(lat),
    round3(lng),
    clientId,
    now
  );
  q.upsertReputation.run(clientId, 1, now, 1, now);
  return { ok: true, duplicate: false, id: Number(info.lastInsertRowid) };
}

function applyVote(id, kind, clientId) {
  if (!validClientId(clientId)) {
    return { error: "Missing client id.", status: 400 };
  }
  const report = q.reportById.get(id);
  if (!report) return { error: "Report not found.", status: 404 };
  if (report.resolved_at) return { ok: true, alreadyResolved: true };

  const now = Date.now();
  if (now - report.created_at > REPORT_TTL_MS) {
    return { error: "This report is too old.", status: 410 };
  }

  q.insertVote.run(id, clientId, kind, now);
  if (kind === "confirm") q.upsertReputation.run(clientId, 2, now, 2, now);
  else if (kind === "resolved") q.upsertReputation.run(clientId, 1, now, 1, now);

  const counts = { confirm: 0, resolved: 0 };
  for (const c of q.voteCounts.all(id)) counts[c.kind] = c.n;

  // A report is closed when at least 2 people say it is fixed,
  // and more people say "fixed" than "still out".
  if (kind === "resolved" && counts.resolved >= 2 && counts.resolved > counts.confirm) {
    q.setResolved.run(now, id);
  }
  return { ok: true, counts };
}

function createSos(body) {
  const { clientId } = body;
  if (!validClientId(clientId)) {
    return { error: "Missing client id.", status: 400 };
  }
  const lat = parseCoord(body.lat, -90, 90);
  const lng = parseCoord(body.lng, -180, 180);
  if (lat === null || lng === null) {
    return { error: "Missing or invalid location.", status: 400 };
  }

  const now = Date.now();
  pruneExpired(now);
  const existing = q.activeSosByClient.get(clientId, now - SOS_TTL_MS);
  if (existing) {
    q.updateSosLocation.run(round5(lat), round5(lng), now, existing.id);
    return { ok: true, id: existing.id, updated: true };
  }
  const info = q.insertSos.run(clientId, round5(lat), round5(lng), now, now);
  const sosId = Number(info.lastInsertRowid);
  return { ok: true, id: sosId, updated: false };
}

// Live location sharing: a client creates a token, updates location, others view it.
function createLiveShare(body) {
  const { clientId } = body;
  if (!validClientId(clientId)) return { error: "Missing client id.", status: 400 };
  const lat = parseCoord(body.lat, -90, 90);
  const lng = parseCoord(body.lng, -180, 180);
  if (lat === null || lng === null) return { error: "Missing or invalid location.", status: 400 };
  const now = Date.now();
  pruneExpired(now);
  const token = crypto.randomUUID();
  q.insertLiveShare.run(token, clientId, round5(lat), round5(lng), now, now);
  return { ok: true, token, url: `/share.html?token=${token}` };
}

function updateLiveShare(body) {
  const { token, clientId } = body;
  if (typeof token !== "string" || !token) return { error: "Missing token.", status: 400 };
  const row = q.liveShareByToken.get(token);
  if (!row || row.stopped_at) return { error: "Share not found.", status: 404 };
  if (row.client_id !== clientId) return { error: "Not allowed.", status: 403 };
  const lat = parseCoord(body.lat, -90, 90);
  const lng = parseCoord(body.lng, -180, 180);
  if (lat === null || lng === null) return { error: "Missing or invalid location.", status: 400 };
  const now = Date.now();
  q.updateLiveShare.run(round5(lat), round5(lng), now, token);
  return { ok: true };
}

function getLiveShare(token) {
  const row = q.liveShareByToken.get(token);
  if (!row || row.stopped_at) return { error: "Share not found.", status: 404 };
  return { ok: true, lat: row.lat, lng: row.lng, updated_at: row.updated_at, created_at: row.created_at };
}

function stopLiveShare(body) {
  const { token, clientId } = body;
  if (typeof token !== "string" || !token) return { error: "Missing token.", status: 400 };
  const row = q.liveShareByToken.get(token);
  if (!row) return { error: "Share not found.", status: 404 };
  if (row.client_id !== clientId) return { error: "Not allowed.", status: 403 };
  const now = Date.now();
  q.stopLiveShare.run(now, now, token);
  return { ok: true };
}

// The sender and at least one other user must both mark an SOS as handled
// before it closes.
function resolveSos(id, body) {
  const { clientId } = body;
  if (!validClientId(clientId)) {
    return { error: "Missing client id.", status: 400 };
  }
  const row = q.sosById.get(id);
  if (!row) return { error: "SOS alert not found.", status: 404 };
  if (row.resolved_at) return { ok: true, alreadyResolved: true, resolved: true };

  const now = Date.now();
  q.insertSosAck.run(id, clientId, now);
  const senderDone = q.sosSenderAck.get(id, row.client_id).n > 0;
  const responderDone = q.sosOtherAck.get(id, row.client_id).n > 0;

  if (senderDone && responderDone) {
    q.resolveSos.run(now, clientId, id);
    return { ok: true, resolved: true };
  }
  const waitingFor = [];
  if (!senderDone) waitingFor.push("sender");
  if (!responderDone) waitingFor.push("responder");
  return { ok: true, resolved: false, waitingFor };
}

// A responder marks that they are on the way to an SOS. The sender and other
// users see how many people said they are coming. The sender cannot respond to
// their own SOS.
function setSosResponding(id, body) {
  const { clientId } = body;
  if (!validClientId(clientId)) {
    return { error: "Missing client id.", status: 400 };
  }
  const row = q.sosById.get(id);
  if (!row) return { error: "SOS alert not found.", status: 404 };
  const now = Date.now();
  if (row.resolved_at) return { error: "This SOS is already closed.", status: 410 };
  if (row.updated_at < now - SOS_TTL_MS) {
    return { error: "This SOS is too old.", status: 410 };
  }
  if (row.client_id === clientId) {
    return { error: "You sent this SOS. Wait for a responder.", status: 400 };
  }
  const on = body.responding !== false;
  if (on) q.insertSosResponder.run(id, clientId, now);
  else q.deleteSosResponder.run(id, clientId);
  const responders = q.sosResponderRows
    .all(id)
    .filter((r) => r.client_id !== row.client_id).length;
  return { ok: true, responding: on, responders };
}

// ---------- Routing around hazards ----------
class RouteError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Distance in km from a point to a short segment, in a local flat projection.
function pointSegmentKm(pLat, pLng, aLat, aLng, bLat, bLng) {
  const kx = 111.32 * Math.cos((pLat * Math.PI) / 180);
  const ky = 110.57;
  const ax = (aLng - pLng) * kx;
  const ay = (aLat - pLat) * ky;
  const bx = (bLng - pLng) * kx;
  const by = (bLat - pLat) * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? -(ax * dx + ay * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

function distanceToRouteKm(lat, lng, coords) {
  let best = Infinity;
  for (let i = 0; i < coords.length - 1; i++) {
    const d = pointSegmentKm(
      lat,
      lng,
      coords[i][1],
      coords[i][0],
      coords[i + 1][1],
      coords[i + 1][0]
    );
    if (d < best) best = d;
  }
  return best;
}

function destinationPoint(lat, lng, dKm, bearingDeg) {
  const d = dKm / EARTH_RADIUS_KM;
  const b = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lng1 = (lng * Math.PI) / 180;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(b) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );
  return {
    lat: (lat2 * 180) / Math.PI,
    lng: ((((lng2 * 180) / Math.PI + 540) % 360) - 180),
  };
}

// Valhalla returns route shapes as polyline6 strings.
function decodePolyline6(str) {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const out = [];
  while (index < str.length) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < str.length);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < str.length);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    out.push([lng / 1e6, lat / 1e6]);
  }
  return out;
}

function parseValhallaTrip(trip) {
  const coords = [];
  const steps = [];
  let routeSoFarKm = 0;
  for (const leg of trip?.legs || []) {
    const points = typeof leg.shape === "string" ? decodePolyline6(leg.shape) : [];
    // Distance from the start of this leg to each shape point.
    const legKm = [0];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      legKm.push(legKm[i - 1] + haversineKm(a[1], a[0], b[1], b[0]));
    }
    const legStartKm = routeSoFarKm;
    routeSoFarKm += legKm[legKm.length - 1] || 0;
    for (const p of points) {
      const last = coords[coords.length - 1];
      if (!last || haversineKm(last[1], last[0], p[1], p[0]) > 0.0005) coords.push(p);
    }
    for (const m of leg.maneuvers || []) {
      const beginIdx = Math.min(
        Math.max(0, Number(m.begin_shape_index) || 0),
        Math.max(0, legKm.length - 1)
      );
      steps.push({
        text: m.instruction || "Continue",
        distanceM: Math.round((Number(m.length) || 0) * 1000),
        durationSec: Math.round(Number(m.time) || 0),
        // Distance along the whole route where this maneuver starts.
        startM: Math.round((legStartKm + (legKm[beginIdx] || 0)) * 1000),
      });
    }
  }
  if (coords.length < 2) return null;

  // Keep the first steps and the final arrival step when the list is long.
  const trimmedSteps =
    steps.length > MAX_ROUTE_STEPS
      ? [...steps.slice(0, MAX_ROUTE_STEPS - 1), steps[steps.length - 1]]
      : steps;

  return {
    coords,
    distanceKm: Number(trip.summary?.length) || 0,
    durationSec: Number(trip.summary?.time) || 0,
    steps: trimmedSteps,
    hasToll: Boolean(trip.summary?.has_toll),
  };
}

function hazardRing(lat, lng, radiusKm) {
  const n = HAZARD_POLYGON_SIDES;
  // Make the polygon a little larger than the circle so its corners
  // do not cut inside the zone that the report covers.
  const r = radiusKm / Math.cos(Math.PI / n);
  const ring = [];
  for (let i = 0; i < n; i++) {
    const p = destinationPoint(lat, lng, r, (i * 360) / n);
    ring.push([round5(p.lng), round5(p.lat)]);
  }
  ring.push(ring[0].slice());
  return ring;
}

async function valhallaRoute(locations, excludeRings = []) {
  const body = {
    locations: locations.map((p) => ({ lat: p.lat, lon: p.lng })),
    costing: "auto",
    directions_options: { units: "kilometers", language: "en-US" },
  };
  if (excludeRings.length) body.exclude_polygons = excludeRings;

  let res;
  try {
    res = await fetch(ROUTING_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
    });
  } catch (err) {
    console.error("Route provider failed:", err?.message || err);
    throw new RouteError("The route service is not available right now.", 503);
  }
  if (res.status >= 500 || res.status === 429) {
    console.error(`Route provider returned ${res.status}`);
    throw new RouteError("The route service is busy right now. Try again in a moment.", 503);
  }

  const data = await res.json().catch(() => null);
  const route = res.ok ? parseValhallaTrip(data?.trip) : null;
  if (!route) {
    throw new RouteError("Could not find a route between these points.", 422);
  }
  return route;
}

// Fetch several route options from Valhalla, including toll roads.
const TRAFFIC_SIGNAL_CACHE = new Map();
const TRAFFIC_SIGNAL_TTL_MS = 10 * 60 * 1000;
const TRAFFIC_SIGNAL_CACHE_FILE = join(DATA_DIR, "traffic-signals-cache.json");
try {
  if (existsSync(TRAFFIC_SIGNAL_CACHE_FILE)) {
    const raw = JSON.parse(readFileSync(TRAFFIC_SIGNAL_CACHE_FILE, "utf8"));
    for (const [k, v] of Object.entries(raw || {})) {
      TRAFFIC_SIGNAL_CACHE.set(k, v);
    }
  }
} catch {}

function persistTrafficSignalCache() {
  try {
    const obj = {};
    for (const [k, v] of TRAFFIC_SIGNAL_CACHE.entries()) obj[k] = v;
    writeFileSync(TRAFFIC_SIGNAL_CACHE_FILE, JSON.stringify(obj));
  } catch {}
}

async function fetchTrafficSignals(bbox) {
  const key = [bbox.south, bbox.west, bbox.north, bbox.east].map((n) => n.toFixed(3)).join(",");
  const cached = TRAFFIC_SIGNAL_CACHE.get(key);
  if (cached && Date.now() - cached.at < TRAFFIC_SIGNAL_TTL_MS) {
    return cached.signals;
  }
  const { south, west, north, east } = bbox;
  const q = `[out:json][timeout:10];node["highway"="traffic_signals"](${south},${west},${north},${east});out;`;
  const urls = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "LocalDanger/1.0" },
        body: "data=" + encodeURIComponent(q),
        signal: AbortSignal.timeout(2000),
      });
      const data = await res.json().catch(() => null);
      const signals = (data?.elements || []).map((e) => ({ lat: e.lat, lng: e.lon }));
      TRAFFIC_SIGNAL_CACHE.set(key, { at: Date.now(), signals });
      persistTrafficSignalCache();
      return signals;
    } catch {
      // Try next mirror.
    }
  }
  return [];
}

async function valhallaRouteOptions(locations, opts = {}) {
  const body = {
    locations: locations.map((p) => ({ lat: p.lat, lon: p.lng })),
    costing: "auto",
    directions_options: { units: "kilometers", language: "en-US" },
  };
  if (opts.alternates) body.alternates = opts.alternates;
  if (opts.useTolls) {
    body.costing_options = { auto: { use_tolls: 1.0 } };
  }
  let res;
  try {
    res = await fetch(ROUTING_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
    });
  } catch (err) {
    console.error("Route provider failed:", err?.message || err);
    throw new RouteError("The route service is not available right now.", 503);
  }
  if (res.status >= 500 || res.status === 429) {
    console.error(`Route provider returned ${res.status}`);
    throw new RouteError("The route service is busy right now. Try again in a moment.", 503);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) return [];
  const out = [];
  const main = parseValhallaTrip(data?.trip);
  if (main) {
    main.hasToll = Boolean(data?.trip?.summary?.has_toll);
    out.push(main);
  }
  for (const alt of data?.alternates || []) {
    const r = parseValhallaTrip(alt?.trip);
    if (r) {
      r.hasToll = Boolean(alt?.trip?.summary?.has_toll);
      out.push(r);
    }
  }
  // Account for traffic lights along each route (local cost model).
  // Degrade gracefully: never wait on the external API. Use cached
  // signals if available; otherwise kick off a background fetch and
  // skip the adjustment for this response.
  if (out.length) {
    const allCoords = out.flatMap((r) => r.coords || []);
    if (allCoords.length) {
      const lats = allCoords.map((c) => c[1]);
      const lngs = allCoords.map((c) => c[0]);
      const bbox = {
        south: Math.min(...lats) - 0.001,
        west: Math.min(...lngs) - 0.001,
        north: Math.max(...lats) + 0.001,
        east: Math.max(...lngs) + 0.001,
      };
      const key = [bbox.south, bbox.west, bbox.north, bbox.east]
        .map((n) => n.toFixed(3))
        .join(",");
      const cached = TRAFFIC_SIGNAL_CACHE.get(key);
      const fresh = cached && Date.now() - cached.at < TRAFFIC_SIGNAL_TTL_MS;
      if (fresh) {
        applyTrafficLightPenalty(out, cached.signals);
      } else {
        // Background fetch; do not block the response.
        fetchTrafficSignals(bbox)
          .then((signals) => {
            TRAFFIC_SIGNAL_CACHE.set(key, { at: Date.now(), signals });
          })
          .catch(() => {});
        for (const r of out) {
          r.trafficLightCount = 0;
        }
      }
    }
  }
  return out;
}

// Returns null when no route exists with these exclusions. Provider
// failures still throw, so a busy service is not reported as "no detour".
async function tryValhallaRoute(locations, excludeRings) {
  try {
    return await valhallaRoute(locations, excludeRings);
  } catch (err) {
    if (err instanceof RouteError && err.status === 422) return null;
    throw err;
  }
}

function hazardPublic(row, extra = {}) {
  return {
    id: row.id,
    utility: row.utility,
    lat: round3(row.lat),
    lng: round3(row.lng),
    ...extra,
  };
}

// A ring is a list of [lat, lng] points.
function pointInRing(lat, lng, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [latI, lngI] = ring[i];
    const [latJ, lngJ] = ring[j];
    if (
      latI > lat !== latJ > lat &&
      lng < ((lngJ - lngI) * (lat - latI)) / (latJ - latI) + lngI
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function routeHitsArea(coords, ring) {
  for (const [lng, lat] of coords) {
    if (pointInRing(lat, lng, ring)) return true;
  }
  return false;
}

async function findRoute(fromLat, fromLng, toLat, toLng, stopLat = null, stopLng = null) {
  const from = { lat: fromLat, lng: fromLng };
  const to = { lat: toLat, lng: toLng };
  const stop = (stopLat !== null && stopLng !== null) ? { lat: stopLat, lng: stopLng } : null;
  const locations = stop ? [from, stop, to] : [from, to];

  if (haversineKm(from.lat, from.lng, to.lat, to.lng) < MIN_ROUTE_KM) {
    throw new RouteError("Start and destination are too close.", 400);
  }

  const base = await valhallaRoute(locations);

  const now = Date.now();
  pruneExpired(now);

  // Find road hazards near the direct route. These come from people's
  // reports and from official road closures and road works. The margin lets
  // the router keep a detour away from hazards just off the first route.
  const candidates = [];
  const addPointCandidate = (item, official) => {
    const avoidKm = official ? OFFICIAL_AVOID_KM[item.utility] : HAZARD_AVOID_KM[item.utility];
    if (!avoidKm) return;
    const baseDist = distanceToRouteKm(item.lat, item.lng, base.coords);
    if (baseDist > avoidKm + ROUTE_CANDIDATE_MARGIN_KM) return;
    candidates.push({
      pub: official
        ? hazardPublic(item, { source: item.source || null })
        : hazardPublic(item),
      avoidKm,
      baseDist,
      official: Boolean(official),
      ring: hazardRing(item.lat, item.lng, avoidKm),
    });
  };
  for (const row of q.activeSince.all(now - WINDOW_MS)) addPointCandidate(row, false);

  // Official road events and PAGASA flood and rain area shapes.
  const official = await officialHazardsForRoute(base.coords);
  for (const event of official.roadEvents) addPointCandidate(event, true);

  // An area alert is avoided only when the direct route enters its shape
  // and neither the start nor the destination is inside it.
  const areas = [];
  for (const alert of official.areas) {
    for (const [i, ring] of (alert.rings || []).entries()) {
      if (!routeHitsArea(base.coords, ring)) continue;
      let lat = 0;
      let lng = 0;
      for (const [a, b] of ring) {
        lat += a;
        lng += b;
      }
      const centerLat = lat / ring.length;
      const centerLng = lng / ring.length;
      const excludeRing = ring.map(([a, b]) => [round5(b), round5(a)]);
      excludeRing.push(excludeRing[0].slice());
      areas.push({
        pub: hazardPublic(
          { id: `${alert.id}:${i}`, utility: alert.utility, lat: centerLat, lng: centerLng },
          { source: alert.source || null, title: alert.title || null }
        ),
        ring, // [lat, lng] for checks
        excludeRing, // [lng, lat] for Valhalla
        canExclude:
          !pointInRing(from.lat, from.lng, ring) && !pointInRing(to.lat, to.lng, ring),
      });
    }
  }

  let current = base;
  if (candidates.length || areas.length) {
    // A hazard zone that contains the start or the destination cannot be
    // removed from the road network. Keep it as a warning instead.
    const canExclude = candidates.filter(
      ({ pub, avoidKm }) =>
        haversineKm(from.lat, from.lng, pub.lat, pub.lng) >
          avoidKm + HAZARD_ENDPOINT_MARGIN_KM &&
        haversineKm(to.lat, to.lng, pub.lat, pub.lng) >
          avoidKm + HAZARD_ENDPOINT_MARGIN_KM
    );
    const excludeAreas = areas.filter((a) => a.canExclude);
    const direct = canExclude.filter((c) => c.baseDist < c.avoidKm);

    if (canExclude.length || excludeAreas.length) {
      let alternate = await tryValhallaRoute(locations, [
        ...canExclude.map((c) => c.ring),
        ...excludeAreas.map((a) => a.excludeRing),
      ]);
      if (!alternate && direct.length) {
        // If excluding all zones cuts every road, try only the zones that
        // the first route passes through, and leave out area shapes.
        alternate = await tryValhallaRoute(
          locations,
          direct.map((c) => c.ring)
        );
      }
      if (!alternate && excludeAreas.length && canExclude.length) {
        // Area shapes can block a whole province. Try point hazards only.
        alternate = await tryValhallaRoute(
          locations,
          canExclude.map((c) => c.ring)
        );
      }
      if (alternate) current = alternate;
    }
  }

  const remaining = [];
  const avoided = [];
  let roadworks = 0;
  for (const c of candidates) {
    const finalDist = distanceToRouteKm(c.pub.lat, c.pub.lng, current.coords);
    if (finalDist < c.avoidKm * HAZARD_CLEARANCE_FACTOR) {
      if (c.official && c.pub.utility === "roadworks") {
        if (finalDist <= ROADWORK_NOTICE_KM) roadworks++;
      } else {
        remaining.push(c.pub);
      }
    } else if (c.baseDist < c.avoidKm) {
      avoided.push(c.pub);
    }
  }

  // Official road works already avoided stay near the new route. Add them
  // to the delay warning too.
  for (const c of candidates) {
    if (!c.official || c.pub.utility !== "roadworks") continue;
    if (avoided.includes(c.pub)) {
      if (distanceToRouteKm(c.pub.lat, c.pub.lng, current.coords) <= ROADWORK_NOTICE_KM) {
        roadworks++;
      }
    }
  }

  const areaRemaining = new Set();
  const areaAvoided = new Set();
  for (const a of areas) {
    const alertId = a.pub.id.replace(/:\d+$/, "");
    if (routeHitsArea(current.coords, a.ring)) {
      if (!areaRemaining.has(alertId)) {
        areaRemaining.add(alertId);
        remaining.push(a.pub);
      }
    } else if (!areaAvoided.has(alertId)) {
      areaAvoided.add(alertId);
      avoided.push(a.pub);
    }
  }

  // Every hazard within 5 km of the final route goes to the map. People's
  // reports, official road events, and PAGASA area alerts are included.
  const hazards = [];
  const seenHazards = new Set();
  const addHazard = (h, distanceKm) => {
    if (!TYPES.includes(h.utility) || !Number.isFinite(h.lat) || !Number.isFinite(h.lng)) return;
    if (distanceKm > ROUTE_HAZARD_RADIUS_KM) return;
    const key = `${h.kind}:${h.id}`;
    if (seenHazards.has(key)) return;
    seenHazards.add(key);
    hazards.push({
      ...h,
      key,
      lat: round5(h.lat),
      lng: round5(h.lng),
      routeDistanceKm: Math.round(distanceKm * 10) / 10,
    });
  };

  for (const row of q.activeSince.all(now - WINDOW_MS)) {
    const d = distanceToRouteKm(row.lat, row.lng, current.coords);
    addHazard(
      {
        kind: "report",
        id: row.id,
        utility: row.utility,
        lat: row.lat,
        lng: row.lng,
        createdAt: row.created_at,
      },
      d
    );
  }

  for (const event of official.roadEvents) {
    const d = distanceToRouteKm(event.lat, event.lng, current.coords);
    addHazard(
      {
        kind: "official",
        id: event.id,
        utility: event.utility,
        lat: event.lat,
        lng: event.lng,
        source: event.source || null,
        sourceUrl: event.sourceUrl || null,
        title: event.title || null,
        createdAt: event.createdAt || null,
      },
      d
    );
  }

  for (const alert of official.areas) {
    let nearest = Infinity;
    let center = null;
    let inside = false;
    for (const ring of alert.rings || []) {
      if (!inside && routeHitsArea(current.coords, ring)) inside = true;
      let lat = 0;
      let lng = 0;
      for (const [a, b] of ring) {
        lat += a;
        lng += b;
        const d = distanceToRouteKm(a, b, current.coords);
        if (d < nearest) nearest = d;
      }
      if (!center && ring.length) {
        center = { lat: lat / ring.length, lng: lng / ring.length };
      }
    }
    if (!center) continue;
    addHazard(
      {
        kind: "official",
        id: alert.id,
        utility: alert.utility,
        lat: center.lat,
        lng: center.lng,
        source: alert.source || null,
        title: alert.title || null,
        area: true,
      },
      inside ? 0 : nearest
    );
  }

  hazards.sort((a, b) => a.routeDistanceKm - b.routeDistanceKm);

  // Suggest several route options, including one that uses toll roads.
  const altRoutes = [];
  const seenAlt = new Set();
  const acceptedAlts = [];
  const addAlt = (r) => {
    if (!r || !Array.isArray(r.coords) || r.coords.length < 2) return;
    // Dedup by full geometry, so same-distance different paths are kept.
    const key = r.coords.map(([lng, lat]) => `${Math.round(lat * 1e5)},${Math.round(lng * 1e5)}`).join("|");
    if (seenAlt.has(key)) return;
    // Skip options that share most of their geometry with the recommended route.
    if (routeGeometryOverlap(r, current) >= 0.8) return;
    // Skip options that are near-duplicates of an already kept alternative.
    if (acceptedAlts.some((a) => routeGeometryOverlap(r, a) >= 0.8)) return;
    seenAlt.add(key);
    acceptedAlts.push(r);
    altRoutes.push({
      from: { lat: round5(from.lat), lng: round5(from.lng) },
      to: { lat: round5(to.lat), lng: round5(to.lng) },
      distanceKm: Math.round(r.distanceKm * 10) / 10,
      durationMin: Math.max(1, Math.round(r.durationSec / 60)),
      geometry: r.coords.map(([lng, lat]) => [round5(lat), round5(lng)]),
      steps: r.steps,
      avoided: [],
      remaining: [],
      roadworks: 0,
      hazards: [],
      hasToll: Boolean(r.hasToll),
    });
  };
  try {
    const opts = await valhallaRouteOptions(locations, { alternates: 2 });
    for (const r of opts) addAlt(r);
    const tollOpts = await valhallaRouteOptions(locations, { useTolls: true });
    for (const r of tollOpts) addAlt(r);
  } catch {
    // Alternatives are optional; keep the main route.
  }
  // Keep at most three extra options.
  const alternatives = altRoutes.slice(0, 3);

  return {
    route: {
      from: { lat: round5(from.lat), lng: round5(from.lng) },
      to: { lat: round5(to.lat), lng: round5(to.lng) },
      stop: stop ? { lat: round5(stop.lat), lng: round5(stop.lng) } : null,
      distanceKm: Math.round(current.distanceKm * 10) / 10,
      durationMin: Math.max(1, Math.round(current.durationSec / 60)),
      geometry: current.coords.map(([lng, lat]) => [round5(lat), round5(lng)]),
      steps: current.steps,
      avoided,
      remaining,
      roadworks,
      hazards,
      hasToll: Boolean(current.hasToll),
    },
    alternatives,
  };
}

// ---------- Static files ----------
async function serveStatic(pathname) {
  let rel = pathname === "/" ? "/index.html" : pathname;
  try {
    rel = decodeURIComponent(rel);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const filePath = normalize(join(PUBLIC_DIR, rel));
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + sep)) {
    return new Response("Forbidden", { status: 403 });
  }

  const file = Bun.file(filePath);
  if (await file.exists()) {
    return new Response(file, {
      headers: {
        "content-type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream",
        "cache-control": "no-cache",
      },
    });
  }
  if (!extname(filePath)) {
    return new Response(Bun.file(join(PUBLIC_DIR, "index.html")), {
      headers: { "content-type": MIME[".html"], "cache-control": "no-cache" },
    });
  }
  return new Response("Not found", { status: 404 });
}

// ---------- Server ----------
const rateLimit = createRateLimiter();

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  async fetch(req, server) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (!rateLimit(req, server)) {
      return json({ error: "Too many requests. Slow down." }, 429);
    }

    try {
      if (path === "/api/client-error" && req.method === "POST") {
        const body = await readJson(req);
        console.error("Client error:", body?.message || body);
        return json({ ok: true });
      }
      if (path === "/api/summary" && req.method === "GET") {
        const lat = parseCoord(url.searchParams.get("lat"), -90, 90);
        const lng = parseCoord(url.searchParams.get("lng"), -180, 180);
        if (lat === null || lng === null) {
          return json({ error: "Missing or invalid location." }, 400);
        }
        let radius = Number(url.searchParams.get("radius") || DEFAULT_RADIUS_KM);
        if (!Number.isFinite(radius)) radius = DEFAULT_RADIUS_KM;
        radius = Math.min(MAX_RADIUS_KM, Math.max(0.5, radius));
        const clientId = url.searchParams.get("clientId") || "";
        return json(
          await buildSummary(lat, lng, radius, validClientId(clientId) ? clientId : null)
        );
      }

      if (path === "/api/route" && req.method === "GET") {
        const fromLat = parseCoord(url.searchParams.get("fromLat"), -90, 90);
        const fromLng = parseCoord(url.searchParams.get("fromLng"), -180, 180);
        const toLat = parseCoord(url.searchParams.get("toLat"), -90, 90);
        const toLng = parseCoord(url.searchParams.get("toLng"), -180, 180);
        const stopLat = parseCoord(url.searchParams.get("stopLat"), -90, 90);
        const stopLng = parseCoord(url.searchParams.get("stopLng"), -180, 180);
        if (fromLat === null || fromLng === null || toLat === null || toLng === null) {
          return json({ error: "Missing or invalid start or destination." }, 400);
        }
        try {
          return json(await findRoute(fromLat, fromLng, toLat, toLng, stopLat, stopLng));
        } catch (err) {
          if (err instanceof RouteError) {
            return json({ error: err.message }, err.status);
          }
          throw err;
        }
      }

      if (path === "/api/poi" && req.method === "GET") {
        const lat = parseCoord(url.searchParams.get("lat"), -90, 90);
        const lng = parseCoord(url.searchParams.get("lng"), -180, 180);
        const q = String(url.searchParams.get("q") || "").trim();
        if (lat === null || lng === null || !q) {
          return json({ error: "Missing location or query." }, 400);
        }
        try {
          const u = new URL("https://photon.komoot.io/api/");
          u.searchParams.set("q", q);
          u.searchParams.set("lat", String(lat));
          u.searchParams.set("lon", String(lng));
          u.searchParams.set("limit", "5");
          const res = await fetch(u.toString(), { headers: { accept: "application/json" } });
          const data = await res.json().catch(() => null);
          const feat = (data && Array.isArray(data.features)) ? data.features[0] : null;
          if (!feat) return json({ error: "No place found." }, 404);
          const c = feat.geometry.coordinates;
          return json({ name: feat.properties && (feat.properties.name || feat.properties.street) || q, lat: c[1], lng: c[0] });
        } catch {
          return json({ error: "Place search is not available right now." }, 502);
        }
      }

      if (path === "/api/reverse" && req.method === "GET") {
        const lat = parseCoord(url.searchParams.get("lat"), -90, 90);
        const lng = parseCoord(url.searchParams.get("lng"), -180, 180);
        if (lat === null || lng === null) {
          return json({ error: "Missing or invalid location." }, 400);
        }
        try {
          return json({ place: await reverseGeocode(lat, lng) });
        } catch {
          return json({ error: "Address lookup is not available right now." }, 502);
        }
      }

      if (path === "/api/geocode" && req.method === "GET") {
        const query = (url.searchParams.get("q") || "").trim();
        if (query.length < 2) return json({ results: [] });
        if (query.length > 120) {
          return json({ error: "Search text is too long." }, 400);
        }
        const lat = parseCoord(url.searchParams.get("lat"), -90, 90);
        const lng = parseCoord(url.searchParams.get("lng"), -180, 180);
        try {
          return json({ results: await geocodePlaces(query, lat, lng) });
        } catch {
          return json({ error: "Place search is not available right now." }, 502);
        }
      }

      if (path === "/api/reports" && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = createReport(body);
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result, 201);
      }

      const adminDeleteMatch = path.match(/^\/api\/admin\/reports\/(\d+)$/);
      if (adminDeleteMatch && req.method === "DELETE") {
        const token = req.headers.get("x-admin-token") || "";
        if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) {
          return json({ error: "Not allowed." }, 403);
        }
        const id = Number(adminDeleteMatch[1]);
        q.deleteReport.run(id);
        return json({ ok: true });
      }

      const photoMatch = path.match(/^\/api\/reports\/(\d+)\/photo$/);
      if (photoMatch && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const id = Number(photoMatch[1]);
        const report = q.reportById.get(id);
        if (!report) return json({ error: "Report not found." }, 404);
        if (!validClientId(body.clientId) || report.client_id !== body.clientId) {
          return json({ error: "Not allowed." }, 403);
        }
        const photo = typeof body.photo === "string" ? body.photo : null;
        const photoError = validatePhoto(photo);
        if (photoError) return json({ error: photoError }, 400);
        q.updateReportPhoto.run(photo, id);
        return json({ ok: true });
      }

      const voteMatch = path.match(/^\/api\/reports\/(\d+)\/(confirm|resolved)$/);
      if (voteMatch && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = applyVote(Number(voteMatch[1]), voteMatch[2], body.clientId);
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result);
      }

      if (path === "/api/sos" && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = createSos(body);
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result, 201);
      }

      const respondMatch = path.match(/^\/api\/sos\/(\d+)\/respond$/);
      if (respondMatch && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = setSosResponding(Number(respondMatch[1]), body);
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result);
      }

      const sosMatch = path.match(/^\/api\/sos\/(\d+)\/resolve$/);
      if (sosMatch && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = resolveSos(Number(sosMatch[1]), body);
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result);
      }

      if (path === "/api/live-share" && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = createLiveShare(body);
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result, 201);
      }

      const liveUpdateMatch = path.match(/^\/api\/live-share\/(.+)\/update$/);
      if (liveUpdateMatch && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = updateLiveShare({ ...body, token: decodeURIComponent(liveUpdateMatch[1]) });
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result);
      }

      const liveGetMatch = path.match(/^\/api\/live-share\/(.+)$/);
      if (liveGetMatch && req.method === "GET") {
        const result = getLiveShare(decodeURIComponent(liveGetMatch[1]));
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result);
      }

      const liveStopMatch = path.match(/^\/api\/live-share\/(.+)\/stop$/);
      if (liveStopMatch && req.method === "POST") {
        const body = await readJson(req);
        if (!body) return json({ error: "Invalid JSON body." }, 400);
        const result = stopLiveShare({ ...body, token: decodeURIComponent(liveStopMatch[1]) });
        if (result.error) return json({ error: result.error }, result.status || 400);
        return json(result);
      }

      if (path === "/api/reputation" && req.method === "GET") {
        const clientId = url.searchParams.get("clientId");
        if (!validClientId(clientId)) return json({ score: 0 });
        const row = q.getReputation.get(clientId);
        return json({ score: row ? row.score : 0 });
      }

      if (path === "/api/export" && req.method === "GET") {
        const reports = q.activeSince.all(Date.now() - 365 * 24 * 60 * 60 * 1000).map((r) => ({
          id: r.id, utility: r.utility, lat: r.lat, lng: r.lng,
          client_id: r.client_id, created_at: r.created_at, resolved_at: r.resolved_at, photo: r.photo,
        }));
        return json({ reports, exported_at: Date.now() });
      }

      if (path === "/api/import" && req.method === "POST") {
        const body = await readJson(req);
        if (!body || !Array.isArray(body.reports)) return json({ error: "Invalid body." }, 400);
        let n = 0;
        for (const r of body.reports) {
          if (!TYPES.includes(r.utility)) continue;
          const lat = parseCoord(r.lat, -90, 90);
          const lng = parseCoord(r.lng, -180, 180);
          if (lat === null || lng === null) continue;
          const cid = validClientId(r.client_id) ? r.client_id : "imported";
          q.insertReport.run(r.utility, round3(lat), round3(lng), cid, r.created_at || Date.now());
          n++;
        }
        return json({ ok: true, imported: n });
      }

      if (path.startsWith("/api/")) return json({ error: "Not found." }, 404);
      if (req.method !== "GET" && req.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405 });
      }
      return await serveStatic(path);
    } catch (err) {
      console.error("Request failed:", err);
      return json({ error: "Server error." }, 500);
    }
  },
});

console.log(`Local Danger is running at http://${HOST}:${server.port}`);
