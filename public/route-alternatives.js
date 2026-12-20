// Renders the "Other routes" list into a container.
(function (root) {
  "use strict";

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function renderAlternatives(box, alternatives, onUse) {
    if (!box || !Array.isArray(alternatives) || !alternatives.length) return;
    const altBox = makeEl("div", "route-alts");
    altBox.append(makeEl("div", "route-alts-title", "Other routes"));
    for (const alt of alternatives) {
      const row = makeEl("div", "route-alt");
      row.append(
        makeEl("span", "route-alt-dist", `${Number(alt.distanceKm).toFixed(1)} km`),
        makeEl("span", "route-alt-time", `${alt.durationMin} min`)
      );
      if (alt.hasToll) row.append(makeEl("span", "route-alt-toll", "Toll road"));
      const useBtn = makeEl("button", "btn btn-ghost route-alt-use", "Use");
      useBtn.type = "button";
      useBtn.addEventListener("click", () => { if (typeof onUse === "function") onUse(alt); });
      const openMaps = document.createElement("a");
      openMaps.className = "btn btn-ghost route-open-maps";
      openMaps.textContent = "Open in Maps";
      openMaps.href = `https://www.google.com/maps/dir/?api=1&origin=${alt.from.lat},${alt.from.lng}&destination=${alt.to.lat},${alt.to.lng}`;
      openMaps.target = "_blank";
      openMaps.rel = "noopener";
      row.append(useBtn, openMaps);
      altBox.append(row);
    }
    box.append(altBox);
  }

  const api = { renderAlternatives };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.RouteAlternatives = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null));