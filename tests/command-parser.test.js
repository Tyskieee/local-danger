import { test, expect } from "bun:test";
import { parseCommand } from "../public/command-parser.js";

test("empty command", () => {
  expect(parseCommand("").type).toBe("empty");
  expect(parseCommand("   ").type).toBe("empty");
});

test("help command", () => {
  expect(parseCommand("help").type).toBe("help");
  expect(parseCommand("commands").type).toBe("help");
});

test("tab commands", () => {
  expect(parseCommand("show map").type).toBe("tab");
  expect(parseCommand("show map").tab).toBe("map");
  expect(parseCommand("open SOS").tab).toBe("sos");
  expect(parseCommand("go to reports").tab).toBe("reports");
  expect(parseCommand("show options").tab).toBe("options");
});

test("zoom commands", () => {
  expect(parseCommand("zoom in")).toEqual({ type: "zoom", dir: "in" });
  expect(parseCommand("zoom out")).toEqual({ type: "zoom", dir: "out" });
});

test("report commands", () => {
  expect(parseCommand("report flood").type).toBe("report");
  expect(parseCommand("report flood").reportType).toBe("flood");
  expect(parseCommand("report traffic").reportType).toBe("traffic");
  expect(parseCommand("report crash").reportType).toBe("accident");
  expect(parseCommand("report flooding").reportType).toBe("flood");
  expect(parseCommand("report road works").reportType).toBe("roadworks");
  expect(parseCommand("report outage").reportType).toBe("power");
});

test("route commands", () => {
  const r1 = parseCommand("route from Manila to Quezon City");
  expect(r1.type).toBe("route");
  expect(r1.from).toBe("Manila");
  expect(r1.to).toBe("Quezon City");

  const r2 = parseCommand("route to Quezon City");
  expect(r2.type).toBe("route");
  expect(r2.from).toBeNull();
  expect(r2.to).toBe("Quezon City");

  const r3 = parseCommand("Manila to Quezon City");
  expect(r3.type).toBe("route");
  expect(r3.from).toBe("Manila");
  expect(r3.to).toBe("Quezon City");
});

test("sos command", () => {
  expect(parseCommand("sos").type).toBe("sos");
  expect(parseCommand("call emergency").type).toBe("sos");
  expect(parseCommand("call emergency").call).toBe(true);
  expect(parseCommand("sos").call).toBe(false);
});

test("location and route commands", () => {
  expect(parseCommand("use my location").type).toBe("location");
  expect(parseCommand("clear route").type).toBe("clearRoute");
});

test("unknown command", () => {
  expect(parseCommand("blabla xyz").type).toBe("unknown");
});