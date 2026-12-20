// Trusted contacts for SOS. Stored locally on this device only.
(function (root) {
  "use strict";

  const STORAGE_KEY = "local-danger-trusted-contacts";

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(isValid) : [];
    } catch {
      return [];
    }
  }

  function save(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.filter(isValid)));
      return true;
    } catch {
      return false;
    }
  }

  function isValid(c) {
    return (
      c &&
      typeof c === "object" &&
      typeof c.name === "string" &&
      c.name.trim().length > 0 &&
      typeof c.phone === "string" &&
      c.phone.trim().length > 0
    );
  }

  function add(contact) {
    const list = load();
    if (!isValid(contact)) return { ok: false, error: "invalid" };
    const entry = { name: contact.name.trim(), phone: contact.phone.trim() };
    list.push(entry);
    const ok = save(list);
    return { ok, list: ok ? list : load() };
  }

  function remove(index) {
    const list = load();
    if (index < 0 || index >= list.length) return { ok: false, error: "range" };
    list.splice(index, 1);
    const ok = save(list);
    return { ok, list: ok ? list : load() };
  }

  function edit(index, contact) {
    const list = load();
    if (index < 0 || index >= list.length) return { ok: false, error: "range" };
    if (!isValid(contact)) return { ok: false, error: "invalid" };
    list[index] = { name: contact.name.trim(), phone: contact.phone.trim() };
    const ok = save(list);
    return { ok, list: ok ? list : load() };
  }

  function smsUrl(contact, message) {
    const phone = String(contact?.phone || "").replace(/[^\d+]/g, "");
    return `sms:${phone}?body=${encodeURIComponent(message || "")}`;
  }

  function buildSosMessage(lat, lng) {
    return `SOS: I need help. My location: ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)} https://maps.google.com/?q=${lat},${lng}`;
  }

  const api = { STORAGE_KEY, load, save, isValid, add, remove, edit, smsUrl, buildSosMessage };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.TrustedContacts = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null));