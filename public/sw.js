const CACHE = "local-hazards-v87";
const SHELL = ["/", "/index.html", "/styles.css", "/app.js", "/route-hazards.js", "/trusted-contacts.js", "/emergency-numbers.js", "/i18n.js", "/image-resize.js", "/sos-message.js", "/command-parser.js", "/command-runner.js", "/route-alternatives.js", "/driving-mode.js", "/share.html", "/manifest.json", "/icon.svg"];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      c.addAll(SHELL).then(() =>
        Promise.all([
          fetch("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js", { mode: "cors" })
            .then((r) => (r.ok ? c.put("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js", r) : null))
            .catch(() => null),
          fetch("https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", { mode: "cors" })
            .then((r) => (r.ok ? c.put("https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", r) : null))
            .catch(() => null),
        ])
      )
    )
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then((r) => r || fetch(e.request).catch(() => caches.match("/index.html")))
  );
});