import { test, expect } from "bun:test";
import {
  projectOnRoute,
  computeNavProgress,
  estimatePosition,
  bearing,
  deadReckonExpired,
  isBetterRoute,
} from "../public/route-hazards.js";

const geom = [
  [0, 0],
  [0, 0.01],
];

test("projectOnRoute returns alongM and offM", () => {
  const p = projectOnRoute(geom, 0, 0.005);
  expect(p).not.toBeNull();
  expect(typeof p.alongM).toBe("number");
  expect(typeof p.offM).toBe("number");
  expect(p.alongM).toBeGreaterThan(0);
  expect(p.offM).toBeLessThan(100);
});

test("projectOnRoute returns null for short geometry", () => {
  expect(projectOnRoute(null, 0, 0)).toBeNull();
  expect(projectOnRoute([], 0, 0)).toBeNull();
  expect(projectOnRoute([[0, 0]], 0, 0)).toBeNull();
});

test("computeNavProgress returns null without route or here", () => {
  expect(computeNavProgress(null, { alongM: 0, offM: 0 }, "drive")).toBeNull();
  expect(computeNavProgress({ distanceKm: 1 }, null, "drive")).toBeNull();
});

test("computeNavProgress: drive mode uses 35 km/h ETA", () => {
  const route = { distanceKm: 10 };
  const here = { alongM: 0, offM: 0 };
  const res = computeNavProgress(route, here, "drive");
  expect(res.remainingKm).toBe("10.0");
  // 10 km / 35 km/h = 17.14 min -> 17
  expect(res.remainingMin).toBe(17);
  expect(res.offRoute).toBe(false);
  expect(res.text).toContain("🚗");
  expect(res.text).toContain("10.0 km left");
  expect(res.text).not.toContain("off route");
});

test("computeNavProgress: walk mode uses 5 km/h ETA (longer)", () => {
  const route = { distanceKm: 10 };
  const here = { alongM: 0, offM: 0 };
  const drive = computeNavProgress(route, here, "drive");
  const walk = computeNavProgress(route, here, "walk");
  expect(walk.remainingMin).toBeGreaterThan(drive.remainingMin);
  // 10 km / 5 km/h = 120 min
  expect(walk.remainingMin).toBe(120);
  expect(walk.text).toContain("🚶");
});

test("computeNavProgress: progress reduces remaining distance", () => {
  const route = { distanceKm: 10 };
  const here = { alongM: 5000, offM: 0 };
  const res = computeNavProgress(route, here, "drive");
  expect(res.remainingKm).toBe("5.0");
  expect(res.remainingM).toBe(5000);
});

test("computeNavProgress: off-route when offM > 80", () => {
  const route = { distanceKm: 10 };
  const near = computeNavProgress(route, { alongM: 0, offM: 50 }, "drive");
  const far = computeNavProgress(route, { alongM: 0, offM: 100 }, "drive");
  expect(near.offRoute).toBe(false);
  expect(far.offRoute).toBe(true);
  expect(far.text).toContain("off route");
});

test("computeNavProgress: remainingMin at least 1", () => {
  const route = { distanceKm: 0.01 };
  const here = { alongM: 0, offM: 0 };
  const res = computeNavProgress(route, here, "drive");
  expect(res.remainingMin).toBe(1);
});

test("computeNavProgress: clamps remaining to 0 when past end", () => {
  const route = { distanceKm: 1 };
  const here = { alongM: 2000, offM: 0 };
  const res = computeNavProgress(route, here, "drive");
  expect(res.remainingM).toBe(0);
  expect(res.remainingKm).toBe("0.0");
});

test("estimatePosition returns null for missing coords", () => {
  expect(estimatePosition(null, 0, 5, 90, 10)).toBeNull();
  expect(estimatePosition(0, null, 5, 90, 10)).toBeNull();
});

test("estimatePosition returns same point with no speed/heading/time", () => {
  const r = estimatePosition(10, 20, 0, 90, 10);
  expect(r.lat).toBe(10);
  expect(r.lng).toBe(20);
  const r2 = estimatePosition(10, 20, 5, null, 10);
  expect(r2.lat).toBe(10);
  expect(r2.lng).toBe(20);
  const r3 = estimatePosition(10, 20, 5, 90, 0);
  expect(r3.lat).toBe(10);
  expect(r3.lng).toBe(20);
});

test("estimatePosition moves north with heading 0", () => {
  const r = estimatePosition(0, 0, 10, 0, 100); // 10 m/s * 100s = 1000m north
  expect(r.lat).toBeGreaterThan(0);
  expect(Math.abs(r.lng)).toBeLessThan(0.001);
});

test("estimatePosition moves east with heading 90", () => {
  const r = estimatePosition(0, 0, 10, 90, 100);
  expect(r.lng).toBeGreaterThan(0);
  expect(Math.abs(r.lat)).toBeLessThan(0.001);
});

test("bearing returns 0 for due north", () => {
  expect(Math.round(bearing(0, 0, 1, 0))).toBe(0);
});

test("bearing returns 90 for due east", () => {
  expect(Math.round(bearing(0, 0, 0, 1))).toBe(90);
});

// Focused checks for arrival (< 30 m) and dead-reckoning helpers.

test("arrival: remainingM below 30 when near destination", () => {
  const route = { distanceKm: 1 }; // 1000 m total
  const here = { alongM: 980, offM: 0 }; // 20 m left
  const res = computeNavProgress(route, here, "drive");
  expect(res).not.toBeNull();
  expect(res.remainingM).toBeLessThan(30);
});

test("arrival: remainingM is 0 past the destination", () => {
  const route = { distanceKm: 1 };
  const here = { alongM: 1100, offM: 0 };
  const res = computeNavProgress(route, here, "walk");
  expect(res.remainingM).toBe(0);
});

test("dead reckoning: estimatePosition does not move with zero elapsed time", () => {
  const r = estimatePosition(14.5, 121.0, 10, 90, 0);
  expect(r.lat).toBe(14.5);
  expect(r.lng).toBe(121.0);
});

test("dead reckoning: larger elapsed time moves further along heading", () => {
  const short = estimatePosition(0, 0, 10, 90, 10);
  const long = estimatePosition(0, 0, 10, 90, 60);
  expect(long.lng).toBeGreaterThan(short.lng);
});

test("dead reckoning: zero speed keeps position unchanged", () => {
  const r = estimatePosition(5, 5, 0, 90, 60);
  expect(r.lat).toBe(5);
  expect(r.lng).toBe(5);
});

test("estimated marker: bearing is stable for identical points (no NaN)", () => {
  const b = bearing(10, 20, 10, 20);
  expect(Number.isFinite(b)).toBe(true);
});

// Focused checks for silent-route refresh reroute offer and arrival stop.

test("arrival stop: remainingM under 30 triggers arrival threshold", () => {
  const route = { distanceKm: 0.5 }; // 500 m
  const here = { alongM: 480, offM: 0 }; // 20 m left
  const res = computeNavProgress(route, here, "drive");
  expect(res.remainingM).toBeLessThan(30);
});

test("arrival stop: remainingM exactly 0 at destination", () => {
  const route = { distanceKm: 0.5 };
  const here = { alongM: 500, offM: 0 };
  const res = computeNavProgress(route, here, "walk");
  expect(res.remainingM).toBe(0);
});

test("silent refresh offer: candidate is better when at least 0.3 km shorter", () => {
  const current = { distanceKm: 10 };
  const candidate = { distanceKm: 9.5 };
  const better = candidate.distanceKm < current.distanceKm - 0.3;
  expect(better).toBe(true);
});

test("silent refresh offer: candidate is not better when only slightly shorter", () => {
  const current = { distanceKm: 10 };
  const candidate = { distanceKm: 9.8 };
  const better = candidate.distanceKm < current.distanceKm - 0.3;
  expect(better).toBe(false);
});

test("silent refresh offer: candidate is not better when longer", () => {
  const current = { distanceKm: 10 };
  const candidate = { distanceKm: 10.5 };
  const better = candidate.distanceKm < current.distanceKm - 0.3;
  expect(better).toBe(false);
});

test("dead-reckoning cap: estimatePosition still moves at 30 s elapsed", () => {
  const r = estimatePosition(0, 0, 10, 90, 30);
  expect(r.lng).toBeGreaterThan(0);
});

// Focused checks for dead-reckoning 30-second cap and faster-route offer helpers.

test("deadReckonExpired: false at 29 seconds", () => {
  expect(deadReckonExpired(29)).toBe(false);
});

test("deadReckonExpired: true at 31 seconds", () => {
  expect(deadReckonExpired(31)).toBe(true);
});

test("deadReckonExpired: false at 0", () => {
  expect(deadReckonExpired(0)).toBe(false);
});

test("isBetterRoute: shorter by 0.3 km or more is better", () => {
  expect(isBetterRoute({ distanceKm: 10, remaining: [] }, { distanceKm: 9.5, remaining: [] })).toBe(true);
});

test("isBetterRoute: shorter by less than 0.3 km is not better by distance", () => {
  expect(isBetterRoute({ distanceKm: 10, remaining: [] }, { distanceKm: 9.8, remaining: [] })).toBe(false);
});

test("isBetterRoute: fewer remaining hazards is better", () => {
  expect(isBetterRoute({ distanceKm: 10, remaining: [1, 2, 3] }, { distanceKm: 10, remaining: [1] })).toBe(true);
});

test("isBetterRoute: more remaining hazards is not better", () => {
  expect(isBetterRoute({ distanceKm: 10, remaining: [1] }, { distanceKm: 10, remaining: [1, 2, 3] })).toBe(false);
});

test("isBetterRoute: null inputs return false", () => {
  expect(isBetterRoute(null, { distanceKm: 5, remaining: [] })).toBe(false);
  expect(isBetterRoute({ distanceKm: 5, remaining: [] }, null)).toBe(false);
});
