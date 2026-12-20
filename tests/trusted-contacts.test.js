import { test, expect } from "bun:test";
import { load, save, isValid, add, remove, smsUrl, buildSosMessage, STORAGE_KEY } from "../public/trusted-contacts.js";

function makeStorage() {
  const store = {};
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { for (const k in store) delete store[k]; },
  };
}

test("trusted contacts add/load/remove", () => {
  globalThis.localStorage = makeStorage();
  expect(load()).toEqual([]);
  const r1 = add({ name: "Mom", phone: "09171234567" });
  expect(r1.ok).toBe(true);
  expect(load()).toHaveLength(1);
  expect(load()[0].name).toBe("Mom");
  const r2 = add({ name: "", phone: "123" });
  expect(r2.ok).toBe(false);
  const r3 = remove(0);
  expect(r3.ok).toBe(true);
  expect(load()).toHaveLength(0);
  expect(remove(5).ok).toBe(false);
});

test("trusted contacts smsUrl and buildSosMessage", () => {
  globalThis.localStorage = makeStorage();
  const c = { name: "Mom", phone: "0917 123 4567" };
  const url = smsUrl(c, "help");
  expect(url).toContain("sms:");
  expect(url).toContain("09171234567");
  expect(url).toContain("body=");
  const msg = buildSosMessage(14.5, 121.0);
  expect(msg).toContain("14.50000");
  expect(msg).toContain("maps.google.com");
});