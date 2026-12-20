import { test, expect } from "bun:test";
import {
  projectOnRoute,
  buildVoiceHazards,
  mergeRouteVoiceState,
  selectHazardsToAnnounce,
  sameRoute,
  spokenDistance,
  cleanSpeechTitle,
} from "../public/route-hazards.js";

function makeRoute(hazards) {
  return {
    geometry: [
      [14.6, 121.0],
      [14.61, 121.01],
    ],
    hazards,
  };
}

test("projectOnRoute returns null for short geometry", () => {
  expect(projectOnRoute(null, 0, 0)).toBeNull();
  expect(projectOnRoute([], 0, 0)).toBeNull();
  expect(projectOnRoute([[0, 0]], 0, 0)).toBeNull();
});

test("projectOnRoute projects a point onto a segment", () => {
  const geom = [
    [0, 0],
    [0, 0.01],
  ];
  const p = projectOnRoute(geom, 0, 0.005);
  expect(p).not.toBeNull();
  expect(p.alongM).toBeGreaterThan(0);
  expect(p.offM).toBeLessThan(100);
});

test("buildVoiceHazards keeps only on-route travel hazards", () => {
  const r = {
    geometry: [
      [14.6, 121.0],
      [14.61, 121.01],
    ],
    hazards: [
      { kind: "report", id: 1, utility: "flood", lat: 14.605, lng: 121.005, routeDistanceKm: 0.1, key: "report:1" },
      { kind: "report", id: 2, utility: "power", lat: 14.605, lng: 121.005, routeDistanceKm: 0.1, key: "report:2" },
      { kind: "report", id: 3, utility: "traffic", lat: 14.605, lng: 121.005, routeDistanceKm: 2.0, key: "report:3" },
    ],
  };
  const out = buildVoiceHazards(r);
  expect(out.length).toBe(1);
  expect(out[0].key).toBe("report:1");
});

test("buildVoiceHazards includes area alerts on route", () => {
  const r = {
    geometry: [
      [14.6, 121.0],
      [14.61, 121.01],
    ],
    hazards: [
      { kind: "official", id: "a", utility: "flood", lat: 14.605, lng: 121.005, routeDistanceKm: 0, area: true, title: "Flood_Watch#1", key: "official:a" },
    ],
  };
  const out = buildVoiceHazards(r);
  expect(out.length).toBe(1);
  expect(out[0].area).toBe(true);
  expect(out[0].label).toBe("Flood Watch 1");
});

test("sameRoute compares start and end", () => {
  const a = { from: { lat: 1, lng: 2 }, to: { lat: 3, lng: 4 } };
  const b = { from: { lat: 1.000000001, lng: 2 }, to: { lat: 3, lng: 4 } };
  expect(sameRoute(a, b)).toBe(true);
  const c = { from: { lat: 1, lng: 2 }, to: { lat: 3.1, lng: 4 } };
  expect(sameRoute(a, c)).toBe(false);
  expect(sameRoute(null, a)).toBe(false);
});

test("spokenDistance formats ranges", () => {
  expect(spokenDistance(30)).toBe("just ahead");
  expect(spokenDistance(500)).toBe("in 500 meters");
  expect(spokenDistance(1500)).toBe("in 1.5 kilometers");
});

test("cleanSpeechTitle normalizes titles", () => {
  expect(cleanSpeechTitle("Flood_Watch#1")).toBe("Flood Watch 1");
  expect(cleanSpeechTitle("")).toBe("");
});

test("mergeRouteVoiceState detects new hazards and removed ones", () => {
  const rv = { hazards: [{ key: "a", label: "Flood", area: false, alongM: 10 }], announced: new Set(["a"]) };
  const r = makeRoute([{ kind: "report", id: 2, utility: "traffic", lat: 14.605, lng: 121.005, routeDistanceKm: 0.1, key: "b" }]);
  const m = mergeRouteVoiceState(rv, r);
  expect(m.added.map((h) => h.key)).toEqual(["b"]);
  expect(m.removed).toBe(true);
  expect(m.hazards.map((h) => h.key)).toEqual(["b"]);
  expect(m.hasChanges).toBe(true);
});

test("mergeRouteVoiceState preserves announced set on refresh", () => {
  const rv = { hazards: [{ key: "a", label: "Flood", area: false, alongM: 10 }], announced: new Set(["a"]) };
  const r = makeRoute([{ kind: "report", id: 1, utility: "flood", lat: 14.605, lng: 121.005, routeDistanceKm: 0.1, key: "a" }]);
  const m = mergeRouteVoiceState(rv, r);
  expect(m.added.length).toBe(0);
  expect(m.removed).toBe(false);
  expect(m.hasChanges).toBe(false);
  expect(m.announced.has("a")).toBe(true);
});

test("mergeRouteVoiceState does not repeat old alert when dropped then returns", () => {
  const rv = { hazards: [{ key: "a", label: "Flood", area: false, alongM: 10 }], announced: new Set(["a"]) };
  const dropped = makeRoute([]);
  const m1 = mergeRouteVoiceState(rv, dropped);
  expect(m1.hazards.length).toBe(0);
  expect(m1.announced.has("a")).toBe(true);
  const returned = makeRoute([{ kind: "report", id: 1, utility: "flood", lat: 14.605, lng: 121.005, routeDistanceKm: 0.1, key: "a" }]);
  const m2 = mergeRouteVoiceState(m1, returned);
  expect(m2.hazards.map((h) => h.key)).toEqual(["a"]);
  // It is a fresh addition to the hazard list, but it stays in the announced
  // set, so the voice alert is not repeated.
  expect(m2.added.map((h) => h.key)).toEqual(["a"]);
  expect(m2.announced.has("a")).toBe(true);
});

test("mergeRouteVoiceState no changes when same hazards", () => {
  const rv = { hazards: [{ key: "a", label: "Flood", area: false, alongM: 10 }], announced: new Set() };
  const r = makeRoute([{ kind: "report", id: 1, utility: "flood", lat: 14.605, lng: 121.005, routeDistanceKm: 0.1, key: "a" }]);
  const m = mergeRouteVoiceState(rv, r);
  expect(m.removed).toBe(false);
  expect(m.hasChanges).toBe(false);
});

const haz = [
  { key: "a", label: "Flood", area: false, alongM: 100 },
  { key: "b", label: "Traffic", area: false, alongM: 300 },
  { key: "c", label: "Area alert", area: true, alongM: 500 },
];

test("selectHazardsToAnnounce skips announced hazards", () => {
  const res = selectHazardsToAnnounce(haz, new Set(["a"]), { alongM: 0, offM: 0 }, { now: 10000, lastSpokeAt: 0 });
  expect(res.toSpeak.map((x) => x.h.key)).toEqual(["b", "c"]);
  expect(res.spoke).toBe(true);
  expect(res.announced.has("a")).toBe(true);
  expect(res.announced.has("b")).toBe(true);
});

test("selectHazardsToAnnounce marks behind hazards as announced", () => {
  const res = selectHazardsToAnnounce(haz, new Set(), { alongM: 250, offM: 0 }, { now: 10000, lastSpokeAt: 0 });
  // "a" is 100m behind (>100? no, 100 behind exactly -100 threshold; < -100 false) -> candidate if within 500
  expect(res.announced.has("a")).toBe(true);
});

test("selectHazardsToAnnounce returns none when off route", () => {
  const res = selectHazardsToAnnounce(haz, new Set(), { alongM: 0, offM: 500 }, { now: 10000, lastSpokeAt: 0 });
  expect(res.toSpeak.length).toBe(0);
  expect(res.reason).toBe("off-route");
  expect(res.spoke).toBe(false);
});

test("selectHazardsToAnnounce cooldown blocks speaking", () => {
  const res = selectHazardsToAnnounce(haz, new Set(), { alongM: 0, offM: 0 }, { now: 1000, lastSpokeAt: 999, force: false });
  expect(res.toSpeak.length).toBe(0);
  expect(res.reason).toBe("cooldown");
  expect(res.spoke).toBe(false);
  // announced not updated for candidates
  expect(res.announced.has("a")).toBe(false);
});

test("selectHazardsToAnnounce force overrides cooldown", () => {
  const res = selectHazardsToAnnounce(haz, new Set(), { alongM: 0, offM: 0 }, { now: 1000, lastSpokeAt: 999, force: true });
  expect(res.spoke).toBe(true);
  expect(res.toSpeak.length).toBeGreaterThan(0);
});

test("selectHazardsToAnnounce area alert spoken even when far", () => {
  const far = [{ key: "z", label: "Area", area: true, alongM: 5000 }];
  const res = selectHazardsToAnnounce(far, new Set(), { alongM: 0, offM: 0 }, { now: 10000, lastSpokeAt: 0 });
  expect(res.toSpeak.map((x) => x.h.key)).toEqual(["z"]);
});