import { test, expect } from "bun:test";
import { distanceToPolylineMeters, countSignalsNearRoute, haversineMeters, applyTrafficLightPenalty } from "../geo.js";

test("haversineMeters is ~0 for same point", () => {
  expect(haversineMeters(14.6, 121.0, 14.6, 121.0)).toBeLessThan(1);
});

test("distanceToPolylineMeters returns 0 for point on segment", () => {
  const coords = [[121.0, 14.6], [121.01, 14.6]];
  const d = distanceToPolylineMeters(14.6, 121.005, coords);
  expect(d).toBeLessThan(5);
});

test("distanceToPolylineMeters returns large value for far point", () => {
  const coords = [[121.0, 14.6], [121.01, 14.6]];
  const d = distanceToPolylineMeters(15.0, 121.0, coords);
  expect(d).toBeGreaterThan(40000);
});

test("countSignalsNearRoute counts nearby signals", () => {
  const coords = [[121.0, 14.6], [121.01, 14.6]];
  const signals = [{ lat: 14.6, lng: 121.005 }, { lat: 15.0, lng: 121.0 }];
  expect(countSignalsNearRoute(coords, signals, 25)).toBe(1);
});

test("applyTrafficLightPenalty adds 30s per signal", () => {
  const route = { coords: [[121.0, 14.6], [121.01, 14.6]], durationSec: 100 };
  const signals = [{ lat: 14.6, lng: 121.005 }];
  applyTrafficLightPenalty([route], signals);
  expect(route.trafficLightCount).toBe(1);
  expect(route.durationSec).toBe(130);
});