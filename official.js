// Official online reports from free, worldwide public feeds. No API keys.

import https from "node:https";
import tls from "node:tls";

const EARTH_RADIUS_KM = 6371;
const FEED_TIMEOUT_MS = 7000;
const OVERPASS_TIMEOUT_MS = 5000;
const EONET_TTL_MS = 10 * 60 * 1000;
const GDACS_TTL_MS = 10 * 60 * 1000;
const USGS_TTL_MS = 5 * 60 * 1000;
const PHIVOLCS_TTL_MS = 5 * 60 * 1000;
const BAGUIO_TTL_MS = 5 * 60 * 1000;
const OSM_TTL_MS = 5 * 60 * 1000;
const MAX_OFFICIAL_REPORTS = 250;
const DEDUPE_KM = 30;
const FAIL_RETRY_MS = 60 * 1000;
const QUAKE_MIN_MAG = 2.5;
const QUAKE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const EONET_URL =
  "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=10&category=floods,severeStorms,wildfires,landslides,volcanoes,drought";
const GDACS_URL = "https://www.gdacs.org/xml/rss.xml";
const USGS_URL =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";
const OVERPASS_URLS = process.env.OVERPASS_URL
  ? [process.env.OVERPASS_URL]
  : [
      "https://overpass.openstreetmap.fr/api/interpreter",
      "https://overpass-api.de/api/interpreter",
    ];
const PHIVOLCS_QUAKES_URL = "https://data.garbinwx.org/api/earthquakes.json";
const PHIVOLCS_TSUNAMI_URL = "https://data.garbinwx.org/api/tsunami.json";
const BAGUIO_CLOSURES_URL =
  "https://alternateroutes.baguio.gov.ph/api/closed-roads.geojson";
const BAGUIO_CLOSURES_PAGE = "https://alternateroutes.baguio.gov.ph/closedRoads/";
// PAGASA Flood Forecasting and Warning System for the Pasig-Marikina-Tullahan
// rivers. The map_list.do endpoint is public and needs no key.
const FFWS_BASE = "https://pasig-marikina-tullahanffws.pagasa.dost.gov.ph";
const FFWS_TTL_MS = 5 * 60 * 1000;
const FFWS_BASINS = {
  "111": "Marikina River",
  "112": "Pasig River",
  "113": "Tullahan River",
};
// PAGASA FloodCaster river basin status and basin shapes (for map position).
const FLOODCASTER_BASE = "https://floodcaster.pagasa.dost.gov.ph";
const FLOODCASTER_TTL_MS = 10 * 60 * 1000;
const BASIN_GEOMETRY_URL = `${FLOODCASTER_BASE}/static/geojson/Major_RB_FI.json`;
// These two PAGASA hosts send only their leaf certificate. Add the public
// intermediate certificate so Bun can verify the full TLS chain.
const PAGASA_INTERMEDIATE_CA = `-----BEGIN CERTIFICATE-----
MIIFfDCCA2SgAwIBAgIRAIRDWJCDb2c5QYLLnJpdyZ8wDQYJKoZIhvcNAQELBQAw
RjELMAkGA1UEBhMCQkUxGTAXBgNVBAoTEEdsb2JhbFNpZ24gbnYtc2ExHDAaBgNV
BAMTE0dsb2JhbFNpZ24gUm9vdCBSNDYwHhcNMjUwOTE3MDI1NTU2WhcNMjkwNjIz
MDAwMDAwWjBUMQswCQYDVQQGEwJCRTEZMBcGA1UEChMQR2xvYmFsU2lnbiBudi1z
YTEqMCgGA1UEAxMhR2xvYmFsU2lnbiBHQ0MgUjQ2IE9WIFRMUyBDQSAyMDI1MIIB
IjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1JyrGiv+210Lw4LTp9qxx9WC
o6w8HnxcTKr5XwR6WwtKidGXriLqGXtBINGTi4HUZ1Vl3FUIvscLwNcq2DRLwjWs
cYFNClVnuSw4CtwAcfa7Iltz+0FmFeh/KOWv5BfgCxAo9FaeXRG725b2eedo/7fb
0zBc6M/XcfQREVteZ6GovnLE96+T8RzRImvX38Y8vZoulp/XWv3p09C1pgp/53+1
itDl7xbrM4sglGNkeJ5LBN2dOR1sqWCMZ/V4a4cPQwopBtZis1vVh7/k4S6Ysgk0
CTi5vei0RSEIhxoFk48BHSXzTA4FJxqjfauYCZ4M5tmZ/R5VgXOZ4Ck/PifnXQID
AQABo4IBVTCCAVEwDgYDVR0PAQH/BAQDAgGGMBMGA1UdJQQMMAoGCCsGAQUFBwMB
MBIGA1UdEwEB/wQIMAYBAf8CAQAwHQYDVR0OBBYEFGl0Pq/DWwGVSe4UQVqT+rEw
mNqiMB8GA1UdIwQYMBaAFANcq3OBh6jMsKbVlOI2lkn/BZksMHsGCCsGAQUFBwEB
BG8wbTAuBggrBgEFBQcwAYYiaHR0cDovL29jc3AuZ2xvYmFsc2lnbi5jb20vcm9v
dHI0NjA7BggrBgEFBQcwAoYvaHR0cDovL3NlY3VyZS5nbG9iYWxzaWduLmNvbS9j
YWNlcnQvcm9vdHI0Ni5jcnQwNgYDVR0fBC8wLTAroCmgJ4YlaHR0cDovL2NybC5n
bG9iYWxzaWduLmNvbS9yb290cjQ2LmNybDAhBgNVHSAEGjAYMAgGBmeBDAECAjAM
BgorBgEEAaAyCgECMA0GCSqGSIb3DQEBCwUAA4ICAQBEUTiKxe5jEintARUvLBm9
qWZtGiOSV9E+3bntbFFBDBAroqwB6Cj53Zp/W08HwgxaPXdkVaRNYHB/eAatEtSm
1ldtoorfPc+mVlzbwCwfbpIs2uqW5rF78ne37qy2o+iVnJptq9AzPnlC03+zhhB9
JwmjUXVtPuqQZ96tFl0fAT77xGSLzCO8yfEDrxCqdWz2wneShSbCCsC15JB07OgO
StE+MsVBkwe5+PNzAlAr8NZ6f8mzeY/FzaBzlhYw5+c1yyzXJqp+gjRXWrLpD3Ho
hGOvIXIvCBnyVrYI/HPe6DR5w7oteui9Rt0xfUUudaTkt0iz7fc23eGboZ+bpvgT
gbd/kYK6JOrxawMyfBYxrR5zDHIJX0Mws99DNgACKBUfFadKAfwFw0+0airY5WAI
Xs8yhCb5XGwyzVpcB30BrQbWtqdI0PoE9usNvNbH3YFGfuS8oRmAJEgUUQnwOoGK
jMWtHacw0n8QESdRM274LJvLd9nwawYU4svJpf06FtKPqGH3nXefL741NO9KzDAG
PM11YScyJVfYdBDXFM86HU1fBGTKlkLcG/qMJxOqppY4wydRI3koSH6A78nO2QaJ
yqjTOQyCNHaSlmGjdiOvhJ8y1PiazHnuvWBx6z+7JJF2ukqqfjlSARwyfkfnRUIY
la7ZYEqcc56eoPAiElhvrg==
-----END CERTIFICATE-----`;
const PAGASA_CA = [...tls.rootCertificates, PAGASA_INTERMEDIATE_CA];

function httpsGetText(url, headers, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        ca: PAGASA_CA,
        headers: { "user-agent": "IsItJustMe/1.0", ...headers },
        timeout: timeoutMs,
      },
      (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve(data));
        res.on("error", reject);
      }
    );
    req.on("timeout", () => req.destroy(new Error("Request timed out.")));
    req.on("error", reject);
  });
}

async function fetchPagasaText(url, options = {}) {
  try {
    return await httpsGetText(url, options.headers || {}, options.timeout || FEED_TIMEOUT_MS);
  } catch (err) {
    // Fall back to the normal fetch in case the host fixes its chain.
    return await fetchText(url, options);
  }
}

const cache = new Map();

function round5(n) {
  return Math.round(n * 100000) / 100000;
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

function validPoint(lat, lng) {
  return (
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180
  );
}

function bboxAround(lat, lng, radiusKm) {
  const dLat = radiusKm / 110.57;
  const dLng = radiusKm / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return {
    minLat: Math.max(-90, lat - dLat),
    maxLat: Math.min(90, lat + dLat),
    minLng: Math.max(-180, lng - dLng),
    maxLng: Math.min(180, lng + dLng),
  };
}

async function cached(key, ttlMs, load) {
  const hit = cache.get(key);
  if (hit?.error && Date.now() - hit.at < FAIL_RETRY_MS) throw hit.error;
  if (hit && hit.data !== undefined && Date.now() - hit.at < ttlMs) return hit.data;
  if (hit?.pending) return hit.pending;

  const pending = load()
    .then((data) => {
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .catch((err) => {
      if (hit && hit.data !== undefined) cache.set(key, { at: hit.at, data: hit.data });
      else cache.set(key, { at: Date.now(), error: err });
      throw err;
    });
  cache.set(key, { at: hit?.at ?? 0, data: hit?.data, pending });
  return pending;
}

async function fetchText(url, options = {}) {
  const res = await fetch(url, {
    method: options.method || "GET",
    headers: { "user-agent": "IsItJustMe/1.0", ...(options.headers || {}) },
    body: options.body,
    signal: AbortSignal.timeout(options.timeout || FEED_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function decodeXml(text) {
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function xmlTag(block, name) {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decodeXml(m[1].trim()) : "";
}

// ---------- NASA EONET ----------
function eonetPoint(event) {
  const list = Array.isArray(event.geometry) ? event.geometry : [];
  const geom = list[list.length - 1];
  if (!geom) return null;
  if (geom.type === "Point") {
    return {
      lng: Number(geom.coordinates?.[0]),
      lat: Number(geom.coordinates?.[1]),
      date: geom.date,
    };
  }
  const ring =
    geom.type === "Polygon"
      ? geom.coordinates?.[0]
      : geom.type === "LineString"
        ? geom.coordinates
        : null;
  if (!Array.isArray(ring) || !ring.length) return null;
  let lat = 0;
  let lng = 0;
  let n = 0;
  for (const p of ring) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const a = Number(p[0]);
    const b = Number(p[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    lng += a;
    lat += b;
    n++;
  }
  return n ? { lat: lat / n, lng: lng / n, date: geom.date } : null;
}

async function loadEonet() {
  const data = JSON.parse(await fetchText(EONET_URL, { headers: { accept: "application/json" } }));
  const out = [];
  for (const event of data?.events || []) {
    const point = eonetPoint(event);
    if (!point || !validPoint(point.lat, point.lng)) continue;
    const categoryIds = (event.categories || []).map((c) => c.id);
    const sourceUrl =
      (event.sources || []).find((s) => s?.url)?.url || event.link || null;
    out.push({
      id: `eonet:${event.id}`,
      source: "NASA EONET",
      sourceUrl,
      utility: categoryIds.includes("floods") ? "flood" : "hazard",
      title: event.title || "Natural event",
      lat: round5(point.lat),
      lng: round5(point.lng),
      createdAt: Date.parse(point.date) || Date.now(),
    });
  }
  return out;
}

// ---------- GDACS (UN / European Commission) ----------
async function loadGdacs() {
  // The GDACS RSS file is large and can take 8-10 seconds to download.
  const xml = await fetchText(GDACS_URL, {
    headers: { accept: "application/xml, text/xml;q=0.9, */*;q=0.5" },
    timeout: 3000,
  });
  const out = [];
  for (const chunk of xml.split("<item>").slice(1)) {
    const block = chunk.split("</item>")[0];
    if (xmlTag(block, "gdacs:iscurrent") !== "true") continue;
    const level = xmlTag(block, "gdacs:alertlevel");
    if (level !== "Orange" && level !== "Red") continue;

    const lat = Number(xmlTag(block, "geo:lat"));
    const lng = Number(xmlTag(block, "geo:long"));
    if (!validPoint(lat, lng)) continue;

    const type = xmlTag(block, "gdacs:eventtype");
    const eventId = xmlTag(block, "gdacs:eventid");
    const link = xmlTag(block, "link").replace(/^http:/, "https:");
    const date =
      Date.parse(xmlTag(block, "gdacs:fromdate")) ||
      Date.parse(xmlTag(block, "pubDate")) ||
      Date.now();

    out.push({
      id: `gdacs:${eventId || `${type}-${out.length}`}`,
      source: "GDACS (UN)",
      sourceUrl: link || null,
      utility: type === "FL" ? "flood" : "hazard",
      title: xmlTag(block, "title") || `${level} ${type} alert`,
      lat: round5(lat),
      lng: round5(lng),
      createdAt: date,
    });
  }
  return out;
}

// ---------- USGS earthquakes ----------
async function loadUsgs() {
  const data = JSON.parse(
    await fetchText(USGS_URL, { headers: { accept: "application/json" } })
  );
  const out = [];
  for (const feature of data?.features || []) {
    const props = feature.properties || {};
    const coords = feature.geometry?.coordinates;
    const mag = Number(props.mag);
    const lat = Number(coords?.[1]);
    const lng = Number(coords?.[0]);
    if (!Number.isFinite(mag) || !validPoint(lat, lng)) continue;
    out.push({
      id: `usgs:${feature.id}`,
      source: "USGS",
      sourceUrl: props.url || null,
      utility: "hazard",
      title: `M${mag.toFixed(1)} earthquake: ${props.place || "location unknown"}`,
      lat: round5(lat),
      lng: round5(lng),
      createdAt: Number(props.time) || Date.now(),
    });
  }
  return out;
}

// ---------- PHIVOLCS earthquakes and tsunami alerts (via GarbinWx) ----------
// GarbinWx is a free, keyless public service that republishes PHIVOLCS data
// (CC BY-SA 4.0).
async function loadPhivolcsQuakes() {
  const data = JSON.parse(
    await fetchText(PHIVOLCS_QUAKES_URL, { headers: { accept: "application/json" } })
  );
  const now = Date.now();
  const out = [];
  for (const eq of data?.earthquakes || []) {
    const mag = Number(eq.magnitude);
    const lat = Number(eq.latitude);
    const lng = Number(eq.longitude);
    const at = Date.parse(eq.timestamp_iso);
    if (!Number.isFinite(mag) || mag < QUAKE_MIN_MAG) continue;
    if (!Number.isFinite(at) || now - at > QUAKE_MAX_AGE_MS) continue;
    if (!validPoint(lat, lng)) continue;
    const bulletin =
      typeof eq.bulletin_url === "string" && /^https?:\/\//.test(eq.bulletin_url)
        ? eq.bulletin_url.replace(/\\/g, "/")
        : null;
    out.push({
      id: `phivolcs-eq:${at}:${lat.toFixed(2)}:${lng.toFixed(2)}`,
      source: "PHIVOLCS (GarbinWx)",
      sourceUrl: bulletin,
      utility: "hazard",
      title: `M${mag.toFixed(1)} earthquake: ${eq.location || "location unknown"}`,
      lat: round5(lat),
      lng: round5(lng),
      createdAt: at,
    });
    if (out.length >= 60) break; // feed is newest first
  }
  return out;
}

export function parsePhivolcsTsunami(data) {
  const out = [];
  for (const [i, t] of (data?.tsunami || []).entries()) {
    const lat = Number(t.latitude);
    const lng = Number(t.longitude);
    if (!validPoint(lat, lng)) continue;
    const url = (t.bulletin_urls || []).find((b) => typeof b?.url === "string")?.url || null;
    const title =
      t.threat_description ||
      `Tsunami ${String(t.threat_level || "alert").toLowerCase()}${
        t.location ? `: ${t.location}` : ""
      }`;
    out.push({
      id: `phivolcs-tsunami:${t.date_time || i}`,
      source: "PHIVOLCS",
      sourceUrl: url,
      utility: "hazard",
      title,
      lat: round5(lat),
      lng: round5(lng),
      createdAt: Date.parse(t.date_time) || null,
    });
  }
  return out;
}

async function loadPhivolcsTsunami() {
  const data = JSON.parse(
    await fetchText(PHIVOLCS_TSUNAMI_URL, { headers: { accept: "application/json" } })
  );
  return parsePhivolcsTsunami(data);
}

// ---------- Baguio City road closures ----------
function geometryMidpoint(geometry) {
  const pts = [];
  const walk = (node) => {
    if (!Array.isArray(node)) return;
    if (typeof node[0] === "number" && typeof node[1] === "number") {
      pts.push([Number(node[0]), Number(node[1])]);
      return;
    }
    for (const child of node) walk(child);
  };
  walk(geometry?.coordinates);
  if (!pts.length) return null;
  let lng = 0;
  let lat = 0;
  for (const [x, y] of pts) {
    lng += x;
    lat += y;
  }
  return { lat: lat / pts.length, lng: lng / pts.length };
}

export function parseBaguioClosures(data) {
  const updatedAt = Date.parse(data?.updated);
  const out = [];
  for (const [i, feature] of (data?.features || []).entries()) {
    const point = geometryMidpoint(feature?.geometry);
    if (!point || !validPoint(point.lat, point.lng)) continue;
    const p = feature.properties || {};
    const from = cleanText(p.closure_from || "");
    const to = cleanText(p.closure_destination || "");
    const road =
      cleanText(p.street_name || "") ||
      (from && to && from !== to ? `${from} – ${to}` : from || to) ||
      "Road closure";
    const info =
      typeof p.info_url === "string" && /^https?:\/\//i.test(p.info_url) ? p.info_url : null;
    out.push({
      id: `baguio:${feature.id ?? i}:${road}`,
      source: "Baguio City Government",
      sourceUrl: info || BAGUIO_CLOSURES_PAGE,
      utility: "closure",
      title: `${road}${p.reason ? ` (${cleanText(p.reason).toLowerCase()})` : ""}`,
      lat: round5(point.lat),
      lng: round5(point.lng),
      createdAt: Date.parse(p.begin_date) || updatedAt || null,
    });
  }
  return out;
}

async function loadBaguioClosures() {
  const data = JSON.parse(
    await fetchText(BAGUIO_CLOSURES_URL, {
      headers: { accept: "application/json" },
      timeout: 15000,
    })
  );
  return parseBaguioClosures(data);
}

// ---------- OpenStreetMap road works and closures (Overpass) ----------
function parseOsmRoadEvents(text) {
  const data = JSON.parse(text);
  const out = [];
  const seen = new Set();
  for (const el of data?.elements || []) {
    if (el.type !== "way" || !el.center) continue;
    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const lat = Number(el.center.lat);
    const lng = Number(el.center.lon);
    if (!validPoint(lat, lng)) continue;

    const tags = el.tags || {};
    const name = tags.name || tags.ref || "";
    const kind = tags.construction ? "Road works" : "Road closed";
    // Open road works (construction=minor) slow traffic but do not close the road.
    const openWorks = tags.construction === "minor" && tags.highway !== "construction";
    out.push({
      id: `osm:${key}`,
      source: "OpenStreetMap",
      sourceUrl: `https://www.openstreetmap.org/${key}`,
      utility: openWorks ? "roadworks" : "closure",
      title: name ? `${kind}: ${name}` : kind,
      lat: round5(lat),
      lng: round5(lng),
      createdAt: null,
    });
  }
  return out;
}

function osmKey(box) {
  return `osm:${[box.minLat, box.minLng, box.maxLat, box.maxLng]
    .map((v) => v.toFixed(3))
    .join(",")}`;
}

async function loadOsmRoadEvents(box) {
  const bbox = [box.minLat, box.minLng, box.maxLat, box.maxLng]
    .map((v) => v.toFixed(5))
    .join(",");
  const roadClass =
    "^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road|construction)$";
  const query = `[out:json][timeout:8];(way["highway"~"${roadClass}"]["construction"](${bbox});way["highway"~"${roadClass}"]["access"="no"](${bbox}););out center tags 20;`;

  let lastErr = null;
  for (const url of OVERPASS_URLS) {
    try {
      const text = await fetchText(url, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ data: query }).toString(),
        timeout: OVERPASS_TIMEOUT_MS,
      });
      return parseOsmRoadEvents(text);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("No Overpass endpoint answered.");
}

function osmRoadEventsInBox(box, padDeg = 0.01) {
  const padded = {
    minLat: box.minLat - padDeg,
    maxLat: box.maxLat + padDeg,
    minLng: box.minLng - padDeg,
    maxLng: box.maxLng + padDeg,
  };
  return cached(osmKey(padded), OSM_TTL_MS, () => loadOsmRoadEvents(padded));
}

// ---------- PAGASA FFWS river water levels (Pasig, Marikina, Tullahan) ----------
// Water levels are read from PAGASA's public station map. Only stations at
// or above their official Alert, Alarm, or Critical level become alerts.
function ffwsTimeSlots() {
  // Manila is UTC+8. Data is stored in 10-minute slots.
  const now = Date.now() + 8 * 60 * 60 * 1000;
  const floored = now - (Math.floor(now / 60000) % 10) * 60000;
  const pad = (n) => String(n).padStart(2, "0");
  const out = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(floored - i * 10 * 60000);
    out.push(
      `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(
        d.getUTCHours()
      )}${pad(d.getUTCMinutes())}`
    );
  }
  return out;
}

function ffwsNumber(value) {
  const n = parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : NaN;
}

function ffwsLevel(wl, alert, alarm, critical) {
  if (Number.isFinite(critical) && wl >= critical) return "Critical";
  if (Number.isFinite(alarm) && wl >= alarm) return "Alarm";
  if (Number.isFinite(alert) && wl >= alert) return "Alert";
  return null;
}

export function parseFfwsWaterLevels(list) {
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    const lat = Number(s?.lat);
    const lng = Number(s?.lon);
    if (!validPoint(lat, lng)) continue;
    const wl = ffwsNumber(s?.wl);
    if (!Number.isFinite(wl)) continue;
    const alert = ffwsNumber(s?.alertwl);
    const alarm = ffwsNumber(s?.alarmwl);
    const critical = ffwsNumber(s?.criticalwl);
    const level = ffwsLevel(wl, alert, alarm, critical);
    if (!level) continue;
    const threshold = level === "Critical" ? critical : level === "Alarm" ? alarm : alert;
    const basin = FFWS_BASINS[String(s.obscd || "").slice(0, 3)] || "river";
    const name = cleanText(s.obsnm || "Water level station");
    out.push({
      id: `pagasa-ffws:${s.obscd}:${level}`,
      source: "PAGASA FFWS",
      sourceUrl: `${FFWS_BASE}/water/map.do`,
      utility: "flood",
      title: `${name} (${basin}): ${level} level, ${wl.toFixed(2)} m (threshold ${threshold.toFixed(
        2
      )} m)`,
      lat: round5(lat),
      lng: round5(lng),
      createdAt: parsePhTime(s.timestr) ?? Date.now(),
    });
  }
  return out;
}

async function loadFfwsWaterLevels() {
  let last = [];
  for (const slot of ffwsTimeSlots()) {
    const text = await fetchPagasaText(`${FFWS_BASE}/water/map_list.do?ymdhm=${slot}&basin=`, {
      headers: {
        accept: "application/json",
        referer: `${FFWS_BASE}/water/map.do`,
        "x-requested-with": "XMLHttpRequest",
      },
    });
    const list = JSON.parse(text);
    if (!Array.isArray(list)) continue;
    last = list;
    if (list.some((s) => Number.isFinite(ffwsNumber(s?.wl)))) return parseFfwsWaterLevels(list);
  }
  return parseFfwsWaterLevels(last);
}

// ---------- PAGASA FloodCaster river basin flood watch ----------
// Returns only basins with an active flood watch or warning status.
export function parseFloodcasterBasins(data) {
  const out = [];
  const byBasin = data?.by_basin || {};
  const at = Date.parse(data?.updated_at) || Date.now();
  for (const [basin, raw] of Object.entries(byBasin)) {
    const status = cleanText(raw);
    if (!status) continue;
    if (/^non[-\s]?flood/i.test(status)) continue;
    if (!/flood|watch|warning|alert/i.test(status)) continue;
    out.push({ basin, status, at });
  }
  return out;
}

function geometryCenter(geometry) {
  let lat = 0;
  let lng = 0;
  let n = 0;
  const walk = (node) => {
    if (!Array.isArray(node)) return;
    if (typeof node[0] === "number" && typeof node[1] === "number") {
      const x = Number(node[0]);
      const y = Number(node[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        lng += x;
        lat += y;
        n++;
      }
      return;
    }
    for (const child of node) walk(child);
  };
  walk(geometry?.coordinates);
  return n ? { lat: lat / n, lng: lng / n } : null;
}

async function basinCenters() {
  return cached("floodcaster-basin-centers", 12 * 60 * 60 * 1000, async () => {
    const data = JSON.parse(
      await fetchPagasaText(BASIN_GEOMETRY_URL, {
        headers: { accept: "application/json" },
        timeout: 15000,
      })
    );
    const centers = {};
    for (const feature of data?.features || []) {
      const name = feature?.properties?.layer;
      const center = geometryCenter(feature?.geometry);
      if (name && center && validPoint(center.lat, center.lng)) centers[name] = center;
    }
    return centers;
  });
}

function basinCenterFor(basin, centers) {
  if (centers[basin]) return centers[basin];
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "");
  const target = norm(basin);
  for (const name of Object.keys(centers)) {
    const n = norm(name);
    if (target === n || target.includes(n) || n.includes(target)) return centers[name];
  }
  if (/pasig/i.test(basin)) {
    const hit = Object.keys(centers).find((name) => /pasig/i.test(name));
    if (hit) return centers[hit];
  }
  return null;
}

async function loadFloodcasterFloodWatch() {
  const data = JSON.parse(
    await fetchPagasaText(`${FLOODCASTER_BASE}/river-basin-status.php`, {
      headers: { accept: "application/json" },
    })
  );
  const active = parseFloodcasterBasins(data);
  if (!active.length) return [];
  let centers = {};

  try {
    centers = await basinCenters();
  } catch {
    /* no map position available */
  }
  const out = [];
  for (const b of active) {
    const center = basinCenterFor(b.basin, centers);
    if (!center) continue;
    const label = b.basin.replace(/_/g, " ");
    out.push({
      id: `pagasa-floodcaster:${b.basin}`,
      source: "PAGASA FloodCaster",
      sourceUrl: `${FLOODCASTER_BASE}/`,
      utility: "flood",
      title: `${label} river basin: ${b.status}`,
      lat: round5(center.lat),
      lng: round5(center.lng),
      createdAt: b.at,
    });
  }
  return out;
}

// ---------- PAGASA CAP alerts (Philippines) ----------
const PANAHON_URL = "https://www.panahon.gov.ph/";
const PAGASA_TTL_MS = 10 * 60 * 1000;

function parsePhTime(text) {
  if (!text) return null;
  const t = Date.parse(`${String(text).replace(" ", "T")}+08:00`);
  return Number.isFinite(t) ? t : null;
}

function cleanText(text) {
  return String(text || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// PAGASA shapes are nested arrays of [lat, lng] rings at any depth.
function collectRings(node, rings) {
  if (!Array.isArray(node) || !node.length) return;
  const first = node[0];
  if (Array.isArray(first) && typeof first[0] === "number" && typeof first[1] === "number") {
    const ring = [];
    for (const p of node) {
      if (!Array.isArray(p)) continue;
      const a = Number(p[0]);
      const b = Number(p[1]);
      // Some shapes are [lat, lng] and some are [lng, lat]. In the
      // Philippines a value above 90 can only be a longitude.
      const lat = Math.abs(a) > 90 ? b : a;
      const lng = Math.abs(a) > 90 ? a : b;
      if (validPoint(lat, lng)) ring.push([lat, lng]);
    }
    if (ring.length >= 3) rings.push(ring);
    return;
  }
  for (const child of node) collectRings(child, rings);
}

async function loadPagasa() {
  const home = await fetchText(PANAHON_URL, { headers: { accept: "text/html" } });
  const token = home.match(/<meta name="csrf-token" content="([^"]+)"/)?.[1];
  if (!token) throw new Error("No page token.");

  const data = JSON.parse(
    await fetchText(`${PANAHON_URL}api/v1/cap-alerts?token=${encodeURIComponent(token)}`, {
      headers: { accept: "application/json", referer: PANAHON_URL },
    })
  );
  const now = Date.now();
  const out = [];
  for (const alert of data?.data?.alert_data || []) {
    const event = String(alert.event || "").toUpperCase();
    if (!event || event === "NOTE") continue;
    const validAt = parsePhTime(alert.valid_date);
    if (validAt !== null && validAt < now) continue;

    const rings = [];
    for (const entry of alert.provinces || []) {
      if (typeof entry?.shape !== "string") continue;
      try {
        collectRings(JSON.parse(entry.shape), rings);
      } catch {
        /* skip broken shapes */
      }
    }
    if (!rings.length) continue;

    const title = cleanText(alert.headline) || `${event} advisory`;
    out.push({
      id: `pagasa:${alert.identifier || title}`,
      source: "PAGASA",
      sourceUrl: PANAHON_URL,
      utility: event === "FLOOD" || event === "RAINFALL" ? "flood" : "hazard",
      title,
      createdAt: parsePhTime(alert.issued_date) ?? now,
      rings,
    });
  }
  return out;
}

function ringCenter(ring) {
  let lat = 0;
  let lng = 0;
  for (const [a, b] of ring) {
    lat += a;
    lng += b;
  }
  return { lat: lat / ring.length, lng: lng / ring.length };
}

function inRing(lat, lng, ring) {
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

async function pagasaAlerts(lat, lng, radiusKm) {
  const alerts = await cached("pagasa", PAGASA_TTL_MS, loadPagasa);
  const out = [];
  for (const alert of alerts) {
    let spot = null;
    let nearest = null;
    for (const ring of alert.rings) {
      const center = ringCenter(ring);
      const d = haversineKm(lat, lng, center.lat, center.lng);
      if (!nearest || d < nearest.d) nearest = { center, d };
      if (inRing(lat, lng, ring)) {
        spot = { center, d: 0, area: true };
        break;
      }
    }
    if (!spot) {
      if (!nearest) continue;
      spot = { center: nearest.center, d: nearest.d, area: false };
    }
    const { rings: _rings, ...rest } = alert;
    out.push({
      ...rest,
      lat: round5(spot.center.lat),
      lng: round5(spot.center.lng),
      distanceKm: Math.round(spot.d * 10) / 10,
      area: spot.area,
      nearby: spot.area || spot.d <= radiusKm,
      _d: spot.d,
    });
  }
  return out;
}

// ---------- Public API ----------
// All active official alerts, at any distance. Each alert has a `nearby`
// flag so cards and the verdict can still count only alerts close to you.
export async function officialReports(lat, lng, radiusKm) {
  const box = bboxAround(lat, lng, radiusKm);
  const feeds = [
    ["EONET", cached("eonet", EONET_TTL_MS, loadEonet)],
    ["GDACS", cached("gdacs", GDACS_TTL_MS, loadGdacs)],
    ["PHIVOLCS earthquakes", cached("phivolcs-quakes", PHIVOLCS_TTL_MS, loadPhivolcsQuakes)],
    ["USGS", cached("usgs", USGS_TTL_MS, loadUsgs)],
    ["PHIVOLCS tsunami", cached("phivolcs-tsunami", PHIVOLCS_TTL_MS, loadPhivolcsTsunami)],
    ["OpenStreetMap", osmRoadEventsInBox(box)],
    ["PAGASA", pagasaAlerts(lat, lng, radiusKm)],
    ["PAGASA FFWS", cached("pagasa-ffws", FFWS_TTL_MS, loadFfwsWaterLevels)],
    [
      "PAGASA FloodCaster",
      cached("floodcaster-basins", FLOODCASTER_TTL_MS, loadFloodcasterFloodWatch),
    ],
    ["Baguio City", cached("baguio-closures", BAGUIO_TTL_MS, loadBaguioClosures)],
  ];
  const FEED_TIMEOUT_MS = 4000;
  const results = await Promise.allSettled(
    feeds.map(([, p]) =>
      Promise.race([
        p,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Feed timed out")), FEED_TIMEOUT_MS)
        ),
      ])
    )
  );

  const all = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") all.push(...r.value);
    else console.error(`Official feed ${feeds[i][0]} failed:`, r.reason?.message || r.reason);
  });

  // Keep one report when two global feeds describe the same event. Area
  // alerts and local road events stay separate.
  const keepSeparate = new Set([
    "OpenStreetMap",
    "PAGASA",
    "PAGASA FFWS",
    "PAGASA FloodCaster",
    "PHIVOLCS",
    "Baguio City Government",
  ]);
  const unique = [];
  for (const report of all) {
    if (
      !keepSeparate.has(report.source) &&
      unique.some(
        (k) =>
          !keepSeparate.has(k.source) &&
          k.utility === report.utility &&
          haversineKm(k.lat, k.lng, report.lat, report.lng) <= DEDUPE_KM
      )
    ) {
      continue;
    }
    unique.push(report);
  }

  return unique
    .map((report) => {
      if (report._d !== undefined) return report;
      const d = haversineKm(lat, lng, report.lat, report.lng);
      return {
        ...report,
        distanceKm: Math.round(d * 10) / 10,
        nearby: d <= radiusKm,
        _d: d,
      };
    })
    .sort((a, b) => Number(b.nearby) - Number(a.nearby) || a._d - b._d)
    .slice(0, MAX_OFFICIAL_REPORTS)
    .map(({ _d, ...report }) => report);
}

function inBox(lat, lng, box, padDeg = 0.02) {
  return (
    lat >= box.minLat - padDeg &&
    lat <= box.maxLat + padDeg &&
    lng >= box.minLng - padDeg &&
    lng <= box.maxLng + padDeg
  );
}

// Official road events and flood area alerts that may affect a route.
// OpenStreetMap and Baguio give road closures and road works. PAGASA gives
// flood and rain area shapes.
export async function officialHazardsForRoute(coords) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lng, lat] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const box = { minLat, minLng, maxLat, maxLng };
  const roadEvents = [];

  try {
    for (const event of await osmRoadEventsInBox(box)) {
      if (inBox(event.lat, event.lng, box)) roadEvents.push(event);
    }
  } catch (err) {
    console.error("OpenStreetMap road works failed for route:", err?.message || err);
  }

  try {
    const closures = await cached("baguio-closures", BAGUIO_TTL_MS, loadBaguioClosures);
    for (const event of closures) {
      if (inBox(event.lat, event.lng, box, 0.05)) roadEvents.push(event);
    }
  } catch (err) {
    console.error("Baguio road closures failed for route:", err?.message || err);
  }

  let areas = [];
  try {
    areas = await cached("pagasa", PAGASA_TTL_MS, loadPagasa);
  } catch (err) {
    console.error("PAGASA alerts failed for route:", err?.message || err);
  }

  return { roadEvents, areas };
}
