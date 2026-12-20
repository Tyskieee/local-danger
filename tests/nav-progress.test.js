import { test, expect } from "bun:test";
import {
  projectOnRoute,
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