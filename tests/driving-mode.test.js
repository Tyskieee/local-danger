import { test, expect } from "bun:test";
import { createDrivingMode } from "../public/driving-mode.js";

test("open sets state and shows overlay", () => {
  const els = {
    driveMode: { hidden: true },
    driveModeHeard: { textContent: "" },
    driveModeVoiceAlerts: { textContent: "" },
  };
  const state = { drivingMode: false, voiceOn: true };
  const body = { classList: { add: (c) => { body._added = c; }, remove: () => {} } };
  const dm = createDrivingMode({ els, state, document: { body } });
  dm.open();
  expect(state.drivingMode).toBe(true);
  expect(els.driveMode.hidden).toBe(false);
  expect(els.driveModeHeard.textContent).toBe("");
  expect(els.driveModeVoiceAlerts.textContent).toBe("Voice alerts: on");
  expect(body._added).toBe("driving-mode");
  expect(dm.isOpen()).toBe(true);
});

test("close hides overlay and clears state", () => {
  const els = { driveMode: { hidden: false } };
  const state = { drivingMode: true, voiceOn: false };
  const body = { classList: { add: () => {}, remove: (c) => { body._removed = c; } } };
  const dm = createDrivingMode({ els, state, document: { body } });
  dm.close();
  expect(state.drivingMode).toBe(false);
  expect(els.driveMode.hidden).toBe(true);
  expect(body._removed).toBe("driving-mode");
  expect(dm.isOpen()).toBe(false);
});

test("toggleVoice flips state and updates label", () => {
  const els = { driveModeVoiceAlerts: { textContent: "" } };
  const state = { voiceOn: false };
  let synced = 0;
  const dm = createDrivingMode({ els, state, syncRouteVoice: () => { synced++; } });
  dm.toggleVoice();
  expect(state.voiceOn).toBe(true);
  expect(els.driveModeVoiceAlerts.textContent).toBe("Voice alerts: on");
  expect(synced).toBe(1);
  dm.toggleVoice();
  expect(state.voiceOn).toBe(false);
  expect(els.driveModeVoiceAlerts.textContent).toBe("Voice alerts: off");
});

test("map button opens driving mode", () => {
  const els = { driveMode: { hidden: true }, driveModeHeard: { textContent: "" }, driveModeVoiceAlerts: { textContent: "" } };
  const state = { drivingMode: false, voiceOn: true };
  const body = { classList: { add: () => {}, remove: () => {} } };
  const dm = createDrivingMode({ els, state, document: { body } });
  const btn = { clicked: false, addEventListener: (ev, cb) => { btn._cb = cb; } };
  btn.addEventListener("click", () => dm.open());
  btn._cb();
  expect(dm.isOpen()).toBe(true);
  expect(els.driveMode.hidden).toBe(false);
});

test("map button opens driving mode and map stays visible", () => {
  const els = { driveMode: { hidden: true }, driveModeHeard: { textContent: "" }, driveModeVoiceAlerts: { textContent: "" } };
  const state = { drivingMode: false, voiceOn: true };
  const body = { classList: { add: () => {}, remove: () => {} } };
  const map = { hidden: false, style: { pointerEvents: "auto" } };
  const dm = createDrivingMode({ els, state, document: { body } });
  const btn = { _cb: null, addEventListener: (ev, cb) => { btn._cb = cb; } };
  btn.addEventListener("click", () => dm.open());
  btn._cb();
  expect(dm.isOpen()).toBe(true);
  expect(els.driveMode.hidden).toBe(false);
  expect(map.hidden).toBe(false);
  expect(map.style.pointerEvents).toBe("auto");
});