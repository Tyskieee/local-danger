import { test, expect } from "bun:test";

global.document = {
  createElement: (tag) => {
    const el = { tagName: tag, className: "", textContent: "", children: [], addEventListener: () => {} };
    el.append = (...nodes) => { el.children.push(...nodes); };
    el.appendChild = (n) => { el.children.push(n); };
    return el;
  },
};
global.window = {};

await import("../public/route-alternatives.js");

test("renderAlternatives renders one row per alternative", () => {
  const box = global.document.createElement("div");
  const alts = [
    { distanceKm: 5.2, durationMin: 12, hasToll: true, from: { lat: 1, lng: 2 }, to: { lat: 3, lng: 4 } },
    { distanceKm: 6.1, durationMin: 15, hasToll: false, from: { lat: 1, lng: 2 }, to: { lat: 3, lng: 4 } },
  ];
  let used = null;
  global.window.RouteAlternatives.renderAlternatives(box, alts, (a) => { used = a; });
  // altBox is first child
  const altBox = box.children[0];
  expect(altBox.className).toBe("route-alts");
  // title + 2 rows
  expect(altBox.children.length).toBe(3);
  expect(altBox.children[0].textContent).toBe("Other routes");
  expect(altBox.children[1].className).toBe("route-alt");
  expect(altBox.children[2].className).toBe("route-alt");
});

test("renderAlternatives does nothing for empty list", () => {
  const box = global.document.createElement("div");
  global.window.RouteAlternatives.renderAlternatives(box, [], () => {});
  expect(box.children.length).toBe(0);
});