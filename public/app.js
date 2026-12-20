(() => {
  "use strict";
  const RH = (typeof window !== "undefined" ? window : globalThis).RouteHazards || {};
  async function resizeImageToDataUrl(file, maxSize, quality, IR) {
    const resizeDimensions = IR && IR.resizeDimensions ? IR.resizeDimensions : (w, h, m) => {
      let rw = w, rh = h;
      if (rw > rh) { if (rw > m) { rh = Math.round(rh * m / rw); rw = m; } }
      else { if (rh > m) { rw = Math.round(rw * m / rh); rh = m; } }
      return { w: rw, h: rh };
    };
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const { w, h } = resizeDimensions(img.width, img.height, maxSize);
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  const TYPES = {
    power: { name: "Power", color: "#f59e0b", group: "utility", button: "Report outage" },
    water: { name: "Water", color: "#0ea5e9", group: "utility", button: "Report outage" },
    internet: { name: "Internet", color: "#7c3aed", group: "utility", button: "Report outage" },
    mobile: { name: "Mobile", color: "#10b981", group: "utility", button: "Report outage" },
    flood: { name: "Flood", color: "#1d4ed8", group: "travel", button: "Report flood" },
    traffic: { name: "Traffic", color: "#ea580c", group: "travel", button: "Report traffic" },
    roadworks: { name: "Roadworks", color: "#ca8a04", group: "travel", button: "Report roadworks" },
    closure: { name: "Road closure", color: "#dc2626", group: "travel", button: "Report closure" },
    accident: { name: "Accident", color: "#be123c", group: "travel", button: "Report accident" },
    hazard: { name: "Road hazard", color: "#57534e", group: "travel", button: "Report hazard" },
  };
  const UTILITY_KEYS = Object.keys(TYPES).filter((k) => TYPES[k].group === "utility");
  const TRAVEL_KEYS = Object.keys(TYPES).filter((k) => TYPES[k].group === "travel");

  const MAP_LAYERS = {
    traffic: { name: "Traffic", color: "#16a34a", kind: "waze" },
    wind: { name: "Wind", color: "#0ea5e9", kind: "windy", overlay: "wind" },
    rain: { name: "Rain", color: "#2563eb", kind: "windy", overlay: "rain" },
    radar: { name: "Radar", color: "#7c3aed", kind: "windy", overlay: "radar" },
  };

  const RADIUS_KM = 5;
  const REFRESH_MS = 30000;
  const ROUTE_REFRESH_MS = 60000;
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const DRIVE_RULES = [
    ["flood", /\b(flood|flooded|flooding|baha|binabaha|lubog|high[-\s]+water|tubig sa kalsada)\b/i],
    ["accident", /\b(accident|crash|collision|bangga|nabangga|banggaan|nabanggaan|aksidente|naaksidente|nasalpok|nasalubong|nasagi)\b/i],
    ["closure", /\b(closed|closure|road[-\s]?closed|sarado|blocked|road[-\s]?block(?:ed)?|barado|barada|not passable|hindi madaanan|hinarang|nakaharang)\b/i],
    ["roadworks", /\b(road[-\s]?works?|roadwork|construction|ginagawa|gawa|repair|repaving)\b/i],
    ["traffic", /\b(traffic|jam|heavy traffic|trapik|bumper[-\s]+to[-\s]+bumper|stop[-\s]+and[-\s]+go|gridlock|mabigat ang trapik)\b/i],
    ["hazard", /\b(hazard|pothole|lubak|debris|obstacle|rock[-\s]?slide|land[-\s]?slide|spill|butas|harang)\b/i],
  ];
  const CLIENT_KEY = "ijjm-client-id";
  const LOW_SIGNAL_KEY = "ijjm-low-signal";
  const DARK_MODE_KEY = "ijjm-dark-mode";
  const CACHE_KEY = "ijjm-low-signal-cache-v1";
  const TILE_DB = "ijjm-tiles";
  const TILE_STORE = "tiles";
  const TILE_CACHE_MAX = 200; // cap saved map tiles so the phone storage does not grow without limit

  const $ = (id) => document.getElementById(id);
  const els = {
    locText: $("locText"),
    locSub: $("locSub"),
    locBtn: $("locBtn"),
    mapLocBtn: $("mapLocBtn"),
    mapLocLabel: $("mapLocLabel"),
    changeBtn: $("changeBtn"),
    sosCard: $("sosCard"),
    sosStatus: $("sosStatus"),
    sosBtn: $("sosBtn"),
    sosSafeBtn: $("sosSafeBtn"),
    sosConfirm: $("sosConfirm"),
    sosCallWhat: $("sosCallWhat"),
    sosCallNumber: $("sosCallNumber"),
    sosCallSub: $("sosCallSub"),
    sosCallMessage: $("sosCallMessage"),
    sosCallBtn: $("sosCallBtn"),
    sosTextBtn: $("sosTextBtn"),
    sosCopyBtn: $("sosCopyBtn"),
    sosAlert: $("sosAlert"),
    sosList: $("sosList"),
    sosTrusted: $("sosTrusted"),
    trustedList: $("trustedList"),
    trustedName: $("trustedName"),
    trustedExportBtn: $("trustedExportBtn"),
    trustedImportBtn: $("trustedImportBtn"),
    trustedPhone: $("trustedPhone"),
    trustedForm: $("trustedForm"),
    trustedAddBtn: $("trustedAddBtn"),
    alertsCount: $("alertsCount"),
    alertList: $("alertList"),
    driveBtn: $("driveBtn"),
    driveMode: $("driveMode"),
    driveModeMic: $("driveModeMic"),
    driveModeHeard: $("driveModeHeard"),
    driveModeTurns: $("driveModeTurns"),
    driveModeEta: $("driveModeEta"),
    driveModeReport: $("driveModeReport"),
    driveModeVoiceAlerts: $("driveModeVoiceAlerts"),
    driveModeStop: $("driveModeStop"),
    driveModeOpenBtn: $("driveModeOpenBtn"),
    mapDriveBtn: $("mapDriveBtn"),
    driveSheet: $("driveSheet"),
    driveClose: $("driveClose"),
    driveHint: $("driveHint"),
    driveMic: $("driveMic"),
    driveHeard: $("driveHeard"),
    driveTypes: $("driveTypes"),
    driveStatus: $("driveStatus"),
    verdict: $("verdict"),
    verdictTitle: $("verdictTitle"),
    verdictSub: $("verdictSub"),
    mapWrap: $("mapWrap"),
    mapFilter: $("mapFilter"),
    mapLayer: $("mapLayer"),
    mapLayerFrame: $("mapLayerFrame"),
    mapLayerClose: $("mapLayerClose"),
    mapHint: $("mapHint"),
    toast: $("toast"),
    cards: $("cards"),
    routeCard: $("routeCard"),
    fromInput: $("fromInput"),
    toInput: $("toInput"),
    fromResults: $("fromResults"),
    toResults: $("toResults"),
    fromMeBtn: $("fromMeBtn"),
    fromPickBtn: $("fromPickBtn"),
    toPickBtn: $("toPickBtn"),
    routeBtn: $("routeBtn"),
    routeResult: $("routeResult"),
    routeVoice: $("routeVoice"),
    voiceBtn: $("voiceBtn"),
    voiceNote: $("voiceNote"),
    tabMap: $("tab-map"),
    tabSos: $("tab-sos"),
    tabReports: $("tab-reports"),
    lowSignalBtn: $("lowSignalBtn"),
    attachPhotoBtn: $("attachPhotoBtn"),
    darkModeBtn: $("darkModeBtn"),
    lowSignalBar: $("lowSignalBar"),
    lowSignalText: $("lowSignalText"),
    lowSignalRefresh: $("lowSignalRefresh"),
    clearTileCacheBtn: $("clearTileCacheBtn"),
    cacheAreaBtn: $("cacheAreaBtn"),
    batterySaverBtn: $("batterySaverBtn"),
    safeShareBtn: $("safeShareBtn"),
    cmdInput: $("cmdInput"),
    cmdRunBtn: $("cmdRunBtn"),
    cmdMicBtn: $("cmdMicBtn"),
    cmdStatus: $("cmdStatus"),
    mapCmdBtn: $("mapCmdBtn"),
  };

  function getClientId() {
    let id = null;
    try {
      id = localStorage.getItem(CLIENT_KEY);
    } catch {
      /* storage may be off */
    }
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      const raw =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      id = raw.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
      try {
        localStorage.setItem(CLIENT_KEY, id);
      } catch {
        /* ignore */
      }
    }
    return id;
  }

  const state = {
    clientId: getClientId(),
    lat: null,
    lng: null,
    located: false,
    picking: false, // picking a new location for the main pin
    pickMode: null, // "from" or "to" for the route planner
    summary: null,
    loading: false,
    pending: new Set(),
    from: null,
    to: null,
    route: null,
    alternatives: [],
    routeError: null,
    routeLoading: false,
    routeSeq: 0,
    sosSending: false,
    sosBusy: false,
    emergency: null,
    callPanel: false,
    callMessage: "",
    driveOpen: false,
  drivingMode: false,
    driveBusy: false,
    voiceOn: true,
    batterySaver: false,
    hiddenTypes: new Set(),
    activeLayer: null,
    trafficLightsOn: false,
    trafficLightMarkers: [],
    servicesOn: false,
    serviceMarkers: [],
    lowSignal: readLowSignal(),
    autoLowSignal: false,
    summarySavedAt: null,
    photoReportId: null,
    routeSavedAt: null,
    pendingRoute: null,
    netOk: true,
    pendingFocus: null,
  };

  function t(key, params) {
    return (window.I18N && window.I18N.t(key, params)) || key;
  }

  function readLowSignal() {
    try {
      return localStorage.getItem(LOW_SIGNAL_KEY) === "1";
    } catch {
      return false;
    }
  }

  function readDarkMode() {
    try {
      const v = localStorage.getItem(DARK_MODE_KEY);
      if (v === null) return null;
      return v === "1";
    } catch {
      return null;
    }
  }

  function setDarkMode(on, save = true) {
    document.body.classList.toggle("dark", Boolean(on));
    if (save) {
      try {
        localStorage.setItem(DARK_MODE_KEY, on ? "1" : "0");
      } catch {
        /* ignore */
      }
    }
    if (els.darkModeBtn) {
      els.darkModeBtn.textContent = on ? "🌙 " + t("header.dark.on") : "🌙 " + t("header.dark.off");
      els.darkModeBtn.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  // ---------- Low-signal cache: last map view, alerts, route, and map tiles ----------
  const cache = { mapView: null, summary: null, route: null };
  const knownReportIds = new Set();
  let firstSummaryLoaded = false;
  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function persistCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      /* storage may be full or off */
    }
  }

  let tileDbPromise = null;
  function tileDb() {
    if (!tileDbPromise) {
      tileDbPromise = new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
          reject(new Error("no indexedDB"));
          return;
        }
        const req = indexedDB.open(TILE_DB, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(TILE_STORE)) {
            req.result.createObjectStore(TILE_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }).catch((err) => {
        tileDbPromise = null;
        throw err;
      });
    }
    return tileDbPromise;
  }

  function tileCacheGet(key) {
    return tileDb()
      .then(
        (db) =>
          new Promise((resolve) => {
            try {
              const tx = db.transaction(TILE_STORE, "readonly");
              const req = tx.objectStore(TILE_STORE).get(key);
              req.onsuccess = () => {
                const r = req.result;
                if (!r) return resolve(null);
                // New format stores { blob, at }. Old format stored the blob directly.
                if (r instanceof Blob) return resolve(r);
                if (r.blob instanceof Blob) return resolve(r.blob);
                resolve(null);
              };
              req.onerror = () => resolve(null);
            } catch {
              resolve(null);
            }
          })
      )
      .catch(() => null);
  }

  function evictTiles() {
    return tileDb()
      .then(
        (db) =>
          new Promise((resolve) => {
            try {
              const tx = db.transaction(TILE_STORE, "readwrite");
              const store = tx.objectStore(TILE_STORE);
              const req = store.openCursor();
              const entries = [];
              req.onsuccess = (e) => {
                const cursor = e.target.result;
                if (cursor) {
                  const v = cursor.value;
                  const at = v && typeof v.at === "number" ? v.at : 0;
                  entries.push({ key: cursor.key, at });
                  cursor.continue();
                } else {
                  if (entries.length <= TILE_CACHE_MAX) {
                    resolve();
                    return;
                  }
                  entries.sort((a, b) => a.at - b.at);
                  const toDelete = entries.length - TILE_CACHE_MAX;
                  for (let i = 0; i < toDelete; i++) store.delete(entries[i].key);
                  tx.oncomplete = () => resolve();
                  tx.onerror = () => resolve();
                }
              };
              req.onerror = () => resolve();
            } catch {
              resolve();
            }
          })
      )
      .catch(() => {});
  }

  function tileCachePut(key, blob) {
    return tileDb()
      .then(
        (db) =>
          new Promise((resolve) => {
            try {
              const tx = db.transaction(TILE_STORE, "readwrite");
              const store = tx.objectStore(TILE_STORE);
              store.put({ blob, at: Date.now() }, key);
              tx.oncomplete = () => {
                evictTiles().then(() => resolve(true));
              };
              tx.onerror = () => resolve(false);
            } catch {
              resolve(false);
            }
          })
      )
      .catch(() => false);
  }

  async function clearTileCache() {
    try {
      const db = await tileDb();
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(TILE_STORE, "readwrite");
          tx.objectStore(TILE_STORE).clear();
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
      toast(t("toast.mapCleared"));
    } catch {
      toast(t("toast.mapClearFail"));
    }
  }

  function latLngToTile(lat, lng, z) {
    const n = 1 << z;
    const x = Math.floor(((lng + 180) / 360) * n);
    const latRad = (lat * Math.PI) / 180;
    const y = Math.floor(
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
    );
    return { x, y };
  }

  let cacheAreaBusy = false;
  let cacheAreaCancelled = false;
  let cacheAreaController = null;
  async function cacheAreaTiles() {
    if (cacheAreaBusy) return;
    cacheAreaBusy = true;
    cacheAreaCancelled = false;
    const controller = new AbortController();
    cacheAreaController = controller;
    const btn = els.cacheAreaBtn;
    const TIME_CAP_MS = 30000;
    const start = Date.now();
    if (btn) {
      btn.disabled = false;
      btn.textContent = t("map.cancelArea");
    }
    try {
      let lat = state.lat;
      let lng = state.lng;
      if (lat == null || lng == null) {
        const c = map.getCenter();
        lat = c.lat;
        lng = c.lng;
      }
      const zooms = [12, 13, 14, 15, 16];
      const span = 3;
      const tasks = [];
      for (const z of zooms) {
        const c = latLngToTile(lat, lng, z);
        const n = 1 << z;
        for (let dx = -span; dx <= span; dx++) {
          for (let dy = -span; dy <= span; dy++) {
            const x = c.x + dx;
            const y = c.y + dy;
            if (x < 0 || y < 0 || x >= n || y >= n) continue;
            tasks.push({ z, x, y });
          }
        }
      }
      const total = tasks.length;
      toast(t("toast.savingTiles", { n: total }));
      let ok = 0;
      const batchSize = 6;
      for (let i = 0; i < tasks.length; i += batchSize) {
        if (cacheAreaCancelled) break;
        if (Date.now() - start > TIME_CAP_MS) {
          controller.abort();
          break;
        }
        const batch = tasks.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async ({ z, x, y }) => {
            if (cacheAreaCancelled) return;
            const key = `${z}/${x}/${y}`;
            const url = `https://a.tile.openstreetmap.org/${z}/${x}/${y}.png`;
            try {
              const res = await fetch(url, { mode: "cors", credentials: "omit", signal: controller.signal });
              if (!res.ok) return;
              const blob = await res.blob();
              const saved = await tileCachePut(key, blob);
              if (saved) ok++;
            } catch {
              /* ignore failed tile */
            }
          })
        );
        if (btn) btn.textContent = `${t("map.savingArea")} ${Math.min(i + batchSize, total)}/${total}`;
      }
      if (cacheAreaCancelled) {
        toast(t("map.cancelledArea", { a: ok, b: total }));
      } else {
        toast(t("toast.savedTiles", { a: ok, b: total }));
      }
    } finally {
      cacheAreaBusy = false;
      cacheAreaCancelled = false;
      cacheAreaController = null;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "💾 " + t("header.saveArea");
      }
    }
  }

  const MISSING_TILE =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8ecf3"/><text x="128" y="132" font-family="sans-serif" font-size="15" fill="#8a93a6" text-anchor="middle">No saved map tile</text></svg>'
    );

  // OpenStreetMap tiles are saved in the browser when they load. In low-signal
  // mode, or when the phone has no signal, tiles come only from the phone.
  const CachedTileLayer = L.TileLayer.extend({
    createTile(coords, done) {
      const tile = document.createElement("img");
      tile.alt = "";
      tile.setAttribute("role", "presentation");
      const key = `${coords.z}/${coords.x}/${coords.y}`;
      const url = this.getTileUrl(coords);
      let finished = false;
      const finish = (err) => {
        if (finished) return;
        finished = true;
        done(err || null, tile);
      };
      const useBlob = (blob) => {
        const obj = URL.createObjectURL(blob);
        tile.onload = () => {
          finish(null);
          setTimeout(() => URL.revokeObjectURL(obj), 2000);
        };
        tile.onerror = () => {
          URL.revokeObjectURL(obj);
          finish(new Error("Bad saved tile"));
        };
        tile.src = obj;
      };
      const useUrl = () => {
        tile.onload = () => finish(null);
        tile.onerror = () => finish(new Error("Tile failed"));
        tile.src = url;
      };
      const useMissing = () => {
        tile.classList.add("tile-missing");
        tile.onload = () => finish(null);
        tile.onerror = () => finish(new Error("No tile"));
        tile.src = MISSING_TILE;
      };
      const fromCache = () =>
        tileCacheGet(key).then((blob) => {
          if (blob) {
            useBlob(blob);
            return true;
          }
          return false;
        });

      if (state.lowSignal || navigator.onLine === false) {
        fromCache().then((ok) => {
          if (!ok) useMissing();
        });
        return tile;
      }
      fetch(url, { mode: "cors", credentials: "omit" })
        .then((res) => {
          if (!res.ok) throw new Error(`Bad tile ${res.status}`);
          return res.blob();
        })
        .then((blob) => {
          tileCachePut(key, blob);
          useBlob(blob);
        })
        .catch(() => {
          fromCache().then((ok) => {
            if (ok) return;
            if (navigator.onLine === false) useMissing();
            else useUrl();
          });
        });
      return tile;
    },
  });

  // ---------- Map ----------
  const map = L.map("map", { minZoom: 2, worldCopyJump: true }).setView([25, 0], 2);
  const tiles = new CachedTileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  const reportLayer = L.layerGroup().addTo(map);
  map.on("zoomend", () => {
    if (state.summary) renderMarkers(state.summary.reports, state.summary.official);
    if (state.trafficLightsOn) loadTrafficLights();
    if (state.servicesOn) loadServices();
  });
  map.on("moveend", () => {
    if (state.trafficLightsOn) loadTrafficLights();
    if (state.servicesOn) loadServices();
  });
  const reportMarkers = new Map();
  const routeLayer = L.layerGroup().addTo(map);
  const routeHazardLayer = L.layerGroup().addTo(map);
  const sosLayer = L.layerGroup().addTo(map);
  const startIcon = L.divIcon({
    className: "route-pin",
    html: '<span class="route-pin-a">A</span>',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
  const endIcon = L.divIcon({
    className: "route-pin",
    html: '<span class="route-pin-b">B</span>',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
  let youMarker = null;
  const sosMarkers = new Map();
  const officialMarkers = new Map();
  const sosAddress = new Map();
  const sosAddressPending = new Set();
  let refreshTimer = null;
  let routeRefreshTimer = null;

  // ---------- Bottom tabs ----------
  function showTab(name) {
    if (!["map", "sos", "reports", "options"].includes(name)) name = "map";
    for (const p of document.querySelectorAll(".tab-panel")) {
      const on = p.dataset.tab === name;
      p.hidden = !on;
      p.classList.toggle("is-active", on);
    }
    for (const b of document.querySelectorAll(".tab-btn")) {
      const on = b.dataset.tab === name;
      b.classList.toggle("is-active", on);
      if (on) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    if (name === "map") {
      requestAnimationFrame(() => map.invalidateSize());
      setTimeout(() => map.invalidateSize(), 120);
      if (typeof window.syncBottomPanel === "function") window.syncBottomPanel();
    }
  }

  map.on("click", (e) => {
    if (state.pickMode === "from") {
      setFrom(e.latlng.lat, e.latlng.lng, false);
      showTab("reports");
      return;
    }
    if (state.pickMode === "to") {
      setTo(e.latlng.lat, e.latlng.lng);
      showTab("reports");
      return;
    }
    if (!state.located || state.picking) {
      setLocation(e.latlng.lat, e.latlng.lng);
    }
  });

  // ---------- UI helpers ----------
  let toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 3200);
  }

  function track(feature) {
    try {
      const key = "local-danger-usage";
      const data = JSON.parse(localStorage.getItem(key) || "{}");
      data[feature] = (data[feature] || 0) + 1;
      localStorage.setItem(key, JSON.stringify(data));
    } catch {}
  }

  function ago(ts) {
    const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (sec < 60) return t("ago.justNow");
    const min = Math.round(sec / 60);
    if (min < 60) return t("ago.minAgo", { n: min });
    const hr = Math.round(min / 60);
    return t("ago.hAgo", { n: hr });
  }

  function coordText(p) {
    return `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`;
  }

  function fmtDistance(m) {
    if (m >= 1000) return `${(m / 1000).toFixed(1)} km`;
    return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  }

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function isNarrow() {
    return window.matchMedia("(max-width: 900px)").matches;
  }

  function refreshMapHint() {
    if (state.pickMode) {
      els.mapHint.hidden = false;
      els.mapHint.textContent =
        state.pickMode === "from"
          ? t("map.setStart")
          : t("map.setDest");
    } else if (state.picking) {
      els.mapHint.hidden = false;
      els.mapHint.textContent = t("map.hintMove");
    } else if (!state.located) {
      els.mapHint.hidden = false;
      els.mapHint.textContent = t("map.hintDrop");
    } else {
      els.mapHint.hidden = true;
    }
  }

  function updatePickButtons() {
    els.fromPickBtn.textContent = state.pickMode === "from" ? t("map.pickClick") : t("map.pick");
    els.toPickBtn.textContent = state.pickMode === "to" ? t("map.pickClick") : t("map.pick");
    els.fromPickBtn.classList.toggle("is-active", state.pickMode === "from");
    els.toPickBtn.classList.toggle("is-active", state.pickMode === "to");
  }

  // ---------- Location ----------
  function syncMapLocBtn() {
    const busy = els.locBtn.disabled;
    els.mapLocBtn.disabled = busy;
    els.mapLocBtn.classList.toggle("is-located", state.located && !busy);
    els.mapLocLabel.textContent = busy
      ? t("map.locBusy")
      : state.located
        ? t("map.updateLocation")
        : t("map.useLocation");
  }

  function setYouMarker(lat, lng) {
    if (!youMarker) {
      youMarker = L.marker([lat, lng], {
        icon: L.divIcon({
          className: "you-pin",
          html: '<span class="you-ring"></span><span class="you-dot"></span>',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
        interactive: false,
        zIndexOffset: 500,
      }).addTo(map);
    } else {
      youMarker.setLatLng([lat, lng]);
    }
  }

  function setLocation(lat, lng) {
    const prevFromMe = !state.from || state.from.isMe;
    state.lat = lat;
    state.lng = lng;
    state.located = true;
    state.picking = false;
    state.pickMode = null;

    if (prevFromMe) {
      state.from = { lat, lng, isMe: true };
    }

    els.locText.textContent = t("map.yourArea");
    els.locSub.textContent = `${lat.toFixed(3)}, ${lng.toFixed(3)} · ${t("map.checking", { r: RADIUS_KM })}`;
    els.locBtn.textContent = t("map.updateLocation");
    els.locBtn.disabled = false;
    syncMapLocBtn();
    els.changeBtn.hidden = false;

    setYouMarker(lat, lng);

    map.setView([lat, lng], Math.max(map.getZoom(), 13), { animate: true });
    updatePickButtons();
    refreshMapHint();
    loadSummary();

    if (prevFromMe) {
      routeInputsChanged();
    } else {
      syncRouteUI();
    }
  }

  function locationFailed() {
    els.locBtn.disabled = false;
    els.locBtn.textContent = state.located ? t("map.updateLocation") : t("map.useLocation");
    syncMapLocBtn();
    els.mapHint.hidden = false;
    els.mapHint.textContent = t("map.locOff");
          toast(t("toast.locFail"));
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      locationFailed();
      return;
    }
    els.locBtn.disabled = true;
    els.locBtn.textContent = "Finding you…";
    syncMapLocBtn();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation(pos.coords.latitude, pos.coords.longitude);
        toast(
          state.lowSignal
            ? t("verdict.lowSignalLoc")
            : t("verdict.lowSignalCheck")
        );
      },
      () => locationFailed(),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  function startPicking() {
    state.picking = true;
    state.pickMode = null;
    updatePickButtons();
    refreshMapHint();
          toast(t("toast.clickMap"));
  }

  // ---------- Route planner ----------
  function setFrom(lat, lng, isMe, label) {
    state.from = { lat, lng, label: label || null, isMe };
    if (state.pickMode === "from") state.pickMode = null;
    updatePickButtons();
    refreshMapHint();
    routeInputsChanged();
  }

  function setTo(lat, lng, label) {
    state.to = { lat, lng, label: label || null };
    if (state.pickMode === "to") state.pickMode = null;
    updatePickButtons();
    refreshMapHint();
    routeInputsChanged();
  }

  function startRoutePick(mode) {
    state.pickMode = state.pickMode === mode ? null : mode;
    if (state.pickMode) state.picking = false;
    updatePickButtons();
    refreshMapHint();
    if (state.pickMode) {
      showTab("map");
      toast(els.mapHint.textContent);
    }
  }

  function useMyArea() {
    if (!state.located) return;
    setFrom(state.lat, state.lng, true);
  }

  function routeInputsChanged() {
    clearRouteRefresh();
    state.routeSeq += 1;
    state.route = null;
    state.alternatives = [];
    state.routeSavedAt = null;
    state.routeError = null;
    state.routeLoading = false;
    cache.route = null;
    persistCache();
    if (state.from && state.to) findRoute();
    else syncRouteUI();
    if (typeof window.syncBottomPanel === "function") window.syncBottomPanel();
  }

  function placeText(p) {
    if (!p) return "";
    return p.label || coordText(p);
  }

  function fromFieldText() {
    if (!state.from) return "";
    return state.from.isMe ? t("map.yourArea") : placeText(state.from);
  }

  function updateRouteControls() {
    if (document.activeElement !== els.fromInput) {
      els.fromInput.value = fromFieldText();
    }
    if (document.activeElement !== els.toInput) {
      els.toInput.value = placeText(state.to);
    }

    const showMe =
      state.located && state.from && !state.from.isMe && state.pickMode !== "from";
    els.fromMeBtn.hidden = !showMe;

    const ready = Boolean(state.from && state.to);
    els.routeBtn.disabled = !ready || state.routeLoading || state.lowSignal;
    els.routeBtn.textContent = state.routeLoading
      ? "Finding a route…"
      : state.route
        ? "Update route"
        : "Find a route";
  }

  function drawRouteView(keepView = false) {
    routeLayer.clearLayers();
    const r = state.route;
    renderRouteHazards();
    if (r) {
      L.polyline(r.geometry, {
        color: "#ffffff",
        weight: 9,
        opacity: 0.92,
        lineJoin: "round",
        lineCap: "round",
        interactive: false,
      }).addTo(routeLayer);
      L.polyline(r.geometry, {
        color: "#2f4be0",
        weight: 5,
        opacity: 0.9,
        lineJoin: "round",
        lineCap: "round",
        interactive: false,
      }).addTo(routeLayer);
      L.marker([r.from.lat, r.from.lng], { icon: startIcon, interactive: false }).addTo(
        routeLayer
      );
      L.marker([r.to.lat, r.to.lng], { icon: endIcon, interactive: false }).addTo(routeLayer);
      if (!keepView) {
        map.fitBounds(L.latLngBounds(r.geometry), { padding: [34, 34], maxZoom: 16 });
      }
      return;
    }
    if (state.to) {
      L.marker([state.to.lat, state.to.lng], { icon: endIcon, interactive: false }).addTo(
        routeLayer
      );
    }
    if (state.from && !state.from.isMe) {
      L.marker([state.from.lat, state.from.lng], { icon: startIcon, interactive: false }).addTo(
        routeLayer
      );
    }
  }

  // Plot every hazard within 5 km of the current route. Hazards already
  // drawn from the local summary are skipped so pins do not stack.
  function renderRouteHazards() {
    routeHazardLayer.clearLayers();
    const r = state.route;
    if (!r || !Array.isArray(r.hazards)) return;
    const summary = state.summary;
    const sameOfficial = (a, b) =>
      a === b || String(a).startsWith(`${b}:`) || String(b).startsWith(`${a}:`);

    for (const h of r.hazards) {
      const meta = TYPES[h.utility];
      if (!meta || state.hiddenTypes.has(h.utility)) continue;
      if (summary) {
        if (h.kind === "report" && summary.reports.some((x) => x.id === h.id)) continue;
        if (
          h.kind === "official" &&
          summary.official.some((x) => sameOfficial(x.id, h.id))
        ) {
          continue;
        }
      }

      const marker =
        h.kind === "report"
          ? L.circleMarker([h.lat, h.lng], {
              radius: meta.group === "travel" ? 10 : 9,
              weight: meta.group === "travel" ? 3 : 2,
              color: "#ffffff",
              fillColor: meta.color,
              fillOpacity: 0.95,
            })
          : L.marker([h.lat, h.lng], {
              icon: L.divIcon({
                className: "official-pin",
                html: `<span style="background:${meta.color}"></span>`,
                iconSize: [18, 18],
                iconAnchor: [9, 9],
              }),
              zIndexOffset: 250,
            });
      marker.bindPopup(routeHazardPopup(h), {
        className: "report-popup",
        closeButton: true,
        offset: [0, -2],
        maxWidth: 300,
      });
      marker.addTo(routeHazardLayer);
    }
  }

  function routeHazardPopup(h) {
    const meta = TYPES[h.utility];
    const wrap = makeEl("div", "popup");
    const title = makeEl("div", "popup-title");
    const dot = makeEl("span", "popup-dot");
    dot.style.background = meta?.color || "#57534e";
    const label =
      h.kind === "report"
        ? meta?.group === "travel"
          ? meta.name
          : `${meta?.name || "Report"} problem`
        : `${meta?.name || "Hazard"} · Official`;
    title.append(dot, document.createTextNode(label));
    wrap.append(title);

    if (h.kind === "report") {
      wrap.append(
        makeEl(
          "div",
          "popup-meta",
          t("hazard.reportedAgo", { ago: ago(h.createdAt), km: h.routeDistanceKm })
        )
      );
      if (meta?.group === "travel") {
        wrap.append(makeEl("div", "popup-warn", t("hazard.avoidArea")));
      }
    } else {
      if (h.source) wrap.append(makeEl("div", "popup-official", t("hazard.source", { s: h.source })));
      wrap.append(makeEl("div", "popup-meta", h.title || t("hazard.official")));

      wrap.append(
        makeEl(
          "div",
          "popup-meta",
          h.area
            ? t("hazard.nearAlert")
            : t("hazard.kmFromRoute", { km: h.routeDistanceKm })
        )
      );
      if (h.sourceUrl && /^https?:\/\//.test(h.sourceUrl)) {
        const link = makeEl("a", "popup-source", t("route.openSource"));
        link.href = h.sourceUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        wrap.append(link);
      }
    }
    return wrap;
  }

  // ---------- Spoken hazard alerts while a route is active ----------
  // Hazards this close ahead along the route are read aloud once.
  const HAZARD_SPEAK_M = 500;
  // Only hazards on the route line, or right beside it, are read aloud.
  // Ignore GPS fixes this far beside the route, so a nearby road does not trigger alerts.
  const VOICE_OFF_ROUTE_M = 400;
  const routeVoice = {
    route: null,
    watchId: null,
    hazards: [],
    announced: new Set(),
    lastSpokeAt: 0,
    lastLat: null,
    lastLng: null,
  };

  // Find the nearest point on the route line. Returns how far along the route
  // it is from the start, and how far it is from the route line (meters).
  const projectOnRoute = RH.projectOnRoute;

  const voiceLabel = RH.voiceLabel;

  const spokenDistance = RH.spokenDistance;

  const cleanSpeechTitle = RH.cleanSpeechTitle;

  const buildVoiceHazards = RH.buildVoiceHazards;

  function hazardSpeech(f) {
    if (f.h.area) return `${f.h.label} covers this route`;
    return `${f.h.label} ${spokenDistance(f.ahead)}`;
  }


  function stopRouteWatch() {
    if (routeVoice.watchId !== null && "geolocation" in navigator) {
      try {
        navigator.geolocation.clearWatch(routeVoice.watchId);
      } catch {
        /* already stopped */
      }
    }
    routeVoice.watchId = null;
  }

  function routeWatchNeeded() {
    return "geolocation" in navigator && (Boolean(state.route) && state.voiceOn);
  }

  function startRouteWatch() {
    if (routeVoice.watchId !== null || !("geolocation" in navigator)) return;
    try {
      routeVoice.watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          routeVoice.lastLat = lat;
          routeVoice.lastLng = lng;
          setYouMarker(lat, lng);
          if (state.voiceOn) announceRouteHazards(lat, lng);
        },
        () => {
          if (state.voiceOn) {
            els.voiceNote.textContent = t("voice.turnOnLocation");
          }
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    } catch {
      if (state.voiceOn) {
        els.voiceNote.textContent = t("voice.locationOff");
      }
    }
  }

  function syncRouteWatch() {
    if (routeWatchNeeded()) {
      if (routeVoice.watchId === null) startRouteWatch();
    } else if (routeVoice.watchId !== null) {
      stopRouteWatch();
    }
  }

  function stopRouteVoice() {
    stopRouteWatch();
    routeVoice.route = null;
    routeVoice.hazards = [];
    routeVoice.announced = new Set();
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch {
      /* voice output is optional */
    }
  }

  // Read out hazards that are now within HAZARD_SPEAK_M ahead on the route.
  // Area alerts are read out as soon as they appear, since they cover a wide zone.
  function announceRouteHazards(lat, lng, force = false) {
    const r = state.route;
    if (!r || routeVoice.route !== r) return;
    const here = projectOnRoute(r.geometry, lat, lng);
    const res = RH.selectHazardsToAnnounce(routeVoice.hazards, routeVoice.announced, here, {
      force,
      now: Date.now(),
      lastSpokeAt: routeVoice.lastSpokeAt,
    });
    routeVoice.announced = res.announced;
    if (!res.spoke) return;
    routeVoice.lastSpokeAt = Date.now();
    const text = res.toSpeak.map(hazardSpeech).join(". ");
    speak(`${text}.`);
  }

  // Same start and end points mean this is a refresh of the active route.
  const sameRoute = RH.sameRoute;

  function setVoiceNote(n) {
    els.voiceNote.textContent = n
      ? t("voice.hazardsAhead", { n, noun: n === 1 ? t("voice.hazard") : t("voice.hazards") })
      : t("voice.noHazards");
  }

  // Refresh hazards for the same route. A hazard stays in "announced" even
  // when a later refresh drops it, so an old alert is never repeated if it
  // comes back. New hazards are added and read out right away.
  function mergeRouteVoice(r) {
    const merged = RH.mergeRouteVoiceState(routeVoice, r);
    routeVoice.route = merged.route;
    routeVoice.hazards = merged.hazards;
    routeVoice.announced = merged.announced;
    if (merged.hasChanges) setVoiceNote(merged.hazards.length);
    // In driving mode, the next position fix speaks new hazards when no turn
    // step is due, so a step cannot cut off a hazard alert just spoken here.
    if (routeVoice.lastLat != null) {
      announceRouteHazards(routeVoice.lastLat, routeVoice.lastLng, merged.added.length > 0);
    }
  }

  function startRouteVoice(r) {
    routeVoice.route = r;
    routeVoice.announced = new Set();
    routeVoice.hazards = buildVoiceHazards(r);
    routeVoice.lastSpokeAt = 0;
    const n = routeVoice.hazards.length;
    setVoiceNote(n);
    if (!("geolocation" in navigator)) {
      els.voiceNote.textContent =
        "Voice alerts on. Location is off, so alerts need location to track your progress.";
    }
    // Driving mode speaks its own steps, so skip the route summary then.
    // Low-signal mode also stays quiet on load until the driver asks for voice.
    if (state.lowSignal) return;
    if (n) {
      speak(`Route ready. ${n} ${n === 1 ? "hazard" : "hazards"} ahead on your route.`);
    } else {
      speak("Route ready. No hazards ahead on this route.");
    }
  }

  function syncRouteVoice() {
    const r = state.route;
    els.routeVoice.hidden = !r;

    const on = state.voiceOn;
    els.voiceBtn.setAttribute("aria-pressed", on ? "true" : "false");
    els.voiceBtn.textContent = on ? "🔊 Voice alerts: on" : "🔇 Voice alerts: off";
    if (!r) {
      if (routeVoice.route) stopRouteVoice();
      syncRouteWatch();
      return;
    }
    if (!on) {
      if (routeVoice.route) stopRouteVoice();
      els.voiceNote.textContent = "Voice alerts are off. Tap the button to hear hazards ahead.";
      syncRouteWatch();
      return;
    }
    if (routeVoice.route !== r) {
      if (routeVoice.route && sameRoute(routeVoice.route, r)) mergeRouteVoice(r);
      else startRouteVoice(r);
    }
    syncRouteWatch();
  }


  function renderRouteResult() {
    const box = els.routeResult;
    box.replaceChildren();

    if (state.routeLoading) {
      box.hidden = false;
      box.append(
        makeEl(
          "div",
          "route-loading",
          "Checking reports along the way and finding a route around them…"
        )
      );
      return;
    }

    if (state.routeError) {
      box.hidden = false;
      box.append(makeEl("div", "route-error", state.routeError));
      return;
    }

    const r = state.route;
    if (!r) {
      box.hidden = true;
      return;
    }
    box.hidden = false;

    const summary = makeEl("div", "route-summary");
    summary.append(
      makeEl("span", "route-dist", t("route.km", { n: r.distanceKm.toFixed(1) })),
      makeEl("span", "route-time", t("route.min", { n: r.durationMin }))
    );

    const avoided = r.avoided;
    const remaining = r.remaining;
    const total = avoided.length + remaining.length;
    const tag = makeEl("span", "route-tag");
    if (remaining.length) {
      tag.classList.add("is-warn");
      tag.textContent = avoided.length
        ? `Avoids ${avoided.length} of ${total}`
        : `${total} ${total === 1 ? "hazard" : "hazards"} on route`;
    } else if (avoided.length) {
      tag.textContent = `Avoids ${avoided.length} ${avoided.length === 1 ? "hazard" : "hazards"}`;
    } else {
      tag.textContent = "No hazards on this route";
    }
    summary.append(tag);
    box.append(summary);

    if (state.lowSignal || state.netOk === false) {
      const age = state.routeSavedAt ? ageText(state.routeSavedAt) : "saved on this phone";
      box.append(
        makeEl(
          "div",
          "route-stale",
          `Saved route on this phone. Data: ${age}. Check for new hazards before you drive.`
        )
      );
    }

    if (avoided.length) {
      const chips = makeEl("div", "route-chips");
      const seenTypes = new Set();
      for (const h of avoided) {
        const meta = TYPES[h.utility];
        if (!meta || seenTypes.has(h.utility)) continue;
        seenTypes.add(h.utility);
        const chip = makeEl("span", "route-chip");
        const dot = makeEl("span", "popup-dot");
        dot.style.background = meta.color;
        chip.append(dot, document.createTextNode(`${meta.name} avoided`));
        chips.append(chip);
      }
      box.append(chips);
    }

    if (remaining.length) {
      const names = [];
      for (const h of remaining) {
        const name = TYPES[h.utility]?.name || "Road hazard";
        if (!names.includes(name)) names.push(name);
      }
      box.append(
        makeEl(
          "div",
          "route-warning",
          `No clean detour around: ${names.join(", ")}. Drive with care.`
        )
      );
    }

    if (r.roadworks > 0) {
      box.append(
        makeEl(
          "div",
          "route-delay",
          `Road works near this route: ${r.roadworks}. Traffic may be slower.`
        )
      );
    }

    const steps = r.steps;
    if (steps.length) {
      const ol = makeEl("ol", "route-steps");
      steps.forEach((s, i) => {
        const li = document.createElement("li");
        const row = makeEl("div", "route-step-main");
        row.append(makeEl("span", "route-step-text", s.text));
        if (i < steps.length - 1 && s.distanceM > 0) {
          row.append(makeEl("span", "route-step-dist", fmtDistance(s.distanceM)));
        }
        li.append(row);
        ol.append(li);
      });
      box.append(ol);
    }

    // Show other route options, including toll roads (only when online planning is active).
    if (!state.lowSignal && Array.isArray(state.alternatives) && state.alternatives.length) {
      const RA = (typeof window !== "undefined" && window.RouteAlternatives) ? window.RouteAlternatives : null;
      if (RA) {
        RA.renderAlternatives(box, state.alternatives, (alt) => {
          state.route = alt;
          state.alternatives = state.alternatives.filter((x) => x !== alt);
          syncRouteUI();
        });
      }
    }

    // Open the route in an external maps app.
    if (r.from && r.to) {
      const openMaps = document.createElement("a");
      openMaps.className = "btn btn-ghost route-open-maps";
      openMaps.textContent = "Open in Maps";
      openMaps.href = `https://www.google.com/maps/dir/?api=1&origin=${r.from.lat},${r.from.lng}&destination=${r.to.lat},${r.to.lng}`;
      openMaps.target = "_blank";
      openMaps.rel = "noopener";
      box.append(openMaps);
    }

    // Share this route by link.
    if (r.from && r.to) {
      const shareBtn = makeEl("button", "btn btn-ghost route-open-maps", "Share route");
      shareBtn.type = "button";
      shareBtn.addEventListener("click", () => {
        const url = `${location.origin}/?lat=${r.from.lat}&lng=${r.from.lng}&focus=route:${r.to.lat},${r.to.lng}`;
        if (navigator.share) {
          navigator.share({ title: "Route", url }).catch(() => {});
        } else {
          copyText(url);
          toast("Link copied.");
        }
      });
      box.append(shareBtn);
    }

    if (state.pendingRoute) {
      const offer = makeEl("div", "route-switch-offer");
      const msg = makeEl(
        "div",
        "route-switch-msg",
        "A faster route is available."
      );
      const btn = makeEl("button", "btn btn-primary route-switch-btn", "Switch route");
      btn.type = "button";
      btn.addEventListener("click", () => switchToPendingRoute());
      offer.append(msg, btn);
      box.append(offer);
    }
  }

  function syncRouteUI(options = {}) {
    updateRouteControls();
    renderRouteResult();
    drawRouteView(Boolean(options.keepView));
    syncRouteVoice();
  }

  function switchToPendingRoute() {
    if (!state.pendingRoute) return;
    state.route = state.pendingRoute;
    state.pendingRoute = null;
    state.routeError = null;
    state.routeSavedAt = Date.now();
    state.netOk = true;
    cache.route = {
      from: state.from,
      to: state.to,
      route: state.route,
      alternatives: state.alternatives,
      savedAt: state.routeSavedAt,
    };
    persistCache();
    syncRouteUI();
    toast("Switched to the faster route.");
  }

  function clearRouteRefresh() {
    if (routeRefreshTimer !== null) {
      clearTimeout(routeRefreshTimer);
      routeRefreshTimer = null;
    }
  }

  function routeRefreshReady() {
    return (
      Boolean(state.route && state.from && state.to) &&
      !state.routeLoading &&
      !state.lowSignal &&
      navigator.onLine !== false
    );
  }

  // Check the active route again about once a minute for new hazards.
  function scheduleRouteRefresh() {
    clearRouteRefresh();
    if (!state.route || !state.from || !state.to) return;
    routeRefreshTimer = setTimeout(() => {
      routeRefreshTimer = null;
      if (routeRefreshReady()) findRoute({ silent: true });
      else scheduleRouteRefresh();
    }, ROUTE_REFRESH_MS);
  }

  async function findRoute(options = {}) {
    if (!options.silent) track("route");
    if (!state.from || !state.to) return;
    const silent = Boolean(options.silent);
    if (!silent) state.pendingRoute = null;
    const force = Boolean(options.force);
    if (state.lowSignal && !force) {
      if (!silent) {
        if (state.route) {
          // Keep the saved route visible; do not show a stale toast.
          state.routeError = null;
        } else {
          state.routeError =
            "Low-signal mode is on. Turn it off or tap Update now to plan a route.";
        }
        syncRouteUI();
      }
      scheduleRouteRefresh();
      updateStaleBar();
      return;
    }
    const seq = ++state.routeSeq;
    if (!silent) {
      state.routeLoading = true;
      state.routeError = null;
      syncRouteUI();
      if (typeof window.syncBottomPanel === "function") window.syncBottomPanel();
    }

    try {
      const params = new URLSearchParams({
        fromLat: String(state.from.lat),
        fromLng: String(state.from.lng),
        toLat: String(state.to.lat),
        toLng: String(state.to.lng),
      });
      const res = await fetch(`/api/route?${params.toString()}`, {
        headers: { accept: "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (seq !== state.routeSeq) return;
      if (!res.ok || !data.route) {
        if (!res.ok && res.status >= 500) state.netOk = false;
        if (!silent) {
          if (state.route && state.routeSavedAt) {
            // Keep the route saved on the phone when the server cannot answer.
          } else {
            state.route = null;
            state.routeError = data.error || "Could not find a route. Try again.";
          }
        }
      } else {
        const newRoute = data.route;
        const better =
          state.route && silent && RH.isBetterRoute(state.route, newRoute);
        if (better) {
          state.pendingRoute = newRoute;
          state.netOk = true;
        } else {
          state.pendingRoute = null;
          state.route = newRoute;
          state.alternatives = Array.isArray(data.alternatives) ? data.alternatives : [];
          state.routeError = null;
          state.routeSavedAt = Date.now();
          const remainingHazards = Array.isArray(newRoute.remaining) ? newRoute.remaining.length : 0;
          if (remainingHazards > 0 && !silent) {
            toast(`Route still passes near ${remainingHazards} hazard${remainingHazards === 1 ? "" : "s"}.`);
          }
          state.netOk = true;
          cache.route = {
            from: state.from,
            to: state.to,
            route: data.route,
            alternatives: state.alternatives,
            savedAt: state.routeSavedAt,
          };
          persistCache();
          if (state.drivingMode && els.driveModeEta) {
            const sec = (state.route && state.route.durationSec) || 0;
            els.driveModeEta.textContent = `ETA: ${Math.round(sec / 60)} min`;
          }
        }
      }
    } catch (err) {
      if (seq !== state.routeSeq) return;
      state.netOk = false;
      if (!silent) {
        if (state.route && state.routeSavedAt) {
          // Keep the saved route and show its age in the banner.
        } else {
          console.error(err);
          state.route = null;
          state.routeError = "Cannot reach the server. Try again.";
        }
      }
    } finally {
      if (seq === state.routeSeq) {
        state.routeLoading = false;
        syncRouteUI({ keepView: silent && Boolean(state.route) });
        if (!silent && state.route && isNarrow() && !els.tabReports.hidden) {
          els.routeCard.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        scheduleRouteRefresh();
        updateStaleBar();
        if (!silent && typeof window.syncBottomPanel === "function") window.syncBottomPanel();
      }
    }
  }

  // ---------- Data ----------
  async function loadSummary(options = {}) {
    if (!state.located || state.loading) return;
    const force = Boolean(options.force);
    if (state.lowSignal && !force) {
      updateStaleBar();
      return;
    }
    state.loading = true;
    try {
      const params = new URLSearchParams({
        lat: String(state.lat),
        lng: String(state.lng),
        radius: String(RADIUS_KM),
        clientId: state.clientId,
      });
      const res = await fetch(`/api/summary?${params.toString()}`, {
        headers: { accept: "application/json" },
      });
      if (!res.ok) throw new Error(`Bad response ${res.status}`);
      const prevIds = new Set(knownReportIds);
      state.summary = await res.json();
      state.summarySavedAt = Date.now();
      // Notify about new nearby hazards.
      const newNearby = firstSummaryLoaded
        ? (state.summary.reports || []).filter(
            (r) => !prevIds.has(r.id) && Number(r.distanceKm) <= 2
          )
        : [];
      if (newNearby.length && "Notification" in window) {
        if (Notification.permission === "granted") {
          for (const r of newNearby.slice(0, 3)) {
            new Notification("New hazard nearby", {
              body: `${r.utility} report ${r.distanceKm} km away`,
              tag: `report-${r.id}`,
            });
          }
        } else if (Notification.permission === "default") {
          Notification.requestPermission().catch(() => {});
        }
      }
      for (const r of state.summary.reports || []) knownReportIds.add(r.id);
      firstSummaryLoaded = true;
      state.netOk = true;
      cache.summary = {
        data: state.summary,
        savedAt: state.summarySavedAt,
        lat: state.lat,
        lng: state.lng,
      };
      persistCache();
      render();
      renderMyReports();
      if (state.pendingFocus) focusSharedItem();
    } catch (err) {
      console.error(err);
      state.netOk = false;
      if (!state.summary) {
        els.verdict.className = "verdict verdict-idle";
        els.verdictTitle.textContent = t("verdict.cannotReach");
        els.verdictSub.textContent = t("verdict.checkConnection");
      }
    } finally {
      state.loading = false;
      updateStaleBar();
    }
  }

  // ---------- Low-signal mode ----------
  function ageText(ts) {
    if (!ts) return "";
    const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (sec < 45) return "just now";
    const min = Math.round(sec / 60);
    if (min < 60) return `${min} min old`;
    const hr = Math.round(min / 60);
    if (hr < 48) return t("lowSignal.hOld", { n: hr });
    const days = Math.round(hr / 24);
    return t("lowSignal.daysOld", { n: days, noun: days === 1 ? "day" : "days" });
  }

  function updateStaleBar() {
    if (!els.lowSignalBar) return;
    const on = state.lowSignal;
    const offline = !on && state.netOk === false;
    const show = on || offline;
    els.lowSignalBar.hidden = !show;
    els.lowSignalBar.classList.toggle("is-offline", offline);
    if (!show) return;
    const parts = [];
    if (state.summarySavedAt) parts.push(`Alerts: ${ageText(state.summarySavedAt)}`);
    if (state.route && state.routeSavedAt) parts.push(`Route: ${ageText(state.routeSavedAt)}`);
    let text;
    if (!parts.length) {
      text = on ? t("lowSignal.noDataOn") : t("lowSignal.noDataOff");
    } else if (on) {
      text = t("lowSignal.usingSaved", { parts: parts.join(" · ") });
    } else {
      text = t("lowSignal.noConnSaved", { parts: parts.join(" · ") });
    }
    els.lowSignalText.textContent = text;
  }

  function syncLowSignalUI() {
    const on = state.lowSignal;
    if (els.lowSignalBtn) {
      els.lowSignalBtn.setAttribute("aria-pressed", on ? "true" : "false");
      els.lowSignalBtn.classList.toggle("is-on", on);
      els.lowSignalBtn.textContent = on ? "📶 " + t("header.lowSignal.on") : "📶 " + t("header.lowSignal.off");
    }
    updateStaleBar();
  }

  function setLowSignal(on, auto = false) {
    state.lowSignal = Boolean(on);
    state.autoLowSignal = Boolean(on) && auto;
    try {
      localStorage.setItem(LOW_SIGNAL_KEY, state.lowSignal ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (state.lowSignal && state.activeLayer) closeLayer();
    syncLowSignalUI();
    tiles.redraw();
    if (state.lowSignal) {
      if (auto) toast(t("toast.lowSignalAuto"));
      else toast(t("toast.lowSignalOn"));
    } else {
      toast(t("toast.lowSignalOff"));
      if (state.located) loadSummary();
      if (state.from && state.to) {
        if (state.route) findRoute({ silent: true });
        else findRoute();
      }
    }
    syncRouteUI({ keepView: true });
  }

  function signalIsLow() {
    if (navigator.onLine === false) return true;
    if (state.netOk === false) return true;
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    if (c.effectiveType === "slow-2g" || c.effectiveType === "2g") return true;
    if (typeof c.downlink === "number" && c.downlink > 0 && c.downlink < 0.5) return true;
    if (c.saveData) return true;
    return false;
  }

  function autoLowSignalCheck() {
    const low = signalIsLow();
    if (low && !state.lowSignal) {
      setLowSignal(true, true);
    } else if (!low && state.lowSignal && state.autoLowSignal) {
      setLowSignal(false);
    }
  }

  async function refreshNow() {
    els.lowSignalRefresh.disabled = true;
    els.lowSignalRefresh.textContent = "Updating…";
    try {
      if (state.located) await loadSummary({ force: true });
      if (state.from && state.to) {
        await findRoute({ silent: Boolean(state.route), force: true });
      }
      if (state.netOk) toast(t("toast.savedUpdated"));
             else toast(t("toast.noConnectionSaved"));
    } finally {
      els.lowSignalRefresh.disabled = false;
      els.lowSignalRefresh.textContent = "Update now";
      updateStaleBar();
      syncRouteUI({ keepView: true });
    }
  }

  function saveMapView() {
    const c = map.getCenter();
    cache.mapView = { lat: c.lat, lng: c.lng, zoom: map.getZoom() };
    persistCache();
  }

  function restoreCachedState() {
    const saved = loadCache();
    if (!saved) return;
    Object.assign(cache, {
      mapView: saved.mapView || null,
      summary: saved.summary || null,
      route: saved.route || null,
    });
    const mv = saved.mapView;
    if (mv && Number.isFinite(mv.lat) && Number.isFinite(mv.lng) && Number.isFinite(mv.zoom)) {
      map.setView([mv.lat, mv.lng], mv.zoom, { animate: false });
    }
    if (saved.route && saved.route.route && saved.route.from && saved.route.to) {
      state.from = saved.route.from;
      state.to = saved.route.to;
      state.route = saved.route.route;
      state.alternatives = Array.isArray(saved.route.alternatives) ? saved.route.alternatives : [];
      state.routeSavedAt = saved.route.savedAt || null;
    }
    const ss = saved.summary;
    if (
      ss &&
      ss.data &&
      typeof ss.lat === "number" &&
      typeof ss.lng === "number"
    ) {
      state.lat = ss.lat;
      state.lng = ss.lng;
      state.located = true;
      state.summary = ss.data;
      state.summarySavedAt = ss.savedAt || null;
      setYouMarker(state.lat, state.lng);
      els.locText.textContent = t("map.yourArea");
      els.locSub.textContent = `${state.lat.toFixed(3)}, ${state.lng.toFixed(3)} · saved on this phone`;
      els.locBtn.textContent = "Update location";
      els.locBtn.disabled = false;
      syncMapLocBtn();
      els.changeBtn.hidden = false;
      if (els.helpBtn) els.helpBtn.hidden = false;
      if (!state.from) state.from = { lat: state.lat, lng: state.lng, isMe: true };
      render();
    }
  }

  async function submitReport(type, pos) {
    const meta = TYPES[type];
    if (!meta) return "error";
    if (!state.located && !pos) {
      els.mapHint.hidden = false;
      els.mapHint.textContent = t("map.locOff");
             toast(t("toast.setLocationFirst"));
      return "error";
    }
    if (state.pending.has(type)) return "error";
    state.pending.add(type);
    if (state.summary) render();

    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type,
          lat: pos ? pos.lat : state.lat,
          lng: pos ? pos.lng : state.lng,
          clientId: state.clientId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Could not send the report. Try again.");
        return "error";
      }
      if (data.duplicate) {
                 toast(t("toast.alreadyReported"));
        return "duplicate";
      }
      state.photoReportId = data.id;
      try {
        const key = "local-danger-my-reports";
        const list = JSON.parse(localStorage.getItem(key) || "[]");
        list.unshift({ id: data.id, type, at: Date.now() });
        while (list.length > 50) list.pop();
        localStorage.setItem(key, JSON.stringify(list));
      } catch {}
      if (els.attachPhotoBtn) els.attachPhotoBtn.hidden = false;
      toast(
        meta.group === "travel"
          ? "Hazard reported. Routes will avoid this area while it is active."
          : "Report sent. We will check if neighbors report it too."
      );
      state.pending.delete(type);
      await loadSummary();
      if (state.route && state.from && state.to && !state.lowSignal) {
        findRoute({ silent: true }).catch(() => {});
      }
      return "sent";
    } catch (err) {
      console.error(err);
      // Queue the report so it can be sent when the connection returns.
      try {
        const key = "local-danger-report-queue";
        const q = JSON.parse(localStorage.getItem(key) || "[]");
        q.push({ type, lat: pos ? pos.lat : state.lat, lng: pos ? pos.lng : state.lng, clientId: state.clientId, at: Date.now() });
        localStorage.setItem(key, JSON.stringify(q));
        toast("Saved. Will send when you are online.");
      } catch {
        toast(t("toast.sendFail"));
      }
      return "error";
    } finally {
      state.pending.delete(type);
      if (state.summary) render();
    }
  }

  async function drainReportQueue() {
    let q;
    try { q = JSON.parse(localStorage.getItem("local-danger-report-queue") || "[]"); } catch { q = []; }
    if (!Array.isArray(q) || q.length === 0) return;
    const remaining = [];
    for (const item of q) {
      try {
        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(item),
        });
        if (!res.ok) remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    try { localStorage.setItem("local-danger-report-queue", JSON.stringify(remaining)); } catch {}
    if (remaining.length < q.length) toast("Queued reports sent.");
  }

  async function vote(id, kind) {
    try {
      const res = await fetch(`/api/reports/${id}/${kind}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId: state.clientId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "That did not work. Try again.");
        return;
      }
      map.closePopup();
      await loadSummary();
      if (state.route && state.from && state.to && !state.lowSignal) {
        findRoute({ silent: true }).catch(() => {});
      }
      toast(kind === "confirm" ? "Counted. Thanks for confirming." : "Counted. Thanks for the update.");
    } catch (err) {
      console.error(err);
             toast(t("toast.serverUnreachable"));
    }
  }

  // ---------- SOS ----------

  async function resolveEmergency(lat, lng) {
    const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    if (state.emergency?.key === key) return state.emergency;
    let place = null;
    try {
      const res = await fetch(`/api/reverse?lat=${lat}&lng=${lng}`, {
        headers: { accept: "application/json" },
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        place = data?.place || null;
      }
    } catch {
      /* use the number guess below */
    }
    const code = place?.countryCode || guessCountry(lat, lng);
    const entry = emergencyFor(code);
    const address = place ? [place.name, place.detail].filter(Boolean).join(", ") : "";
    state.emergency = {
      key,
      number: entry.number,
      label: code === "PH" ? entry.label : place?.country ? `${entry.label} · ${place.country}` : entry.label,
      address,
      lat,
      lng,
    };
    return state.emergency;
  }

  function sosMessageFor(em) {
    const SM = (typeof window !== "undefined" ? window.SosMessage : null);
    if (SM && SM.buildSosMessage) return SM.buildSosMessage({ ...em });
    const lat = Number(em.lat).toFixed(5);
    const lng = Number(em.lng).toFixed(5);
    const where = em.address ? `${lat}, ${lng} (${em.address})` : `${lat}, ${lng}`;
    return `I am in distress and need help. My location: ${where}. Map: https://www.google.com/maps?q=${lat},${lng}`;
  }

  function showCallPanel(em) {
    const msg = sosMessageFor(em);
    state.callPanel = true;
    state.callMessage = msg;
    els.sosConfirm.hidden = false;
    els.sosCallWhat.textContent = t("sos.calling", { n: em.number });
    els.sosCallNumber.textContent = em.number;
    els.sosCallSub.textContent = em.label;
    els.sosCallMessage.textContent = msg;
    els.sosCallBtn.href = `tel:${em.number}`;
    els.sosCallBtn.textContent = `Call ${em.number}`;
    els.sosTextBtn.href = `sms:${em.number}?body=${encodeURIComponent(msg)}`;
    els.sosTextBtn.textContent = `Text ${em.number}`;
    // Trusted contacts: offer a text link for each saved contact.
    if (els.sosTrusted) {
      const TC = window.TrustedContacts;
      const contacts = TC ? TC.load() : [];
      els.sosTrusted.replaceChildren();
      if (contacts.length) {
        els.sosTrusted.hidden = false;
        const label = document.createElement("div");
        label.className = "sos-trusted-label";
        label.textContent = "Text trusted contacts:";
        els.sosTrusted.append(label);
        for (const c of contacts) {
          const a = document.createElement("a");
          a.className = "btn btn-ghost sos-trusted-btn";
          a.textContent = c.name;
          a.href = TC.smsUrl(c, msg);
          els.sosTrusted.append(a);
        }
      } else {
        els.sosTrusted.hidden = true;
      }
    }
  }

  async function startSos() {
    if (state.sosBusy) return;
    state.sosBusy = true;
    els.sosBtn.disabled = true;
    els.sosBtn.textContent = "Getting help…";
    try {
      if (!state.located) {
        if (!("geolocation" in navigator)) {
                     toast(t("toast.setLocationSos"));
          return;
        }
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 30000,
          })
        ).catch(() => null);
        if (!pos) {
          locationFailed();
          return;
        }
        setLocation(pos.coords.latitude, pos.coords.longitude);
      }

      const em = await resolveEmergency(state.lat, state.lng);
      showCallPanel(em);
      await sendSos();
      els.sosConfirm.hidden = false;
      // Open the phone dialer. The link stays on screen as a fallback.
      try {
        window.location.href = `tel:${em.number}`;
      } catch {
        /* the Call button is still there */
      }
    } catch (err) {
      console.error(err);
             toast(t("toast.callFail"));
    } finally {
      state.sosBusy = false;
      els.sosBtn.disabled = false;
      els.sosBtn.textContent = "SOS";
    }
  }

  function sendSosSmsFallback() {
    if (!state.located) return;
    const msg = `SOS: I need help. My location: ${state.lat.toFixed(5)}, ${state.lng.toFixed(5)} https://maps.google.com/?q=${state.lat},${state.lng}`;
    const url = `sms:?body=${encodeURIComponent(msg)}`;
    try { window.location.href = url; } catch (e) {}
         toast(t("toast.smsOpened"));
  }

  async function sendSos() {
    if (!state.located || state.sosSending) return;
    if (navigator.onLine === false) { sendSosSmsFallback(); return; }
    state.sosSending = true;
    try {
      const res = await fetch("/api/sos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId: state.clientId, lat: state.lat, lng: state.lng }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Could not send SOS to the map. Call emergency services now.");
        return;
      }
             toast(t("toast.sosSent"));
      await loadSummary();
    } catch (err) {
      console.error(err);
      sendSosSmsFallback();
    } finally {
      state.sosSending = false;
    }
  }

  async function resolveSos(id) {
    try {
      const res = await fetch(`/api/sos/${id}/resolve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId: state.clientId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "That did not work. Try again.");
        return;
      }
      map.closePopup();
      await loadSummary();
      if (data.resolved || data.alreadyResolved) {
                 toast(t("toast.sosClosed"));
      } else {
        const waiting = data.waitingFor?.includes("sender") ? "the sender" : "a responder";
        toast(`Marked as handled. Waiting for ${waiting} to confirm.`);
      }
    } catch (err) {
      console.error(err);
             toast(t("toast.serverUnreachable"));
    }
  }

  // ---------- New SOS sound and vibration alerts ----------
  const sosWatch = { seeded: false, seen: new Set(), audioCtx: null, flashTimer: null };

  function getAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!sosWatch.audioCtx) {
      try {
        sosWatch.audioCtx = new AC();
      } catch {
        return null;
      }
    }
    const ctx = sosWatch.audioCtx;
    if (ctx.state === "suspended") {
      try {
        ctx.resume().catch(() => {});
      } catch {
        /* sound may be blocked until the next tap */
      }
    }
    return ctx;
  }

  // Phones only allow sound after a tap on the page. Run this on the first tap.
  function unlockAudio() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
    } catch {
      /* sound is optional */
    }
  }

  function sosBeep(ctx, startAt, freq, dur) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.2, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.03);
  }

  function playSosSound() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + 0.03;
      let step = 0;
      for (let round = 0; round < 3; round++) {
        for (const freq of [950, 760, 950]) {
          sosBeep(ctx, t + step * 0.22, freq, 0.16);
          step += 1;
        }
        step += 1;
      }
    } catch {
      /* sound is optional */
    }
  }

  function vibrateSos() {
    try {
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate([300, 150, 300, 150, 600]);
      }
    } catch {
      /* vibration may be off */
    }
  }

  // Ring only for SOS alerts that arrive while the app is open.
  function checkNewSos(sos) {
    const others = sos.filter((o) => !o.mine);
    if (!sosWatch.seeded) {
      sosWatch.seeded = true;
      for (const o of others) sosWatch.seen.add(o.id);
      return;
    }
    const fresh = others.filter((o) => !sosWatch.seen.has(o.id));
    for (const o of fresh) sosWatch.seen.add(o.id);
    if (!fresh.length) return;
    fresh.sort((a, b) => a.distanceKm - b.distanceKm);
    const km = Number(fresh[0].distanceKm);
    const where = Number.isFinite(km)
      ? km < 1
        ? "less than 1 km away"
        : `${km} km away`
      : "near you";
    const text =
      fresh.length === 1
        ? `New SOS ${where}. Someone needs help.`
        : `${fresh.length} new SOS alerts. Nearest is ${where}.`;
    toast(text);
    els.sosAlert.classList.remove("is-ringing");
    void els.sosAlert.offsetWidth;
    els.sosAlert.classList.add("is-ringing");
    clearTimeout(sosWatch.flashTimer);
    sosWatch.flashTimer = setTimeout(() => els.sosAlert.classList.remove("is-ringing"), 6000);
    playSosSound();
    vibrateSos();
  }

  async function toggleRespond(id, on) {
    try {
      const res = await fetch(`/api/sos/${id}/respond`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId: state.clientId, responding: on }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "That did not work. Try again.");
        return;
      }
      map.closePopup();
      if (on) await routeToSosById(id);
      await loadSummary({ force: true });
      toast(
        on
          ? "You are marked as responding. Others can see someone is on the way."
          : "You are no longer marked as responding."
      );
    } catch (err) {
      console.error(err);
             toast(t("toast.serverUnreachable"));
    }
  }

  async function routeToSosById(id) {
    const sos = (state.summary?.sos || []).find((o) => o.id === id);
    if (!sos) {
             toast(t("toast.sosNotFound"));
      return;
    }
    if (state.lat == null || state.lng == null) {
             toast(t("toast.setLocationRouteSos"));
      return;
    }
    setFrom(state.lat, state.lng, true, t("map.yourArea"));
    setTo(sos.lat, sos.lng, "SOS location");
    showTab("map");
    await findRoute({ force: true });
    if (els.routeCard) {
      try {
        els.routeCard.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch {
        /* ignore */
      }
    }
  }

  function responderLine(o) {
    const n = Number(o.responders) || 0;
    if (o.youResponding) {
      return n > 1
        ? `You and ${n - 1} other ${n - 1 === 1 ? "responder" : "responders"} are on the way.`
        : "You are on the way. Others can see this.";
    }
    if (o.mine) {
      if (!n) return "No one has said they are on the way yet.";
      return n === 1 ? "1 person is on the way." : `${n} people are on the way.`;
    }
    if (!n) return "";
    return n === 1 ? "1 responder is on the way." : `${n} responders are on the way.`;
  }

  // ---------- Quick report for drivers ----------
  let driveRec = null;
  let driveCloseTimer = null;

  function typeFromSpeech(text) {
    for (const [type, re] of DRIVE_RULES) {
      if (re.test(text)) return type;
    }
    return null;
  }

  function speak(text) {
    try {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = navigator.language || "en-US";
      u.rate = 1;
      window.speechSynthesis.speak(u);
    } catch {
      /* voice output is optional */
    }
  }

  function freshPosition() {
    return new Promise((resolve) => {
      if (!("geolocation" in navigator)) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 4000, maximumAge: 15000 }
      );
    });
  }

  function stopListening() {
    if (!driveRec) return;
    const rec = driveRec;
    driveRec = null;
    try {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.abort();
    } catch {
      /* already stopped */
    }
  }

  function buildDriveTypes() {
    if (!els.driveTypes) return;
    els.driveTypes.replaceChildren();
    for (const key of TRAVEL_KEYS) {
      const meta = TYPES[key];
      const btn = makeEl("button", "drive-type-btn");
      btn.type = "button";
      btn.style.setProperty("--u", meta.color);
      btn.dataset.type = key;
      const dot = makeEl("span", "drive-type-dot");
      dot.style.background = meta.color;
      btn.append(dot, document.createTextNode(meta.name));
      els.driveTypes.append(btn);
    }
  }

  function openDriveSheet() {
    clearTimeout(driveCloseTimer);
    stopListening();
    state.driveOpen = true;
    els.driveSheet.hidden = false;
    els.driveHeard.textContent = "";
    els.driveStatus.textContent = "";
    els.driveMic.disabled = false;
    els.driveMic.textContent = "Tap and speak";
    if (!SpeechRecognition) {
      els.driveMic.hidden = true;
      els.driveHint.textContent =
        "Voice is not supported on this browser. Tap one type below. It sends your spot right away.";
    } else {
      els.driveMic.hidden = false;
      els.driveHint.textContent =
        'Tap once, then say what you see: flood, traffic, accident, roadworks, road closed, or hazard.';
    }
    // Get a fresh spot in the background, so the report uses the road you are on now.
    freshPosition().then((pos) => {
      if (pos && state.driveOpen && !state.located) setLocation(pos.lat, pos.lng);
    });
  }

  function closeDriveSheet() {
    clearTimeout(driveCloseTimer);
    stopListening();
    state.driveOpen = false;
    els.driveSheet.hidden = true;
  }

  const drivingMode = (window.DrivingMode && window.DrivingMode.createDrivingMode)
    ? window.DrivingMode.createDrivingMode({ els, state, syncRouteVoice, document })
    : { open: function () {}, close: function () {}, toggleVoice: function () {}, isOpen: function () { return false; } };
  function openDrivingMode() {
    drivingMode.open();
    if (els.driveModeEta) {
      const r = state.route;
      const sec = r ? (r.durationSec || 0) : 0;
      const min = Math.round(sec / 60);
      els.driveModeEta.textContent = r ? `ETA: ${min} min` : "No route planned.";
    }
    if (els.driveModeTurns) {
      els.driveModeTurns.replaceChildren();
      const r = state.route;
      const steps = (r && Array.isArray(r.steps)) ? r.steps : [];
      if (steps.length) {
        const h = document.createElement("div");
        h.className = "drive-mode-turn-title";
        h.textContent = `Next: ${steps[0].text || ""}`;
        els.driveModeTurns.append(h);
        for (let i = 0; i < steps.length; i++) {
          const s = steps[i];
          const row = document.createElement("div");
          row.className = "drive-mode-turn";
          row.textContent = `${i + 1}. ${s.text || ""}${s.distanceM ? " · " + fmtDistance(s.distanceM) : ""}`;
          els.driveModeTurns.append(row);
        }
      } else {
        const p = document.createElement("p");
        p.className = "drive-mode-turn-empty";
        p.textContent = "No route planned yet.";
        els.driveModeTurns.append(p);
      }
    }
  }
  const closeDrivingMode = drivingMode.close;

  function startListening() {
    if (!SpeechRecognition || state.driveBusy) return;
    if (driveRec) {
      stopListening();
      els.driveMic.textContent = "Tap and speak";
      return;
    }
    els.driveHeard.textContent = "";
    els.driveStatus.textContent = "";
    let rec;
    try {
      rec = new SpeechRecognition();
    } catch {
      return;
    }
    driveRec = rec;
    rec.lang = navigator.language || "en-PH";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let handled = false;

    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) {
        text += ` ${e.results[i][0].transcript}`;
      }
      text = text.trim();
      els.driveHeard.textContent = `Heard: "${text}"`;
      if (handled) return;
      const type = typeFromSpeech(text);
      if (!type) return;
      handled = true;
      stopListening();
      els.driveMic.textContent = "Tap and speak";
      sendQuick(type);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        els.driveStatus.textContent = "Microphone is blocked. Tap one type below instead.";
      } else if (e.error === "no-speech") {
        els.driveStatus.textContent = "I did not hear you. Tap and speak again, or tap a type.";
      } else if (e.error !== "aborted") {
        els.driveStatus.textContent = "Voice did not work here. Tap one type below instead.";
      }
    };
    rec.onend = () => {
      if (driveRec === rec) driveRec = null;
      if (!handled) els.driveMic.textContent = "Tap and speak";
    };
    els.driveMic.textContent = "Listening… tap to stop";
    try {
      rec.start();
    } catch {
      driveRec = null;
      els.driveMic.textContent = "Tap and speak";
    }
  }

  async function sendQuick(type) {
    track("report");
    const meta = TYPES[type];
    if (!meta || state.driveBusy) return;
    state.driveBusy = true;
    clearTimeout(driveCloseTimer);
    els.driveStatus.textContent = `Sending ${meta.name.toLowerCase()}…`;
    try {
      const pos = await freshPosition();
      if (pos && !state.located) setLocation(pos.lat, pos.lng);
      const where = pos || (state.located ? { lat: state.lat, lng: state.lng } : null);
      if (!where) {
        els.driveStatus.textContent = "Location is off. Turn on location, then try again.";
        speak("Location is off. Turn on location, then try again.");
        return;
      }
      const result = await submitReport(type, where);
      if (result === "sent") {
        els.driveStatus.textContent = `${meta.name} reported at your spot.`;
        speak(`${meta.name} reported. Drive safe.`);
        driveCloseTimer = setTimeout(closeDriveSheet, 1100);
      } else if (result === "duplicate") {
        els.driveStatus.textContent = `${meta.name} was already reported recently.`;
        speak(`${meta.name} was already reported.`);
        driveCloseTimer = setTimeout(closeDriveSheet, 1100);
      } else {
        els.driveStatus.textContent = "Report did not send. Tap a type to try again.";
        speak("Report did not send. Try again.");
      }
    } finally {
      state.driveBusy = false;
    }
  }

  // ---------- Command automation ----------
  let cmdRec = null;

  async function geocodePlace(q) {
    const query = String(q || "").trim();
    if (query.length < 2) return null;
    const params = new URLSearchParams({ q: query });
    if (state.located) {
      params.set("lat", String(state.lat));
      params.set("lng", String(state.lng));
    } else if (map.getZoom() >= 5) {
      const c = map.getCenter();
      params.set("lat", String(c.lat));
      params.set("lng", String(c.lng));
    }
    try {
      const res = await fetch(`/api/geocode?${params.toString()}`, { headers: { accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      const item = Array.isArray(data.results) ? data.results[0] : null;
      if (!item) return null;
      return { lat: item.lat, lng: item.lng, label: placeDisplay(item) };
    } catch {
      return null;
    }
  }

  const CMD_HELP = "Commands: show map/sos/reports/options; zoom in/out; use my location; clear route; report flood/traffic/accident/roadworks/road closed/hazard; find route from A to B; route to B; call emergency; help.";

  const cmdRunner = (window.CommandRunner && window.CommandRunner.createCommandRunner)
    ? window.CommandRunner.createCommandRunner({
        els, state, map, TYPES, CMD_HELP, showTab, speak,
        geocodePlace, setFrom, setTo, findRoute, sendQuick,
        openDriveSheet, useMyArea, cache, persistCache, syncRouteUI
      })
    : { runCommand: async function () { return "Command module not loaded."; } };
  const runCommand = cmdRunner.runCommand;

  function startCmdListening() {
    if (!SpeechRecognition) {
      const msg = "Voice is not supported on this browser.";
      if (els.cmdStatus) els.cmdStatus.textContent = msg;
      toast(msg);
      return;
    }
    if (cmdRec) {
      try { cmdRec.stop(); } catch {}
      return;
    }
    const rec = new SpeechRecognition();
    cmdRec = rec;
    rec.lang = navigator.language || "en-PH";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    if (els.cmdMicBtn) els.cmdMicBtn.textContent = "Listening…";
    if (els.mapCmdBtn) els.mapCmdBtn.textContent = "…";
    if (els.driveModeMic) { els.driveModeMic.textContent = "Listening…"; els.driveModeMic.classList.add("listening"); }
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += ` ${e.results[i][0].transcript}`;
      text = text.trim();
      if (els.cmdStatus) els.cmdStatus.textContent = `Heard: "${text}"`;
      if (state.drivingMode && els.driveModeHeard) els.driveModeHeard.textContent = `Heard: "${text}"`;
      const last = e.results[e.results.length - 1];
      if (last && last.isFinal) runCommand(text);
    };
    rec.onerror = (e) => {
      if (e.error !== "aborted") {
        const msg = "Voice did not work. Try again.";
        if (els.cmdStatus) els.cmdStatus.textContent = msg;
      }
    };
    rec.onend = () => {
      cmdRec = null;
      if (els.cmdMicBtn) els.cmdMicBtn.textContent = "🎤 Speak";
      if (els.mapCmdBtn) els.mapCmdBtn.textContent = "🎤";
      if (els.driveModeMic) { els.driveModeMic.textContent = "🎤 Speak command"; els.driveModeMic.classList.remove("listening"); }
    };
    try { rec.start(); } catch { cmdRec = null; }
  }

  // ---------- Rendering ----------
  function renderMyReports() {
    const list = document.getElementById("myReportList");
    const empty = document.getElementById("myReportsEmpty");
    if (!list) return;
    let items = [];
    try { items = JSON.parse(localStorage.getItem("local-danger-my-reports") || "[]"); } catch {}
    list.innerHTML = "";
    if (!items.length) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    for (const it of items) {
      const li = document.createElement("li");
      li.className = "my-report-item";
      const span = document.createElement("span");
      span.textContent = `${it.type} · ${new Date(it.at).toLocaleString()}`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mini-btn";
      btn.textContent = "Delete";
      btn.addEventListener("click", () => {
        try {
          const arr = JSON.parse(localStorage.getItem("local-danger-my-reports") || "[]");
          const next = arr.filter((x) => x.id !== it.id);
          localStorage.setItem("local-danger-my-reports", JSON.stringify(next));
        } catch {}
        renderMyReports();
      });
      li.appendChild(span);
      li.appendChild(btn);
      list.appendChild(li);
    }
  }

  function render() {
    const s = state.summary;
    if (!s) return;
    const utils = s.utilities;
    const sos = s.sos;
    const mySos = sos.find((o) => o.mine);
    const nearbySos = sos.filter((o) => o.nearby);

    els.sosCard.classList.toggle("is-active", Boolean(mySos));
    if (mySos) {
      if (mySos.youHandled) {
        els.sosStatus.textContent = t("sos.markedWaitingResponder");
      } else if (mySos.responderHandled) {
        els.sosStatus.textContent = t("sos.responderHandled");
      } else {
        const who = responderLine(mySos);
                 els.sosStatus.textContent = t("sos.yourSosActive", { who });
      }
      els.sosConfirm.hidden = !state.callPanel;
      els.sosBtn.hidden = true;
      els.sosSafeBtn.hidden = false;
      els.sosSafeBtn.disabled = Boolean(mySos.youHandled);
              els.sosSafeBtn.textContent = mySos.youHandled ? t("sos.waitingResponder") : t("sos.handled");
    } else {
      els.sosBtn.hidden = false;
      els.sosConfirm.hidden = !state.callPanel;
      els.sosSafeBtn.hidden = true;
      if (sos.length) {
        const word = nearbySos.length === 1 ? t("sos.alert") : t("sos.alerts");
        const nearText = nearbySos.length
          ? t("sos.activeNearby", { n: nearbySos.length, word })
          : t("sos.activeOnMap", { n: sos.length, word: (sos.length === 1 ? t("sos.alert") : t("sos.alerts")) });
        const rest =
          nearbySos.length && sos.length > nearbySos.length
            ? t("sos.activeRest", { n: sos.length })
            : "";
        els.sosStatus.textContent = `${nearText}${rest}. ${t("sos.openList")}`;
      } else {
        els.sosStatus.textContent = t("sos.noActive");
      }
    }

    const official = s.official;
    const nearbyOfficial = official.filter((o) => o.nearby !== false);
    const officialByType = {};
    for (const o of nearbyOfficial) {
      (officialByType[o.utility] ||= []).push(o);
    }
    const officialTypes = new Set(Object.keys(officialByType));

    const outageCount = UTILITY_KEYS.filter((k) => utils[k]?.people >= 2).length;
    const watchCount = UTILITY_KEYS.filter((k) => utils[k]?.people === 1).length;
    const communityHazards = TRAVEL_KEYS.filter((k) => (utils[k]?.reports || 0) > 0);
    const hazardCount = TRAVEL_KEYS.filter(
      (k) => (utils[k]?.reports || 0) > 0 || officialTypes.has(k)
    ).length;

    const hazardParts = [];
    if (communityHazards.length) {
      hazardParts.push(
        `${communityHazards.length} road ${
          communityHazards.length === 1 ? "hazard" : "hazards"
        } reported in the last ${s.windowHours} hours`
      );
    }
    if (nearbyOfficial.length) {
      hazardParts.push(
        `${nearbyOfficial.length} official ${
          nearbyOfficial.length === 1 ? "alert" : "alerts"
        } nearby`
      );
    }
    const hazardText = hazardParts.join(" and ");

    if (nearbySos.length) {
      els.verdict.className = "verdict verdict-sos";
      els.verdictTitle.textContent =
        nearbySos.length === 1
          ? t("verdict.sosOne")
          : t("verdict.sosMany", { n: nearbySos.length });
      els.verdictSub.textContent = t("verdict.sosSub");
    } else if (outageCount > 0 && hazardCount > 0) {
      els.verdict.className = "verdict verdict-outage";
      els.verdictTitle.textContent = t("verdict.outageHazard");
      els.verdictSub.textContent = `${outageCount} area ${
        outageCount === 1 ? "outage" : "outages"
      } and ${hazardText}.`;
    } else if (outageCount > 0) {
      els.verdict.className = "verdict verdict-outage";
      els.verdictTitle.textContent = t("verdict.outageOnly");
      els.verdictSub.textContent = `${outageCount} ${
        outageCount === 1 ? "utility has" : "utilities have"
      } reports from several neighbors in the last ${s.windowHours} hours.`;
    } else if (hazardCount > 0) {
      els.verdict.className = "verdict verdict-outage";
      const sentence = hazardText.charAt(0).toUpperCase() + hazardText.slice(1);
      if (communityHazards.length) {
        els.verdictTitle.textContent = t("verdict.dangers");
        els.verdictSub.textContent = t("verdict.checkRoute", { s: sentence });
      } else {
        els.verdictTitle.textContent = t("verdict.officialAlerts");
        els.verdictSub.textContent = t("verdict.checkAlerts", { s: sentence });
      }
    } else if (watchCount > 0) {
      els.verdict.className = "verdict verdict-watch";
      els.verdictTitle.textContent = "One report near you so far.";
      els.verdictSub.textContent = "It may be just one home. Check again in a few minutes.";
    } else {
      els.verdict.className = "verdict verdict-quiet";
      els.verdictTitle.textContent = t("verdict.allQuiet");
      els.verdictSub.textContent = t("verdict.allQuietSub", { r: s.radiusKm, h: s.windowHours });
    }

    for (const key of Object.keys(TYPES)) {
      const meta = TYPES[key];
      const u = utils[key];
      if (!u) continue;
      const card = els.cards.querySelector(`.card[data-utility="${key}"]`);
      if (!card) continue;
      const statusEl = card.querySelector(".card-status");
      const btn = card.querySelector(".report-btn");
      card.classList.remove("is-quiet", "is-watch", "is-outage", "is-mine");
      const offCount = officialByType[key]?.length || 0;
      const offNote = offCount
        ? t("status.officialAlerts", { n: offCount, word: offCount === 1 ? t("sos.alert") : t("sos.alerts") })
        : "";
      const withOfficial = (text) => (offNote ? `${text} ${offNote}` : text);

      if (meta.group === "travel") {
        if (u.people >= 2) {
          card.classList.add("is-outage");
          statusEl.textContent = withOfficial(
            u.mine
              ? t("status.peopleReportedIncludingYou", { n: u.people })
              : t("status.neighborsReportedAvoid", { n: u.people })
          );
        } else if (u.people === 1) {
          if (u.mine) {
            card.classList.add("is-mine");
            statusEl.textContent = withOfficial(
              t("status.youReportedAvoid", { ago: u.latestAt ? ` ${ago(u.latestAt)}` : "" })
            );
          } else {
            card.classList.add("is-outage");
            statusEl.textContent = withOfficial(
              t("status.neighborReportedAvoid", { ago: u.latestAt ? ` ${ago(u.latestAt)}` : "" })
            );
          }
        } else if (offCount) {
          card.classList.add("is-outage");
          statusEl.textContent = offNote;
        } else {
          card.classList.add("is-quiet");
          statusEl.textContent = t("status.noReports");
        }
      } else if (u.people >= 2) {
        card.classList.add("is-outage");
        statusEl.textContent = t("status.neighborsLikelyOutage", { n: u.people });
      } else if (u.people === 1) {
        if (u.mine) {
          card.classList.add("is-mine");
          statusEl.textContent = t("status.youReportedNoOne", { ago: u.latestAt ? ` ${ago(u.latestAt)}` : "" });
        } else {
          card.classList.add("is-watch");
          statusEl.textContent = t("status.neighborReportedNotConfirmed", { ago: u.latestAt ? ` ${ago(u.latestAt)}` : "" });
        }
      } else {
        card.classList.add("is-quiet");
        statusEl.textContent = t("status.noReports");
      }

      if (state.pending.has(key)) {
        btn.disabled = true;
        btn.textContent = t("report.sending");
      } else if (u.mine) {
        btn.disabled = true;
        btn.textContent = t("report.youReported");
      } else {
        btn.disabled = false;
        btn.textContent = t("report." + key);
      }
    }

    renderSosPanels(sos);
    renderOfficialAlerts(official);
    renderMarkers(s.reports, official);
    renderSosMarkers(sos);
    renderRouteHazards();
  }

  function focusSharedItem() {
    const f = state.pendingFocus;
    if (!f) return;
    state.pendingFocus = null;
    let marker = null;
    let lat = null;
    let lng = null;
    if (f.kind === "report") {
      const id = Number(f.id);
      marker = reportMarkers.get(id);
      const r = (state.summary?.reports || []).find((x) => x.id === id);
      if (r) {
        lat = r.lat;
        lng = r.lng;
      }
    } else if (f.kind === "official") {
      marker = officialMarkers.get(f.id);
      const o = (state.summary?.official || []).find((x) => x.id === f.id);
      if (o) {
        lat = o.lat;
        lng = o.lng;
      }
    }
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], Math.max(map.getZoom(), 14), { animate: true });
    }
    if (marker) {
      setTimeout(() => {
        try {
          marker.openPopup();
        } catch {
          /* marker may be gone */
        }
      }, 150);
    }
  }

  function shareLink(kind, id) {
    if (!Number.isFinite(state.lat) || !Number.isFinite(state.lng)) {
             toast(t("toast.setLocationFirstShort"));
      return;
    }
    try {
      const url = new URL(window.location.href);
      url.search = "";
      url.searchParams.set("lat", state.lat.toFixed(5));
      url.searchParams.set("lng", state.lng.toFixed(5));
      url.searchParams.set("focus", `${kind}:${id}`);
      const text = url.toString();
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard
          .writeText(text)
          .then(() => toast(t("toast.linkCopied")))
          .catch(() => {
            if (typeof navigator.share === "function") {
              navigator.share({ title: document.title, text: "Check this report", url: text }).catch(() => {});
            } else {
              toast(text);
            }
          });
        return;
      }
      if (typeof navigator.share === "function") {
        navigator.share({ title: document.title, text: "Check this report", url: text }).catch(() => {});
        return;
      }
      toast(text);
    } catch {
      toast(t("toast.shareFail"));
    }
  }

  function popupFor(r) {
    const meta = TYPES[r.utility];
    const travel = meta.group === "travel";
    const wrap = document.createElement("div");
    wrap.className = "popup";

    const title = makeEl("div", "popup-title");
    const dot = makeEl("span", "popup-dot");
    dot.style.background = meta.color;
    title.append(dot, document.createTextNode(travel ? meta.name : `${meta.name} problem`));

    const expiresMs = (r.createdAt || 0) + 3 * 60 * 60 * 1000 - Date.now();
    const expiresText = expiresMs > 0 ? ` · expires in ${Math.max(1, Math.round(expiresMs / 3600000))}h` : "";
    const metaEl = makeEl(
      "div",
      "popup-meta",
      r.mine
        ? `You reported ${ago(r.createdAt)}${expiresText}`
        : `Reported ${ago(r.createdAt)} · ${r.distanceKm} km away${expiresText}`
    );

    wrap.append(title, metaEl);
    if ((r.confirms || 0) + (r.clears || 0) > 0) {
      wrap.append(
        makeEl(
          "div",
          "popup-meta",
          `${r.confirms || 0} confirm${(r.confirms || 0) === 1 ? "" : "s"} · ${r.clears || 0} cleared`
        )
      );
    }

    if (r.photo) {
      const img = document.createElement("img");
      img.src = r.photo;
      img.alt = "Report photo";
      img.style.maxWidth = "100%";
      img.style.borderRadius = "6px";
      img.style.margin = "6px 0";
      wrap.append(img);
    }

    if (travel) {
      wrap.append(makeEl("div", "popup-warn", "Avoid this area if you can."));
    }

    if (r.mine) {
      // Own report: no voting on your own submission.
    } else if (r.myVote) {
      const voted = makeEl("div", "popup-voted");
      if (travel) {
        voted.textContent = r.myVote === "confirm" ? "You said: still there." : "You said: cleared.";
      } else {
        voted.textContent =
          r.myVote === "confirm" ? "You said: me too." : "You said: fixed for me.";
      }
      wrap.append(voted);
    } else {
      const actions = makeEl("div", "popup-actions");

      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.dataset.action = "confirm";
      confirmBtn.textContent = travel ? "Still there" : "Me too";
      confirmBtn.addEventListener("click", () => vote(r.id, "confirm"));

      const resolveBtn = document.createElement("button");
      resolveBtn.type = "button";
      resolveBtn.dataset.action = "resolved";
      resolveBtn.textContent = travel ? "Cleared" : "Fixed for me";
      resolveBtn.addEventListener("click", () => vote(r.id, "resolved"));

      actions.append(confirmBtn, resolveBtn);
      wrap.append(actions);
    }
    const shareBtn = document.createElement("button");
    shareBtn.type = "button";
    shareBtn.className = "popup-share-btn";
    shareBtn.textContent = "Copy link";
    shareBtn.addEventListener("click", () => shareLink("report", r.id));
    wrap.append(shareBtn);
    return wrap;
  }

  function officialPopup(o) {
    const meta = TYPES[o.utility];
    const wrap = makeEl("div", "popup");
    const title = makeEl("div", "popup-title");
    const dot = makeEl("span", "popup-dot");
    dot.style.background = meta.color;
    title.append(dot, document.createTextNode(`${meta.name} · Official`));
    wrap.append(title);
    wrap.append(makeEl("div", "popup-official", `Source: ${o.source}`));
    wrap.append(makeEl("div", "popup-meta", o.title));
    wrap.append(
      makeEl("div", "popup-meta", o.area ? "Covers your area" : `${o.distanceKm} km away`)
    );
    if (o.sourceUrl && /^https?:\/\//.test(o.sourceUrl)) {
      const link = makeEl("a", "popup-source", "Open source page");
      link.href = o.sourceUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      wrap.append(link);
    }
    const shareBtn = document.createElement("button");
    shareBtn.type = "button";
    shareBtn.className = "popup-share-btn";
    shareBtn.textContent = "Copy link";
    shareBtn.addEventListener("click", () => shareLink("official", o.id));
    wrap.append(shareBtn);
    return wrap;
  }

  function buildMapFilter() {
    if (!els.mapFilter) return;
    els.mapFilter.replaceChildren();
    for (const [key, meta] of Object.entries(TYPES)) {
      const btn = makeEl("button", "map-filter-btn");
      btn.type = "button";
      btn.dataset.type = key;
      btn.style.setProperty("--u", meta.color);
      btn.setAttribute("aria-pressed", "true");
      const name = t("type." + key) || meta.name;
      btn.title = t("filter.showHide", { name });
      const dot = makeEl("span", "map-filter-dot");
      dot.style.background = meta.color;
      btn.append(dot, document.createTextNode(name));
      btn.addEventListener("click", () => toggleMapFilter(key));
      els.mapFilter.append(btn);
    }
    // Traffic lights toggle.
    const tlBtn = makeEl("button", "map-filter-btn map-layer-btn");
    tlBtn.type = "button";
    tlBtn.dataset.layer = "trafficLights";
    tlBtn.style.setProperty("--u", "#f59e0b");
    tlBtn.setAttribute("aria-pressed", "false");
    const dot = makeEl("span", "map-filter-dot");
    dot.style.background = "#f59e0b";
    tlBtn.append(dot, document.createTextNode("Traffic lights"));
    tlBtn.addEventListener("click", () => toggleTrafficLights());
    els.mapFilter.append(tlBtn);

    const svcBtn = makeEl("button", "map-filter-btn map-layer-btn");
    svcBtn.type = "button";
    svcBtn.dataset.layer = "services";
    svcBtn.style.setProperty("--u", "#10b981");
    svcBtn.setAttribute("aria-pressed", "false");
    const svcDot = makeEl("span", "map-filter-dot");
    svcDot.style.background = "#10b981";
    svcBtn.append(svcDot, document.createTextNode("Services"));
    svcBtn.addEventListener("click", () => toggleServices());
    els.mapFilter.append(svcBtn);
  }

  function toggleMapFilter(key) {
    if (!TYPES[key]) return;
    if (state.hiddenTypes.has(key)) state.hiddenTypes.delete(key);
    else state.hiddenTypes.add(key);
    const btn = els.mapFilter.querySelector(`.map-filter-btn[data-type="${key}"]`);
    if (btn) {
      btn.setAttribute("aria-pressed", state.hiddenTypes.has(key) ? "false" : "true");
    }
    if (state.summary) {
      renderMarkers(state.summary.reports, state.summary.official);
    }
    renderRouteHazards();
  }

  function buildLayerFilter() {
    if (!els.mapFilter) return;
    const sep = makeEl("span", "map-filter-sep");
    sep.setAttribute("aria-hidden", "true");
    els.mapFilter.append(sep);
    for (const [key, meta] of Object.entries(MAP_LAYERS)) {
      const btn = makeEl("button", "map-filter-btn map-layer-btn");
      btn.type = "button";
      btn.dataset.layer = key;
      btn.style.setProperty("--u", meta.color);
      btn.setAttribute("aria-pressed", "false");
      const name = t("layer." + key) || meta.name;
      btn.title =
        meta.kind === "waze"
          ? t("layer.trafficTitle")
          : t("layer.windyTitle", { name: name.toLowerCase() });
      const dot = makeEl("span", "map-filter-dot");
      dot.style.background = meta.color;
      btn.append(dot, document.createTextNode(name));
      btn.addEventListener("click", () => toggleLayer(key));
      els.mapFilter.append(btn);
    }
  }

  function layerUrl(key) {
    const meta = MAP_LAYERS[key];
    const center = map.getCenter();
    const lat = center.lat.toFixed(5);
    const lng = center.lng.toFixed(5);
    if (meta.kind === "waze") {
      const zoom = Math.max(4, Math.min(14, Math.round(map.getZoom())));
      return `https://embed.waze.com/iframe?zoom=${zoom}&lat=${lat}&lon=${lng}`;
    }
    const zoom = Math.max(3, Math.min(12, Math.round(map.getZoom())));
    const params = new URLSearchParams({
      lat,
      lon: lng,
      zoom: String(zoom),
      level: "surface",
      overlay: meta.overlay,
      product: "ecmwf",
      type: "map",
      location: "coordinates",
      detailLat: lat,
      detailLon: lng,
      metricWind: "default",
      metricTemp: "default",
      radarRange: "-1",
    });
    return `https://embed.windy.com/embed2.html?${params.toString()}`;
  }

  function toggleLayer(key) {
    if (!MAP_LAYERS[key]) return;
    if (state.activeLayer === key) {
      closeLayer();
      return;
    }
    state.activeLayer = key;
    els.mapLayerFrame.src = layerUrl(key);
    els.mapLayerFrame.title = `${MAP_LAYERS[key].name} map`;
    els.mapLayer.dataset.layer = key;
    els.mapLayer.hidden = false;
    els.mapHint.hidden = true;
    for (const btn of els.mapFilter.querySelectorAll(".map-layer-btn")) {
      btn.setAttribute("aria-pressed", btn.dataset.layer === key ? "true" : "false");
    }
  }

  function closeLayer() {
    state.activeLayer = null;
    els.mapLayer.hidden = true;
    els.mapLayerFrame.src = "about:blank";
    for (const btn of els.mapFilter.querySelectorAll(".map-layer-btn")) {
      btn.setAttribute("aria-pressed", "false");
    }
    refreshMapHint();
  }

  function updateTrafficLightButton() {
    const btn = els.mapFilter && els.mapFilter.querySelector('.map-layer-btn[data-layer="trafficLights"]');
    if (btn) btn.setAttribute("aria-pressed", state.trafficLightsOn ? "true" : "false");
  }

  function clearTrafficLights() {
    for (const m of state.trafficLightMarkers) {
      try { map.removeLayer(m); } catch {}
    }
    state.trafficLightMarkers = [];
  }

  async function loadTrafficLights() {
    if (!state.trafficLightsOn) return;
    const b = map.getBounds();
    const q = `[out:json][timeout:10];node["highway"="traffic_signals"](${b.getSouth()},${b.getWest()},${b.getNorth()},${b.getEast()});out;`;
    try {
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(q),
      });
      const data = await res.json();
      clearTrafficLights();
      for (const el of data.elements || []) {
        const m = L.circleMarker([el.lat, el.lon], { radius: 4, color: "#f59e0b", fillColor: "#f59e0b", fillOpacity: 0.9 });
        m.addTo(map);
        state.trafficLightMarkers.push(m);
      }
    } catch (err) {
      console.error(err);
    }
  }

  function toggleTrafficLights() {
    state.trafficLightsOn = !state.trafficLightsOn;
    updateTrafficLightButton();
    if (state.trafficLightsOn) loadTrafficLights();
    else clearTrafficLights();
  }

  function updateServicesButton() {
    const btn = els.mapFilter && els.mapFilter.querySelector('.map-layer-btn[data-layer="services"]');
    if (btn) btn.setAttribute("aria-pressed", state.servicesOn ? "true" : "false");
  }

  function clearServices() {
    for (const m of state.serviceMarkers) { try { map.removeLayer(m); } catch {} }
    state.serviceMarkers = [];
  }

  async function loadServices() {
    if (!state.servicesOn) return;
    const b = map.getBounds();
    const q = `[out:json][timeout:10];(node["amenity"="hospital"](${b.getSouth()},${b.getWest()},${b.getNorth()},${b.getEast()});node["amenity"="fire_station"](${b.getSouth()},${b.getWest()},${b.getNorth()},${b.getEast()});node["amenity"="police"](${b.getSouth()},${b.getWest()},${b.getNorth()},${b.getEast()}););out;`;
    try {
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "LocalDanger/1.0" },
        body: "data=" + encodeURIComponent(q),
        signal: AbortSignal.timeout(4000),
      });
      const data = await res.json().catch(() => null);
      clearServices();
      const colors = { hospital: "#ef4444", fire_station: "#f97316", police: "#3b82f6" };
      for (const el of data?.elements || []) {
        const kind = el.tags && el.tags.amenity;
        const color = colors[kind] || "#10b981";
        const m = L.circleMarker([el.lat, el.lon], { radius: 5, color, fillColor: color, fillOpacity: 0.9 });
        m.bindPopup(kind ? kind.replace("_", " ") : "service");
        m.addTo(map);
        state.serviceMarkers.push(m);
      }
    } catch (err) {
      console.error(err);
    }
  }

  function toggleServices() {
    state.servicesOn = !state.servicesOn;
    updateServicesButton();
    if (state.servicesOn) loadServices();
    else clearServices();
  }

  function renderMarkers(reports, official) {
    reportLayer.clearLayers();
    reportMarkers.clear();
    officialMarkers.clear();
    const zoom = map.getZoom();
    const cluster = zoom < 14;
    if (cluster) {
      // Group duplicate/nearby reports so the map stays readable when zoomed out.
      const groups = new Map();
      for (const r of reports) {
        const meta = TYPES[r.utility];
        if (!meta || state.hiddenTypes.has(r.utility)) continue;
        const key = Math.round(r.lat * 1000) + "," + Math.round(r.lng * 1000) + "," + r.utility;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }
      for (const [key, list] of groups) {
        const meta = TYPES[list[0].utility];
        const lat = list.reduce((a, x) => a + x.lat, 0) / list.length;
        const lng = list.reduce((a, x) => a + x.lng, 0) / list.length;
        const count = list.length;
        const marker = L.circleMarker([lat, lng], {
          radius: meta.group === "travel" ? 12 : 11,
          weight: 2,
          color: "#ffffff",
          fillColor: meta.color,
          fillOpacity: 0.95,
        });
        if (count > 1) {
          marker.bindTooltip(String(count), { permanent: true, direction: "center", className: "cluster-count" });
        }
        if (count > 1) {
          const wrap = document.createElement("div");
          wrap.className = "popup";
          wrap.append(makeEl("div", "popup-title", count + " reports in this area"));
          wrap.append(makeEl("div", "popup-meta", "Zoom in to see each report."));
          marker.bindPopup(wrap, { className: "report-popup", closeButton: true, offset: [0, -4], maxWidth: 280 });
        } else {
          marker.bindPopup(popupFor(list[0]), { className: "report-popup", closeButton: true, offset: [0, -4], maxWidth: 280 });
        }
        marker.addTo(reportLayer);
        for (const r of list) reportMarkers.set(r.id, marker);
      }
    } else {
      for (const r of reports) {
        const meta = TYPES[r.utility];
        if (!meta || state.hiddenTypes.has(r.utility)) continue;
        const marker = L.circleMarker([r.lat, r.lng], {
          radius: meta.group === "travel" ? 10 : 9,
          weight: meta.group === "travel" ? 3 : 2,
          color: "#ffffff",
          fillColor: meta.color,
          fillOpacity: 0.95,
        });
        marker.bindPopup(popupFor(r), {
          className: "report-popup",
          closeButton: true,
          offset: [0, -4],
          maxWidth: 280,
        });
        marker.addTo(reportLayer);
        reportMarkers.set(r.id, marker);
      }
    }
    for (const o of official) {
      const meta = TYPES[o.utility];
      if (!meta || state.hiddenTypes.has(o.utility)) continue;
      const marker = L.marker([o.lat, o.lng], {
        icon: L.divIcon({
          className: "official-pin",
          html: `<span style="background:${meta.color}"></span>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
        zIndexOffset: 300,
      });
      marker.bindPopup(officialPopup(o), {
        className: "report-popup",
        closeButton: true,
        offset: [0, -2],
        maxWidth: 300,
      });
      marker.addTo(reportLayer);
      officialMarkers.set(o.id, marker);
    }
  }

  function sosPopup(o) {
    const wrap = makeEl("div", "popup");
    // Responders on the way, shown to the sender and to other users.
    const who = responderLine(o);
    wrap.append(makeEl("div", "popup-title sos-popup-title", "SOS · Someone needs help"));
    wrap.append(
      makeEl(
        "div",
        "popup-meta",
        o.mine
          ? `You sent this ${ago(o.createdAt)}`
          : `Sent ${ago(o.createdAt)} · ${o.distanceKm} km away`
      )
    );
    wrap.append(
      makeEl(
        "div",
        "popup-warn",
        o.mine
          ? "Your exact location is shown to other app users."
          : "Call local emergency services if you can help."
      )
    );

    let stateText;
    if (o.mine) {
      if (o.youHandled) {
        stateText = t("sos.youMarkedWaitingResponder");
      } else if (o.responderHandled) {
        stateText = t("sos.responderMarkedClose");
      } else {
        stateText = t("sos.pressConfirmSafe");
      }
    } else if (o.youHandled) {
      stateText = t("sos.youMarkedWaitingSender");
    } else if (o.senderHandled) {
      stateText = t("sos.senderMarkedClose");
    } else {
      stateText = t("sos.pressIfHelpReached");
    }
    wrap.append(makeEl("div", "popup-sos-state", stateText));
    if (who) wrap.append(makeEl("div", "popup-sos-responders", who));

    if (!o.mine && !o.youHandled) {
      const respBtn = makeEl(
        "button",
        o.youResponding ? "popup-sos-btn popup-sos-resp is-on" : "popup-sos-btn popup-sos-resp",
        o.youResponding ? "You are responding · Tap to cancel" : "I'm responding"
      );
      respBtn.type = "button";
      respBtn.addEventListener("click", () => toggleRespond(o.id, !o.youResponding));
      wrap.append(respBtn);
    }

    if (!o.mine) {
      const routeBtn = makeEl("button", "popup-sos-btn", "Route to this SOS");
      routeBtn.type = "button";
      routeBtn.addEventListener("click", () => {
        map.closePopup();
        routeToSosById(o.id);
      });
      wrap.append(routeBtn);
    }

    const btn = makeEl(
      "button",
      "popup-sos-btn",
      o.youHandled ? t("sos.waitingConfirm") : t("sos.handled")
    );
    btn.type = "button";
    btn.disabled = o.youHandled;
    if (!o.youHandled) btn.addEventListener("click", () => resolveSos(o.id));
    wrap.append(btn);
    return wrap;
  }

  function renderSosMarkers(sos) {
    sosLayer.clearLayers();
    sosMarkers.clear();
    for (const o of sos) {
      const marker = L.marker([o.lat, o.lng], {
        icon: L.divIcon({
          className: "sos-pin",
          html: "<span>SOS</span>",
          iconSize: [46, 46],
          iconAnchor: [23, 23],
        }),
        zIndexOffset: 1000,
      });
      marker.bindPopup(sosPopup(o), {
        className: "report-popup",
        closeButton: true,
        maxWidth: 290,
      });
      marker.addTo(sosLayer);
      sosMarkers.set(o.id, marker);
    }
  }

  function sosAddressText(o, enabled) {
    const key = `${o.id}:${o.lat},${o.lng}`;
    if (sosAddress.has(key)) return sosAddress.get(key);
    if (enabled && !sosAddressPending.has(key)) {
      sosAddressPending.add(key);
      fetch(`/api/reverse?lat=${o.lat}&lng=${o.lng}`, {
        headers: { accept: "application/json" },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data?.place) return;
          const text = [data.place.name, data.place.detail].filter(Boolean).join(", ");
          if (text) sosAddress.set(key, text);
        })
        .catch(() => {})
        .finally(() => {
          sosAddressPending.delete(key);
          if (state.summary) renderSosPanels(state.summary.sos);
        });
    }
    return "Finding street name…";
  }

  function sosDirectionsUrl(o) {
    return `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}`;
  }

  function copyText(text) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast(t("toast.copied")),
        () => toast(t("toast.copyFail"))
      );
    } else {
      toast(t("toast.copyUnavailable"));
    }
  }

  function showOnMap(marker) {
    if (!marker) return;
    showTab("map");
    map.invalidateSize();
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 15), { animate: true });
    marker.openPopup();
  }

  function renderSosPanels(sos) {
    checkNewSos(sos);
    const list = els.sosList;
    list.replaceChildren();
    const sorted = [...sos].sort((a, b) => a.distanceKm - b.distanceKm);
    const shown = sorted.slice(0, 3);
    els.sosAlert.hidden = shown.length === 0;
    if (!shown.length) return;

    shown.forEach((o, index) => {
      const item = makeEl("div", "sos-item");
      const top = makeEl("div", "sos-item-top");
      top.append(makeEl("span", "sos-badge", "SOS"));
      const who = o.mine
        ? "Your SOS"
        : `${o.distanceKm} km away · sent ${ago(o.createdAt)}`;
      top.append(makeEl("span", "sos-who", who));
      item.append(top);

      item.append(makeEl("div", "sos-address", sosAddressText(o, index < 3)));
      const whoLine = responderLine(o);
      if (whoLine) {
        item.append(
          makeEl(
            "div",
            o.responders > 0 || o.youResponding ? "sos-responders is-on" : "sos-responders",
            whoLine
          )
        );
      }
      const coords = `${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}`;
      const coordRow = makeEl("div", "sos-coords");
      coordRow.append(makeEl("span", "sos-coord-text", coords));
      const copyBtn = makeEl("button", "sos-mini-btn", "Copy");
      copyBtn.type = "button";
      copyBtn.addEventListener("click", () => copyText(coords));
      coordRow.append(copyBtn);
      item.append(coordRow);

      const actions = makeEl("div", "sos-item-actions");
      const showBtn = makeEl("button", "sos-mini-btn", t("alert.showOnMap"));
      showBtn.type = "button";
      showBtn.addEventListener("click", () => showOnMap(sosMarkers.get(o.id)));
      actions.append(showBtn);

      const dir = makeEl("a", "sos-mini-btn sos-mini-link", "Directions");
      dir.href = sosDirectionsUrl(o);
      dir.target = "_blank";
      dir.rel = "noopener";
      actions.append(dir);

      const call = makeEl("a", "sos-mini-btn sos-mini-call", t("sos.call911"));
      call.href = "tel:911";
      actions.append(call);

      if (!o.mine && !o.youHandled) {
        const resp = makeEl(
          "button",
          o.youResponding ? "sos-mini-btn sos-mini-resp is-on" : "sos-mini-btn sos-mini-resp",
          o.youResponding ? "You are responding · Cancel" : "I'm responding"
        );
        resp.type = "button";
        resp.addEventListener("click", () => toggleRespond(o.id, !o.youResponding));
        actions.append(resp);

        const done = makeEl("button", "sos-mini-btn", t("sos.handled"));
        done.type = "button";
        done.addEventListener("click", () => resolveSos(o.id));
        actions.append(done);
      } else if (!o.mine && o.youHandled) {
        actions.append(makeEl("span", "sos-wait", "Waiting for sender"));
      }
      item.append(actions);
      list.append(item);
    });

    if (sorted.length > shown.length) {
      list.append(
        makeEl(
          "div",
          "sos-more",
          `${sorted.length - shown.length} more on the map. Zoom out to see all SOS pins.`
        )
      );
    }
  }

  function renderOfficialAlerts(official) {
    const list = els.alertList;
    list.replaceChildren();
    const nearby = official.filter((o) => o.nearby !== false);
    els.alertsCount.textContent = nearby.length ? t("alerts.nearbyCount", { n: nearby.length }) : "";
    const shown = nearby.slice(0, 6);

    if (!shown.length) {
             list.append(makeEl("li", "alert-empty", t("alerts.none")));
      return;
    }

    for (const o of shown) {
      const meta = TYPES[o.utility];
      const li = makeEl("li", "alert-item");
      const head = makeEl("div", "alert-item-head");
      const dot = makeEl("span", "popup-dot");
      dot.style.background = meta?.color || "#57534e";
      head.append(dot, makeEl("span", "alert-title", o.title || "Official alert"));
      li.append(head);

      const where = o.area ? t("alert.yourArea") : t("alert.kmAway", { n: o.distanceKm });
      const when = o.createdAt ? ` · ${ago(o.createdAt)}` : "";
      li.append(makeEl("div", "alert-meta", `${o.source} · ${where}${when}`));

      const actions = makeEl("div", "alert-actions");
      const showBtn = makeEl("button", "alert-btn", t("alert.showOnMap"));
      showBtn.type = "button";
      showBtn.addEventListener("click", () => showOnMap(officialMarkers.get(o.id)));
      actions.append(showBtn);
      if (o.sourceUrl) {
        const link = makeEl("a", "alert-btn", t("alert.details"));
        link.href = o.sourceUrl;
        link.target = "_blank";
        link.rel = "noopener";
        actions.append(link);
      }
      li.append(actions);
      list.append(li);
    }

    if (nearby.length > shown.length) {
      list.append(
        makeEl("li", "alert-empty", t("alert.moreOnMap", { n: nearby.length - shown.length }))
      );
    }
  }

  // ---------- Place search ----------
  function makeSearchField(mode, input, list) {
    return { mode, input, list, timer: null, seq: 0, items: [], active: -1 };
  }
  const searchFields = {
    from: makeSearchField("from", els.fromInput, els.fromResults),
    to: makeSearchField("to", els.toInput, els.toResults),
  };

  function placeDisplay(item) {
    return item.detail ? `${item.name}, ${item.detail}` : item.name;
  }

  function closeSearch(field) {
    field.items = [];
    field.active = -1;
    field.list.hidden = true;
    field.list.replaceChildren();
    field.input.setAttribute("aria-expanded", "false");
  }

  function restoreSearchInput(mode) {
    const input = searchFields[mode].input;
    input.value = mode === "from" ? fromFieldText() : placeText(state.to);
  }

  function renderSearch(field, items, message) {
    const list = field.list;
    list.replaceChildren();
    field.items = items;
    field.active = -1;

    if (message) {
      list.append(makeEl("div", "search-empty", message));
    } else {
      items.forEach((item, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "search-item";
        btn.setAttribute("role", "option");
        btn.dataset.index = String(index);
        btn.append(makeEl("span", "search-item-name", item.name));
        if (item.detail) btn.append(makeEl("span", "search-item-detail", item.detail));
        list.append(btn);
      });
    }
    list.hidden = false;
    field.input.setAttribute("aria-expanded", "true");
  }

  function setActiveSearch(field, index) {
    field.active = index;
    for (const el of field.list.querySelectorAll(".search-item")) {
      el.classList.toggle("is-active", Number(el.dataset.index) === index);
    }
  }

  function chooseSearch(field, item) {
    if (!item) return;
    const label = placeDisplay(item);
    closeSearch(field);
    if (field.mode === "from") setFrom(item.lat, item.lng, false, label);
    else setTo(item.lat, item.lng, label);
    field.input.blur();
  }

  async function runSearch(field) {
    const query = field.input.value.trim();
    if (query.length < 2) return;
    const seq = ++field.seq;
    renderSearch(field, [], "Searching…");

    const params = new URLSearchParams({ q: query });
    if (state.located) {
      params.set("lat", String(state.lat));
      params.set("lng", String(state.lng));
    } else if (map.getZoom() >= 5) {
      const center = map.getCenter();
      params.set("lat", String(center.lat));
      params.set("lng", String(center.lng));
    }

    try {
      const res = await fetch(`/api/geocode?${params.toString()}`, {
        headers: { accept: "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (seq !== field.seq || document.activeElement !== field.input) return;
      if (!res.ok) {
        renderSearch(field, [], data.error || "Place search failed. Try again.");
        return;
      }
      const items = Array.isArray(data.results) ? data.results : [];
      if (items.length) renderSearch(field, items);
      else renderSearch(field, [], "No places found.");
    } catch (err) {
      if (seq !== field.seq || document.activeElement !== field.input) return;
      console.error(err);
      renderSearch(field, [], "Cannot reach the server. Try again.");
    }
  }

  function onSearchInput(field) {
    clearTimeout(field.timer);
    field.seq += 1;
    const query = field.input.value.trim();
    if (query.length < 2) {
      if (query.length) renderSearch(field, [], "Type at least 2 letters.");
      else closeSearch(field);
      return;
    }
    renderSearch(field, [], "Searching…");
    field.timer = setTimeout(() => runSearch(field), 280);
  }

  function onSearchKey(field, e) {
    if (e.key === "Escape") {
      clearTimeout(field.timer);
      field.seq += 1;
      closeSearch(field);
      restoreSearchInput(field.mode);
      field.input.blur();
      return;
    }
    if (field.list.hidden || !field.items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = field.items.length;
      const next =
        e.key === "ArrowDown"
          ? (field.active + 1) % n
          : field.active <= 0
            ? n - 1
            : field.active - 1;
      setActiveSearch(field, next);
    } else if (e.key === "Enter") {
      e.preventDefault();
      chooseSearch(field, field.items[field.active >= 0 ? field.active : 0]);
    }
  }

  for (const field of Object.values(searchFields)) {
    field.input.addEventListener("input", () => onSearchInput(field));
    field.input.addEventListener("keydown", (e) => onSearchKey(field, e));
    field.input.addEventListener("blur", () => {
      field.seq += 1;
      clearTimeout(field.timer);
      closeSearch(field);
      restoreSearchInput(field.mode);
    });
    field.list.addEventListener("mousedown", (e) => e.preventDefault());
    field.list.addEventListener("click", (e) => {
      const btn = e.target.closest(".search-item");
      if (!btn) return;
      const item = field.items[Number(btn.dataset.index)];
      if (item) chooseSearch(field, item);
    });
  }

  // ---------- Events ----------
  // Unlock speech output on the first tap or click. Some phones need this.
  window.addEventListener(
    "pointerdown",
    () => {
      unlockAudio();
      try {
        if (!("speechSynthesis" in window)) return;
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        window.speechSynthesis.speak(u);
      } catch {
        /* voice output is optional */
      }
    },
    { once: true }
  );
  els.locBtn.addEventListener("click", locate);
  els.mapLocBtn.addEventListener("click", locate);
  els.sosBtn.addEventListener("click", startSos);
  els.sosCopyBtn.addEventListener("click", () => {
    if (state.callMessage) copyText(state.callMessage);
  });
  els.sosSafeBtn.addEventListener("click", () => {
    const mine = state.summary && state.summary.sos.find((o) => o.mine);
    if (mine) resolveSos(mine.id);
  });
  els.driveBtn.addEventListener("click", openDriveSheet);
  els.driveClose.addEventListener("click", closeDriveSheet);
  els.driveMic.addEventListener("click", startListening);
  if (els.driveModeOpenBtn) els.driveModeOpenBtn.addEventListener("click", openDrivingMode);
  if (els.mapDriveBtn) els.mapDriveBtn.addEventListener("click", openDrivingMode);
  if (els.driveModeMic) els.driveModeMic.addEventListener("click", () => { startCmdListening(); });
  if (els.driveModeReport) els.driveModeReport.addEventListener("click", openDriveSheet);
  if (els.driveModeVoiceAlerts) els.driveModeVoiceAlerts.addEventListener("click", () => drivingMode.toggleVoice());
  if (els.driveModeStop) els.driveModeStop.addEventListener("click", closeDrivingMode);
  if (els.cmdRunBtn) els.cmdRunBtn.addEventListener("click", () => { runCommand(els.cmdInput.value); });
  if (els.cmdInput) els.cmdInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runCommand(els.cmdInput.value); } });
  if (els.cmdMicBtn) els.cmdMicBtn.addEventListener("click", startCmdListening);
  if (els.mapCmdBtn) els.mapCmdBtn.addEventListener("click", startCmdListening);
  els.driveTypes.addEventListener("click", (e) => {
    const btn = e.target.closest(".drive-type-btn");
    if (!btn) return;
    stopListening();
    sendQuick(btn.dataset.type);
  });
  els.changeBtn.addEventListener("click", startPicking);
  els.fromPickBtn.addEventListener("click", () => startRoutePick("from"));
  els.toPickBtn.addEventListener("click", () => startRoutePick("to"));
  els.fromMeBtn.addEventListener("click", useMyArea);
  els.routeBtn.addEventListener("click", findRoute);
  els.voiceBtn.addEventListener("click", () => {
    state.voiceOn = !state.voiceOn;
    syncRouteVoice();
  });
  els.lowSignalBtn.addEventListener("click", () => setLowSignal(!state.lowSignal));
  if (els.darkModeBtn) {
    els.darkModeBtn.addEventListener("click", () =>
      setDarkMode(!document.body.classList.contains("dark"))
    );
  }
  els.verdict.addEventListener("click", () => {
    if (els.verdict.classList.contains("verdict-sos")) showTab("sos");
    else showTab("reports");
  });
  els.verdict.style.cursor = "pointer";
  els.lowSignalRefresh.addEventListener("click", refreshNow);
  if (els.clearTileCacheBtn) {
    els.clearTileCacheBtn.addEventListener("click", clearTileCache);
    if (els.cacheAreaBtn) {
      els.cacheAreaBtn.addEventListener("click", () => {
        if (cacheAreaBusy) {
          cacheAreaCancelled = true;
          if (cacheAreaController) cacheAreaController.abort();
          return;
        }
        cacheAreaTiles();
      });
    }

  }
  if (els.batterySaverBtn) {
    els.batterySaverBtn.addEventListener("click", () => {
      state.batterySaver = !state.batterySaver;
      els.batterySaverBtn.setAttribute("aria-pressed", String(state.batterySaver));
             els.batterySaverBtn.textContent = `🔋 ${t("header.battery." + (state.batterySaver ? "on" : "off"))}`;
      scheduleRefresh();
    });
  }
  if (els.safeShareBtn) {
    els.safeShareBtn.addEventListener("click", () => {
      if (!state.located) {        toast(t("toast.setLocationFirstShort")); return; }
      const msg = `I'm safe. My location: https://maps.google.com/?q=${state.lat},${state.lng}`;
      copyText(msg);
      toast(t("toast.copiedPaste"));
    });
  }
  if (els.attachPhotoBtn) {
    els.attachPhotoBtn.addEventListener("click", () => {
      const reportId = state.photoReportId;
      if (!reportId) { toast(t("toast.reportFirst")); return; }
      const IR = (typeof window !== "undefined" ? window.ImageResize : null);
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.capture = "environment";
      input.onchange = async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        try {
          const dataUrl = await resizeImageToDataUrl(file, 640, 0.7, IR);
          const res = await fetch(`/api/reports/${reportId}/photo`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ clientId: state.clientId, photo: dataUrl }),
          });
          if (!res.ok) { const d = await res.json().catch(() => ({})); toast(d.error || "Could not attach photo."); return; }
          toast(t("toast.photoAttached"));
          await loadSummary();
        } catch (e) { console.error(e); toast(t("toast.photoFail")); }
      };
      input.click();
    });
  }
  els.mapLayerClose.addEventListener("click", closeLayer);
  for (const btn of document.querySelectorAll(".tab-btn")) {
    btn.addEventListener("click", () => showTab(btn.dataset.tab));
  }
  const mapBottomToggle = document.getElementById("mapBottomToggle");
  const mapBottomContent = document.getElementById("mapBottomContent");
  const mapBottom = document.getElementById("mapBottom");
  const mapWrapEl = document.getElementById("mapWrap");
  function measureBottomPanel() {
    if (!mapWrapEl || !mapBottom) return;
    const h = mapBottom.getBoundingClientRect().height;
    mapWrapEl.style.setProperty("--panel-h", Math.round(h) + "px");
  }
  // Measure the location button and float card so overlays clear them.
  function measureMapOverlays() {
    const locBtn = document.getElementById("mapLocBtn");
    if (locBtn) {
      const lr = locBtn.getBoundingClientRect();
      document.documentElement.style.setProperty("--map-loc-btn-w", Math.round(lr.width) + "px");
      document.documentElement.style.setProperty("--map-loc-btn-bottom", Math.round(lr.bottom) + "px");
    }
    const floatCard = document.getElementById("mapFloat");
    if (floatCard) {
      const fr = floatCard.getBoundingClientRect();
      document.documentElement.style.setProperty("--map-float-bottom-vp", Math.round(fr.bottom) + "px");
      if (mapWrapEl) {
        const mr = mapWrapEl.getBoundingClientRect();
        document.documentElement.style.setProperty("--map-float-bottom", Math.round(fr.bottom - mr.top) + "px");
      }
    }
  }
  let panelResizeObserver = null;
  function setBottomPanel(open) {
    if (!mapBottomToggle || !mapBottomContent) return;
    mapBottomContent.hidden = !open;
    mapBottomToggle.setAttribute("aria-expanded", String(open));
    mapBottomToggle.textContent = open ? "▼ Route & details" : "▲ Route & details";
    if (mapWrapEl) {
      mapWrapEl.classList.toggle("bottom-open", open);
      if (open) {
        requestAnimationFrame(() => { measureBottomPanel(); });
        setTimeout(measureBottomPanel, 60);
        if (!panelResizeObserver && typeof ResizeObserver !== "undefined" && mapBottom) {
          panelResizeObserver = new ResizeObserver(() => { if (mapWrapEl.classList.contains("bottom-open")) measureBottomPanel(); });
          panelResizeObserver.observe(mapBottom);
        }
      } else {
        mapWrapEl.style.removeProperty("--panel-h");
      }
    }
    if (typeof map !== "undefined" && map && map.invalidateSize) {
      setTimeout(() => map.invalidateSize(), 50);
    }
  }
  window.setBottomPanel = setBottomPanel;
  function syncBottomPanel() {
    if (!mapBottomToggle || !mapBottomContent) return;
    const mapTab = document.getElementById("tab-map");
    if (!mapTab || mapTab.hidden) return;
    const shouldOpen = Boolean(state.route || state.routeLoading || state.pickMode || state.from || state.to);
    setBottomPanel(shouldOpen);
  }
  window.syncBottomPanel = syncBottomPanel;
  renderMyReports();
  function renderTrustedContacts() {
    const TC = window.TrustedContacts;
    if (!TC || !els.trustedList) return;
    els.trustedList.replaceChildren();
    const list = TC.load();
    list.forEach((c, i) => {
      const li = document.createElement("li");
      li.className = "trusted-item";
      const span = document.createElement("span");
      span.textContent = `${c.name} · ${c.phone}`;
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "mini-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => {
        if (els.trustedName) els.trustedName.value = c.name;
        if (els.trustedPhone) els.trustedPhone.value = c.phone;
        if (els.trustedForm) els.trustedForm.dataset.editing = String(i);
        const submitBtn = els.trustedForm?.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.textContent = "Save";
      });
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mini-btn";
      btn.textContent = "Remove";
      btn.addEventListener("click", () => { TC.remove(i); renderTrustedContacts(); });
      li.append(span, editBtn, btn);
      els.trustedList.append(li);
    });
  }
  renderTrustedContacts();
  if (els.trustedForm) {
    els.trustedForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const TC = window.TrustedContacts;
      if (!TC) return;
      const name = els.trustedName?.value?.trim() || "";
      const phone = els.trustedPhone?.value?.trim() || "";
      const editing = els.trustedForm?.dataset.editing;
      let res;
      if (editing) {
        res = TC.edit(Number(editing), { name, phone });
      } else {
        res = TC.add({ name, phone });
      }
      if (!res.ok) { toast("Enter a name and phone number."); return; }
      if (els.trustedName) els.trustedName.value = "";
      if (els.trustedPhone) els.trustedPhone.value = "";
      if (els.trustedForm) delete els.trustedForm.dataset.editing;
      const submitBtn = els.trustedForm?.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.textContent = "Add";
      renderTrustedContacts();
      toast(editing ? "Contact updated." : "Contact added.");
    });
  }

  // Encrypted backup of trusted contacts.
  async function deriveKey(passphrase, salt) {
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }
  async function exportTrustedEncrypted() {
    const TC = window.TrustedContacts;
    if (!TC) return;
    const pass = prompt("Passphrase to encrypt your contacts:");
    if (!pass) return;
    const data = JSON.stringify(TC.load());
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(pass, salt);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(data));
    const blob = new Blob([salt, iv, new Uint8Array(ct)], { type: "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "trusted-contacts.enc";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Encrypted backup downloaded.");
  }
  async function importTrustedEncrypted() {
    const TC = window.TrustedContacts;
    if (!TC) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "*/*";
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const pass = prompt("Passphrase to decrypt the backup:");
      if (!pass) return;
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        const salt = buf.slice(0, 16);
        const iv = buf.slice(16, 28);
        const ct = buf.slice(28);
        const key = await deriveKey(pass, salt);
        const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
        const contacts = JSON.parse(new TextDecoder().decode(pt));
        if (!Array.isArray(contacts)) throw new Error("bad data");
        // Replace stored contacts.
        try { localStorage.setItem("local-danger-trusted-contacts", JSON.stringify(contacts)); } catch {}
        renderTrustedContacts();
        toast("Contacts imported.");
      } catch (e) {
        console.error(e);
        toast("Could not decrypt or read the file.");
      }
    };
    input.click();
  }
  if (els.trustedExportBtn) els.trustedExportBtn.addEventListener("click", exportTrustedEncrypted);
  if (els.trustedImportBtn) els.trustedImportBtn.addEventListener("click", importTrustedEncrypted);
  const mapFloatToggle = document.getElementById("mapFloatToggle");
  const mapFloatBody = document.getElementById("mapFloatBody");
  const mapFloat = document.getElementById("mapFloat");
  if (mapFloatToggle && mapFloatBody) {
    let collapsed;
    try {
      const stored = localStorage.getItem("floatCollapsed");
      if (stored === "1" || stored === "0") collapsed = stored === "1";
    } catch {}
    if (collapsed === undefined && window.innerWidth < 640) collapsed = true;
    if (collapsed === undefined) collapsed = false;
    if (collapsed) {
      mapFloatBody.hidden = true;
      mapFloatToggle.setAttribute("aria-expanded", "false");
      mapFloatToggle.textContent = "▸";
      if (mapFloat) mapFloat.classList.add("collapsed");
    }
    mapFloatToggle.addEventListener("click", () => {
      const open = mapFloatBody.hidden;
      mapFloatBody.hidden = !open;
      mapFloatToggle.setAttribute("aria-expanded", String(open));
      mapFloatToggle.textContent = open ? "▾" : "▸";
      if (mapFloat) mapFloat.classList.toggle("collapsed", !open);
      try {
        localStorage.setItem("floatCollapsed", open ? "0" : "1");
      } catch {}
      requestAnimationFrame(measureMapOverlays);
      setTimeout(measureMapOverlays, 60);
    });
  }
  if (mapBottomToggle && mapBottomContent) {
    mapBottomToggle.addEventListener("click", () => {
      setBottomPanel(mapBottomContent.hidden);
    });
  }
  const mapCleanBtn = document.getElementById("mapCleanBtn");
  if (mapCleanBtn && mapWrapEl) {
    mapCleanBtn.addEventListener("click", () => {
      const clean = !mapWrapEl.classList.contains("is-clean");
      mapWrapEl.classList.toggle("is-clean", clean);
      mapCleanBtn.textContent = clean ? "Show UI" : "Hide UI";
      try { localStorage.setItem("mapClean", clean ? "1" : "0"); } catch {}
    });
    try {
      if (localStorage.getItem("mapClean") === "1") {
        mapWrapEl.classList.add("is-clean");
        mapCleanBtn.textContent = "Show UI";
      }
    } catch {}
  }

  els.cards.addEventListener("click", (e) => {
    const btn = e.target.closest(".report-btn");
    if (btn) submitReport(btn.dataset.utility);
  });

  // Check faster while an SOS is active so responders see new alerts soon.
  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    const sosActive = Boolean(state.summary?.sos?.length);
    const base = sosActive ? 15000 : REFRESH_MS;
    const delay = state.batterySaver ? base * 4 : base;
    refreshTimer = setTimeout(async () => {
      if (state.located && !state.lowSignal && navigator.onLine !== false) {
        await loadSummary();
      }
      scheduleRefresh();
    }, delay);
  }
  scheduleRefresh();

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.located) loadSummary();
    updateStaleBar();
  });
  function reportClientError(message, stack) {
    try {
      fetch("/api/client-error", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: String(message || "").slice(0, 500), stack: String(stack || "").slice(0, 2000) }),
      }).catch(() => {});
    } catch (e) {}
  }
  window.addEventListener("error", (e) => reportClientError(e.message, e.error && e.error.stack));
  window.addEventListener("unhandledrejection", (e) => reportClientError(e.reason && e.reason.message, e.reason && e.reason.stack));
  window.addEventListener("offline", () => {
    state.netOk = false;
    updateStaleBar();
    autoLowSignalCheck();
  });
  window.addEventListener("online", () => {
    state.netOk = true;
    updateStaleBar();
    autoLowSignalCheck();
    if (!state.lowSignal && state.located) loadSummary();
    drainReportQueue();
  });
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn && typeof conn.addEventListener === "function") {
    conn.addEventListener("change", autoLowSignalCheck);
  }
  setInterval(() => {
    autoLowSignalCheck();
    updateStaleBar();
  }, 15000);
  // Initial check on load.
  autoLowSignalCheck();

  const sharedParams = new URLSearchParams(window.location.search || "");
  const sharedLat = Number(sharedParams.get("lat"));
  const sharedLng = Number(sharedParams.get("lng"));
  const sharedFocus = sharedParams.get("focus");

  const storedDark = readDarkMode();
  if (storedDark === null) {
    const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    setDarkMode(Boolean(mq && mq.matches), false);
    if (mq && typeof mq.addEventListener === "function") {
      mq.addEventListener("change", (e) => {
        if (readDarkMode() === null) setDarkMode(Boolean(e.matches), false);
      });
    }
  } else {
    setDarkMode(storedDark, false);
  }
  restoreCachedState();
  if (Number.isFinite(sharedLat) && Number.isFinite(sharedLng)) {
    state.lat = sharedLat;
    state.lng = sharedLng;
    state.located = true;
    state.summary = null;
    state.summarySavedAt = null;
    if (!state.from) state.from = { lat: sharedLat, lng: sharedLng, isMe: true };
    setYouMarker(sharedLat, sharedLng);
    els.locText.textContent = t("map.yourArea");
    els.locSub.textContent = `${sharedLat.toFixed(3)}, ${sharedLng.toFixed(3)} · shared link`;
    els.locBtn.textContent = "Update location";
    els.locBtn.disabled = false;
    syncMapLocBtn();
    els.changeBtn.hidden = false;
    map.setView([sharedLat, sharedLng], 14, { animate: false });
    if (sharedFocus && sharedFocus.indexOf(":") > 0) {
      state.pendingFocus = {
        kind: sharedFocus.slice(0, sharedFocus.indexOf(":")),
        id: sharedFocus.slice(sharedFocus.indexOf(":") + 1),
      };
    }
  }
  syncLowSignalUI();
  map.on("moveend zoomend", saveMapView);

  buildMapFilter();
  buildLayerFilter();
  buildDriveTypes();
  refreshMapHint();
  updatePickButtons();
  syncMapLocBtn();
  syncRouteUI({ keepView: true });
  requestAnimationFrame(() => { measureMapOverlays(); });
  setTimeout(measureMapOverlays, 100);
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      requestAnimationFrame(measureMapOverlays);
    }, 150);
  });

  if (state.located && (state.pendingFocus || (!state.lowSignal && navigator.onLine !== false))) loadSummary(state.pendingFocus ? { force: true } : undefined);
  if (state.route && state.from && state.to) scheduleRouteRefresh();
})();
