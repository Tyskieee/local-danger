import { test, expect } from "bun:test";

// Minimal DOM/window mocks
const els = {
  cmdStatus: { textContent: "" },
  locBtn: { click: () => { els.locBtn.clicked = true; } },
  voiceBtn: { click: () => { els.voiceBtn.clicked = true; } },
};
const state = { located: true, voiceOn: false, from: null, route: null, alternatives: [], routeSavedAt: null, routeError: null, routeLoading: false };
const map = { zoomIn: () => { map.zoomed = "in"; }, zoomOut: () => { map.zoomed = "out"; } };
const cache = { route: null };
let persisted = 0;
const deps = {
  els, state, map, TYPES: { flood: true, traffic: true, power: true },
  CMD_HELP: "help text",
  showTab: (t) => { deps._tab = t; },
  speak: (m) => { deps._spoken = m; },
  toast: () => {},
  geocodePlace: async (q) => ({ lat: 1, lng: 2, label: q }),
  setFrom: (lat, lng, x, label) => { state.from = { lat, lng, label }; },
  setTo: (lat, lng, label) => { state.to = { lat, lng, label }; },
  findRoute: async () => {},
  sendQuick: async (t) => { deps._reported = t; },
  openDriveSheet: () => { deps._sheet = true; },
  useMyArea: () => {},
  cache, persistCache: () => { persisted++; },
  syncRouteUI: () => {},
};

global.document = {
  getElementById: (id) => {
    if (id === "mapWrap") return { classList: { add: (c) => { deps._clean = true; }, remove: (c) => { deps._clean = false; } } };
    if (id === "mapCleanBtn") return { textContent: "" };
    if (id === "firstAid") return { open: false };
    if (id === "sosCallBtn") return { click: () => { deps._sosCall = true; } };
    return null;
  },
};
if (!global.window) global.window = {};

// Load modules
await import("../public/command-parser.js");
if (!global.window.CommandParser && global.CommandParser) global.window.CommandParser = global.CommandParser;
await import("../public/command-runner.js");

const runner = global.window.CommandRunner.createCommandRunner(deps);
const runCommand = runner.runCommand;

test("tab command dispatches showTab", async () => {
  deps._tab = null;
  const msg = await runCommand("show SOS");
  expect(msg).toBe("Opened sos.");
  expect(deps._tab).toBe("sos");
});

test("zoom in dispatches map.zoomIn", async () => {
  map.zoomed = null;
  const msg = await runCommand("zoom in");
  expect(msg).toBe("Zoomed in.");
  expect(map.zoomed).toBe("in");
});

test("report command when located calls sendQuick", async () => {
  state.located = true;
  deps._reported = null;
  const msg = await runCommand("report flood");
  expect(msg).toBe("Reported flood.");
  expect(deps._reported).toBe("flood");
});

test("route command plans route", async () => {
  state.from = null;
  state.located = true;
  const msg = await runCommand("route to Quezon City");
  expect(msg).toBe("Route planned to Quezon City.");
  expect(state.to.label).toBe("Quezon City");
});

test("clear route resets state", async () => {
  state.route = "x";
  const msg = await runCommand("clear route");
  expect(msg).toBe("Route cleared.");
  expect(state.route).toBeNull();
  expect(cache.route).toBeNull();
});

test("unknown command", async () => {
  const msg = await runCommand("blabla xyz");
  expect(msg).toBe("I did not understand. Say help for commands.");
});