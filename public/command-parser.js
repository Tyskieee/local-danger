// Pure command parser for the command automation feature.
// Given a raw command string, returns an action object describing what to do.
// No side effects and no DOM access, so it can be unit tested.
(function (root) {
  "use strict";

  const REPORT_ALIASES = {
    flooding: "flood",
    crash: "accident",
    "road work": "roadworks",
    "road works": "roadworks",
    roadwork: "roadworks",
    "road closed": "closure",
    "road closure": "closure",
    "road hazard": "hazard",
    outage: "power",
  };

  function parseCommand(raw) {
    const text = String(raw || "").trim();
    if (!text) return { type: "empty" };
    const t = text.toLowerCase();

    if (/\b(help|commands|what can (?:you|i) do)\b/.test(t)) {
      return { type: "help" };
    }

    const tabMatch = t.match(/\b(?:show|open|go to)\s+(map|sos|reports?|options)\b/);
    if (tabMatch) {
      const name = tabMatch[1];
      const tab = name.startsWith("report") ? "reports" : name;
      return { type: "tab", tab };
    }

    if (/\bzoom\s+in\b/.test(t)) return { type: "zoom", dir: "in" };
    if (/\bzoom\s+out\b/.test(t)) return { type: "zoom", dir: "out" };

    if (/\b(use|set|get|update)\s+(my\s+)?location\b/.test(t)) return { type: "location" };

    if (/\bturn\s+on\s+voice\s+alerts\b/.test(t)) return { type: "voice", on: true };
    if (/\bturn\s+off\s+voice\s+alerts\b/.test(t)) return { type: "voice", on: false };

    if (/\b(clear|remove|close|cancel)\s+route\b/.test(t)) return { type: "clearRoute" };

    if (/\b(call\s+emergency|emergency|sos)\b/.test(t)) {
      return { type: "sos", call: /\bcall\b/.test(t) };
    }

    const reportMatch = t.match(/\breport\s+([a-z][a-z\s-]*)/);
    if (reportMatch) {
      const raw = reportMatch[1].trim().toLowerCase().replace(/\s+/g, " ");
      const reportType = REPORT_ALIASES[raw] || raw.replace(/\s+/g, "");
      return { type: "report", reportType };
    }

    let m = text.match(/\b(?:find (?:a )?route|route|directions|navigate)\s+from\s+(.+?)\s+to\s+(.+)$/i);
    if (m) {
      return { type: "route", from: m[1].trim(), to: m[2].trim() };
    }
    m = text.match(/\b(?:find (?:a )?route|route|directions|navigate)\s+to\s+(.+)$/i);
    if (m) {
      return { type: "route", from: null, to: m[1].trim() };
    }
    m = text.match(/^(.+?)\s+to\s+(.+)$/i);
    if (m && m[1].length > 2 && m[2].length > 2) {
      return { type: "route", from: m[1].trim(), to: m[2].trim() };
    }

    return { type: "unknown" };
  }

  const api = { parseCommand };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.CommandParser = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null));