import { test, expect } from "bun:test";
import { EMERGENCY_NUMBERS, emergencyFor } from "../public/emergency-numbers.js";

test("fallback is 112", () => {
  expect(emergencyFor(null).number).toBe("112");
  expect(emergencyFor("").number).toBe("112");
  expect(emergencyFor("ZZ").number).toBe("112");
  expect(EMERGENCY_NUMBERS.DEFAULT.number).toBe("112");
});

test("known countries map to expected numbers", () => {
  expect(emergencyFor("PH").number).toBe("911");
  expect(emergencyFor("US").number).toBe("911");
  expect(emergencyFor("GB").number).toBe("999");
  expect(emergencyFor("AU").number).toBe("000");
  expect(emergencyFor("JP").number).toBe("119");
  expect(emergencyFor("CN").number).toBe("110");
});

test("emergencyFor is case-insensitive", () => {
  expect(emergencyFor("ph").number).toBe("911");
  expect(emergencyFor("us").number).toBe("911");
});

test("every entry has a number and label", () => {
  for (const [code, entry] of Object.entries(EMERGENCY_NUMBERS)) {
    expect(typeof entry.number).toBe("string");
    expect(entry.number.length).toBeGreaterThan(0);
    expect(typeof entry.label).toBe("string");
    expect(entry.label.length).toBeGreaterThan(0);
  }
});