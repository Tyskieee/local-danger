import { test, expect } from "bun:test";
import { parseFloodcasterBasins } from "../official.js";

test("parseFloodcasterBasins keeps Flood Watch basins", () => {
  const data = {
    updated_at: "2026-12-17T10:00:00Z",
    by_basin: {
      PAMPANGA: "Flood Watch",
      PASIG: "Flood Warning",
      LAGUNA: "Non-flood",
      EMPTY: "",
    },
  };
  const out = parseFloodcasterBasins(data);
  expect(out.length).toBe(2);
  expect(out.map((x) => x.basin).sort()).toEqual(["PAMPANGA", "PASIG"]);
  expect(out.find((x) => x.basin === "PAMPANGA").status).toBe("Flood Watch");
});

test("parseFloodcasterBasins returns [] for empty data", () => {
  expect(parseFloodcasterBasins(null)).toEqual([]);
  expect(parseFloodcasterBasins({})).toEqual([]);
  expect(parseFloodcasterBasins({ by_basin: {} })).toEqual([]);
});

test("parseFloodcasterBasins skips non-flood and non-status basins", () => {
  const data = {
    by_basin: {
      A: "Non-flood",
      B: "Normal",
    },
  };
  expect(parseFloodcasterBasins(data)).toEqual([]);
});