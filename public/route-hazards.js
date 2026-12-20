// Pure helpers for route hazard voice alerts. Shared by the browser app and unit tests.
(function (root) {
  "use strict";

  const HAZARD_ON_ROUTE_KM = 0.7;
  const HAZARD_SPEAK_M = 500;
  const VOICE_OFF_ROUTE_M = 400;

  const TRAVEL_NAMES = {
    flood: "Flood",
    traffic: "Traffic",
    roadworks: "Roadworks",
    closure: "Road closure",
    accident: "Accident",
    hazard: "Road hazard",
  };

  const VOICE_LABELS = {
    flood: "Flood",
    traffic: "Heavy traffic",
    roadworks: "Road works",
    closure: "Road closure",
    accident: "Accident",
    hazard: "Road hazard",
  };

  function haversineM(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }


  function bearing(lat1, lng1, lat2, lng2) {
    const toRad=(d)=>(d*Math.PI)/180;
    const y=Math.sin(toRad(lng2-lng1))*Math.cos(toRad(lat2));
    const x=Math.cos(toRad(lat1))*Math.sin(toRad(lat2))-Math.sin(toRad(lat1))*Math.cos(toRad(lat2))*Math.cos(toRad(lng2-lng1));
    const brng=Math.atan2(y,x)*180/Math.PI;
    return (brng+360)%360;
  }

  function projectOnRoute(geometry, lat, lng) {
    if (!Array.isArray(geometry) || geometry.length < 2) return null;
    const kx = 111320 * Math.cos((lat * Math.PI) / 180);
    const ky = 110540;
    let along = 0;
    let best = null;
    for (let i = 0; i < geometry.length - 1; i++) {
      const [aLat, aLng] = geometry[i];
      const [bLat, bLng] = geometry[i + 1];
      const ax = (aLng - lng) * kx;
      const ay = (aLat - lat) * ky;
      const bx = (bLng - lng) * kx;
      const by = (bLat - lat) * ky;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      const offM = Math.hypot(ax + t * dx, ay + t * dy);
      const segLen = haversineM(aLat, aLng, bLat, bLng);
      if (!best || offM < best.offM) {
        best = { alongM: along + t * segLen, offM };
      }
      along += segLen;
    }
    return best;
  }

  function voiceLabel(h) {
    return VOICE_LABELS[h.utility] || (TRAVEL_NAMES[h.utility] ? `${TRAVEL_NAMES[h.utility]} problem` : "Road hazard");
  }

  function cleanSpeechTitle(title) {
    return String(title || "")
      .replace(/[#_]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function buildVoiceHazards(r) {
    const list = [];
    for (const h of (r && r.hazards) || []) {
      const name = TRAVEL_NAMES[h.utility];
      if (!name) continue;
      const onRoute =
        h.routeDistanceKm <= HAZARD_ON_ROUTE_KM || (h.area && h.routeDistanceKm === 0);
      if (!onRoute) continue;
      const p = projectOnRoute(r.geometry, h.lat, h.lng);
      if (!p) continue;
      const area = Boolean(h.area);
      list.push({
        key: h.key || `${h.kind}:${h.id}`,
        label: area ? cleanSpeechTitle(h.title) || "Area alert" : voiceLabel(h),
        area,
        alongM: p.alongM,
      });
    }
    list.sort((a, b) => a.alongM - b.alongM);
    return list;
  }

  function mergeRouteVoiceState(rv, r) {
    const oldKeys = new Set(((rv && rv.hazards) || []).map((h) => h.key));
    const fresh = buildVoiceHazards(r);
    const freshKeys = new Set(fresh.map((h) => h.key));
    const added = fresh.filter((h) => !oldKeys.has(h.key));
    const removed = [...oldKeys].some((k) => !freshKeys.has(k));
    return {
      route: r,
      hazards: fresh,
      announced: new Set((rv && rv.announced) || []),
      added,
      removed,
      hasChanges: added.length > 0 || removed,
    };
  }

  function selectHazardsToAnnounce(hazards, announced, here, opts) {
    opts = opts || {};
    const offRouteM = opts.offRouteM != null ? opts.offRouteM : VOICE_OFF_ROUTE_M;
    const speakM = opts.speakM != null ? opts.speakM : HAZARD_SPEAK_M;
    const cooldownMs = opts.cooldownMs != null ? opts.cooldownMs : 3000;
    const now = opts.now != null ? opts.now : Date.now();
    const lastSpokeAt = opts.lastSpokeAt != null ? opts.lastSpokeAt : 0;
    const force = !!opts.force;
    const nextAnnounced = new Set(announced || []);
    if (!here || here.offM > offRouteM) {
      return { toSpeak: [], announced: nextAnnounced, spoke: false, reason: "off-route" };
    }
    const fresh = [];
    for (const h of hazards || []) {
      if (nextAnnounced.has(h.key)) continue;
      const ahead = h.alongM - here.alongM;
      if (ahead < -100 && !h.area) {
        nextAnnounced.add(h.key);
        continue;
      }
      if (ahead <= speakM || h.area) {
        fresh.push({ h, ahead: Math.max(0, ahead) });
      }
    }
    if (!fresh.length) {
      return { toSpeak: [], announced: nextAnnounced, spoke: false, reason: "none" };
    }
    if (!force && now - lastSpokeAt < cooldownMs) {
      return { toSpeak: [], announced: nextAnnounced, spoke: false, reason: "cooldown" };
    }
    fresh.sort((a, b) => a.ahead - b.ahead);
    for (const f of fresh) nextAnnounced.add(f.h.key);
    return { toSpeak: fresh, announced: nextAnnounced, spoke: true, reason: "ok" };
  }

  function sameRoute(a, b) {
    if (!a || !b || !a.from || !b.from || !a.to || !b.to) return false;
    const near = (p, q) => Math.abs(p.lat - q.lat) < 1e-5 && Math.abs(p.lng - q.lng) < 1e-5;
    return near(a.from, b.from) && near(a.to, b.to);
  }

  function spokenDistance(m) {
    if (m <= 60) return "just ahead";
    if (m < 1000) return `in ${Math.max(50, Math.round(m / 50) * 50)} meters`;
    return `in ${(m / 1000).toFixed(1)} kilometers`;
  }


  function computeNavProgress(route, here, mode) {
    if (!route || !here) return null;
    const totalM = (route.distanceKm || 0) * 1000;
    const remainingM = Math.max(0, totalM - here.alongM);
    const remainingKm = (remainingM / 1000).toFixed(1);
    const speedKmh = mode === "walk" ? 5 : 35;
    const remainingMin = Math.max(1, Math.round((remainingM / 1000 / speedKmh) * 60));
    const offRoute = here.offM > 80;
    const icon = mode === "walk" ? "🚶 " : "🚗 ";
    const text =
      icon + `${remainingKm} km left · ~${remainingMin} min` + (offRoute ? " · off route" : "");
    return { remainingM, remainingKm, remainingMin, offRoute, text };
  }


  function estimatePosition(lat, lng, speedMps, headingDeg, elapsedSec) {
    if (lat == null || lng == null) return null;
    const speed = Number.isFinite(speedMps) && speedMps > 0 ? speedMps : 0;
    const heading = Number.isFinite(headingDeg) ? headingDeg : null;
    if (speed <= 0 || heading == null || !(elapsedSec > 0)) {
      return { lat, lng };
    }
    const distanceM = speed * elapsedSec;
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const brng = toRad(heading);
    const lat1 = toRad(lat);
    const lng1 = toRad(lng);
    const angDist = distanceM / R;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angDist) + Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng));
    const lng2 = lng1 + Math.atan2(Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1), Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2));
    return { lat: (lat2 * 180) / Math.PI, lng: (lng2 * 180) / Math.PI };
  }


  function deadReckonExpired(sinceRealSec) {
    return (Number(sinceRealSec) || 0) > 30;
  }

  function isBetterRoute(current, candidate) {
    if (!current || !candidate) return false;
    const shorter =
      typeof candidate.distanceKm === "number" &&
      typeof current.distanceKm === "number" &&
      candidate.distanceKm < current.distanceKm - 0.3;
    const fewerHazards =
      Array.isArray(candidate.remaining) &&
      Array.isArray(current.remaining) &&
      candidate.remaining.length < current.remaining.length;
    return shorter || fewerHazards;
  }

  const api = {
    projectOnRoute,
    haversineM,
    voiceLabel,
    cleanSpeechTitle,
    buildVoiceHazards,
    mergeRouteVoiceState,
    selectHazardsToAnnounce,
    sameRoute,
    spokenDistance,
    bearing,
    computeNavProgress,
    estimatePosition,
    deadReckonExpired,
    isBetterRoute,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.RouteHazards = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null));