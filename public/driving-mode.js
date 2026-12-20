// Driving mode helpers: open/close the full-screen driving overlay and toggle voice alerts.
// Pure-ish: depends only on the injected els/state and document, so it can be unit tested.
(function (root) {
  "use strict";

  function createDrivingMode(deps) {
    const { els, state } = deps || {};
    const syncRouteVoice = (deps && deps.syncRouteVoice) || function () {};
    const doc = (deps && deps.document) || (typeof document !== "undefined" ? document : null);

    function open() {
      state.drivingMode = true;
      if (els && els.driveMode) els.driveMode.hidden = false;
      if (doc && doc.body) doc.body.classList.add("driving-mode");
      if (els && els.driveModeHeard) els.driveModeHeard.textContent = "";
      if (els && els.driveModeVoiceAlerts) {
        els.driveModeVoiceAlerts.textContent = `Voice alerts: ${state.voiceOn ? "on" : "off"}`;
      }
    }

    function close() {
      state.drivingMode = false;
      if (els && els.driveMode) els.driveMode.hidden = true;
      if (doc && doc.body) doc.body.classList.remove("driving-mode");
    }

    function toggleVoice() {
      state.voiceOn = !state.voiceOn;
      if (els && els.driveModeVoiceAlerts) {
        els.driveModeVoiceAlerts.textContent = `Voice alerts: ${state.voiceOn ? "on" : "off"}`;
      }
      syncRouteVoice();
    }

    function isOpen() {
      return Boolean(state.drivingMode);
    }

    return { open, close, toggleVoice, isOpen };
  }

  const api = { createDrivingMode };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.DrivingMode = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null));