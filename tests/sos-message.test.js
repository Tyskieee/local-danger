import { test, expect } from "bun:test";
import { buildSosMessage } from "../public/sos-message.js";

test("buildSosMessage includes location and map link", () => {
  const msg = buildSosMessage({ lat: 14.6, lng: 121.0 });
  expect(msg).toContain("14.60000");
  expect(msg).toContain("121.00000");
  expect(msg).toContain("google.com/maps");
});

test("buildSosMessage includes address when provided", () => {
  const msg = buildSosMessage({ lat: 14.6, lng: 121.0, address: "Main St" });
  expect(msg).toContain("Main St");
});