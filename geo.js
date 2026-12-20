// Distance helpers for the traffic-light cost model.
// Coordinates are [lng, lat] arrays (GeoJSON order) unless noted.

const EARTH_RADIUS_M = 6371000;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

// Distance in meters from a point to a single segment [a,b] (each [lng,lat]).
export function distanceToSegmentMeters(lat, lng, a, b) {
  // Work in (east, north) meters relative to the query point.
  const meanLat = toRad((a[1] + b[1]) / 2);
  // Use segment endpoints relative to the query point.
  const axm = toRad(a[0] - lng) * Math.cos(toRad(a[1])) * EARTH_RADIUS_M;
  const aym = toRad(a[1] - lat) * EARTH_RADIUS_M;
  const bxm = toRad(b[0] - lng) * Math.cos(toRad(b[1])) * EARTH_RADIUS_M;
  const bym = toRad(b[1] - lat) * EARTH_RADIUS_M;
  const dx = bxm - axm;
  const dy = bym - aym;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) {
    t = -(axm * dx + aym * dy) / len2;
    t = Math.max(0, Math.min(1, t));
  }
  const cx = axm + t * dx;
  const cy = aym + t * dy;
  return Math.sqrt(cx * cx + cy * cy);
}

// Minimum distance in meters from a point to a polyline (coords: [lng,lat][]).
export function distanceToPolylineMeters(lat, lng, coords) {
  if (!coords || coords.length < 2) return Infinity;
  let min = Infinity;
  for (let i = 1; i < coords.length; i++) {
    const d = distanceToSegmentMeters(lat, lng, coords[i - 1], coords[i]);
    if (d < min) min = d;
  }
  return min;
}

// Count signals within thresholdM meters of the route.
export function countSignalsNearRoute(coords, signals, thresholdM = 25) {
  let n = 0;
  for (const s of signals || []) {
    if (distanceToPolylineMeters(s.lat, s.lng, coords) <= thresholdM) n++;
  }
  return n;
}

// Apply a 30-second penalty per traffic signal near each route.
// Mutates the route objects and returns them.
export function applyTrafficLightPenalty(routes, signals) {
  for (const r of routes || []) {
    const count = countSignalsNearRoute(r.coords || [], signals || [], 25);
    r.trafficLightCount = count;
    r.durationSec = (r.durationSec || 0) + count * 30;
  }
  return routes;
}