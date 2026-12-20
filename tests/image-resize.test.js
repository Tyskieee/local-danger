import { test, expect } from "bun:test";
import { resizeDimensions } from "../public/image-resize.js";

test("resizeDimensions leaves small images unchanged", () => {
  expect(resizeDimensions(100, 80, 640)).toEqual({ w: 100, h: 80 });
});

test("resizeDimensions scales wide images", () => {
  const r = resizeDimensions(1280, 720, 640);
  expect(r.w).toBe(640);
  expect(r.h).toBe(360);
});

test("resizeDimensions scales tall images", () => {
  const r = resizeDimensions(720, 1280, 640);
  expect(r.w).toBe(360);
  expect(r.h).toBe(640);
});