// Command runner for the command automation feature.
// Keeps app.js wiring thin: the app builds a deps object and calls createCommandRunner.
(function (root) {
  "use strict";

  function createCommandRunner(deps) {
    const d = deps || {};
    const els = d.els || {};
    const state = d.state || {};
    const map = d.map;
    const TYPES = d.TYPES || {};
    const CMD_HELP = d.CMD_HELP || "";
    const showTab = d.showTab || function () {};
    const speak = d.speak || function () {};
    const geocodePlace = d.geocodePlace || (async () => null);
    const setFrom = d.setFrom || function () {};
    const setTo = d.setTo || function () {};
    const findRoute = d.findRoute || (async () => {});
    const sendQuick = d.sendQuick || (async () => {});
    const openDriveSheet = d.openDriveSheet || function () {};
    const useMyArea = d.useMyArea || function () {};
    const cache = d.cache || {};
    const persistCache = d.persistCache || function () {};
    const syncRouteUI = d.syncRouteUI || function () {};

    async function runCommand(text) {
      const CP = (typeof window !== "undefined" && window.CommandParser)
        ? window.CommandParser
        : (typeof globalThis !== "undefined" && globalThis.CommandParser ? globalThis.CommandParser : null);
      const raw = String(text || "").trim();
      if (!raw) {
        const msg = "Please say or type a command.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        return msg;
      }
      const action = CP ? CP.parseCommand(raw) : { type: "unknown" };

      if (action.type === "empty") {
        const msg = "Please say or type a command.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        return msg;
      }
      if (action.type === "help") {
        if (els.cmdStatus) els.cmdStatus.textContent = CMD_HELP;
        speak(CMD_HELP);
        return CMD_HELP;
      }
      if (action.type === "tab") {
        showTab(action.tab);
        const msg = `Opened ${action.tab}.`;
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        speak(msg);
        return msg;
      }
      if (action.type === "zoom") {
        if (action.dir === "in") map.zoomIn(); else map.zoomOut();
        const msg = action.dir === "in" ? "Zoomed in." : "Zoomed out.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        return msg;
      }
      if (action.type === "location") {
        els.locBtn.click();
        const msg = "Getting your location.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        speak(msg);
        return msg;
      }
      if (action.type === "voice") {
        if (action.on && !state.voiceOn) els.voiceBtn.click();
        if (!action.on && state.voiceOn) els.voiceBtn.click();
        const msg = action.on ? "Voice alerts on." : "Voice alerts off.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        return msg;
      }
      if (action.type === "clearRoute") {
        state.route = null; state.alternatives = []; state.routeSavedAt = null; state.routeError = null; state.routeLoading = false;
        cache.route = null; persistCache(); syncRouteUI();
        const msg = "Route cleared.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        speak(msg);
        return msg;
      }
      if (action.type === "sos") {
        showTab("sos");
        if (action.call) {
          const a = document.getElementById("sosCallBtn");
          if (a) a.click();
        }
        const msg = "Opened SOS.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        speak(msg);
        return msg;
      }
      if (action.type === "report") {
        const type = action.reportType;
        if (TYPES[type]) {
          if (state.located) {
            await sendQuick(type);
            const msg = `Reported ${type}.`;
            if (els.cmdStatus) els.cmdStatus.textContent = msg;
            return msg;
          }
          openDriveSheet();
          const msg = `Opened report sheet for ${type}.`;
          if (els.cmdStatus) els.cmdStatus.textContent = msg;
          return msg;
        }
      }
      if (action.type === "route") {
        if (action.from) {
          const fromPlace = await geocodePlace(action.from);
          const toPlace = await geocodePlace(action.to);
          if (!fromPlace || !toPlace) {
            const msg = "Could not find one of those places.";
            if (els.cmdStatus) els.cmdStatus.textContent = msg;
            speak(msg);
            return msg;
          }
          setFrom(fromPlace.lat, fromPlace.lng, false, fromPlace.label);
          setTo(toPlace.lat, toPlace.lng, toPlace.label);
          await findRoute({ silent: false });
          const msg = `Route planned from ${fromPlace.label} to ${toPlace.label}.`;
          if (els.cmdStatus) els.cmdStatus.textContent = msg;
          speak(msg);
          return msg;
        }
        const toPlace = await geocodePlace(action.to);
        if (!toPlace) {
          const msg = "Could not find that place.";
          if (els.cmdStatus) els.cmdStatus.textContent = msg;
          speak(msg);
          return msg;
        }
        if (!state.from) {
          if (state.located) useMyArea();
          else {
            const msg = "Set a start first, or turn on location.";
            if (els.cmdStatus) els.cmdStatus.textContent = msg;
            return msg;
          }
        }
        setTo(toPlace.lat, toPlace.lng, toPlace.label);
        await findRoute({ silent: false });
        const msg = `Route planned to ${toPlace.label}.`;
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
        speak(msg);
        return msg;
      }
      const msg = "I did not understand. Say help for commands.";
      if (els.cmdStatus) els.cmdStatus.textContent = msg;
      speak(msg);
      return msg;
    }

    return { runCommand };
  }

  const api = { createCommandRunner };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.CommandRunner = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null));