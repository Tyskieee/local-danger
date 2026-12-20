import { test, expect } from "bun:test";
import { clientKey, createRateLimiter, validClientId } from "../rate-limit.js";

function mockReq(url, headers = {}) {
  return {
    url,
    headers: {
      get(name) {
        return Object.prototype.hasOwnProperty.call(headers, name) ? headers[name] : null;
      },
    },
  };
}

test("clientKey prefers forwarded IP", () => {
  const req = mockReq("http://localhost/", { "x-forwarded-for": "1.2.3.4, 5.6.7.8" });
  expect(clientKey(req, null)).toBe("ip:1.2.3.4");
});

test("clientKey uses requestIP address when available", () => {
  const req = mockReq("http://localhost/");
  const server = { requestIP: () => ({ address: "10.0.0.1", port: 1234 }) };
  expect(clientKey(req, server)).toBe("ip:10.0.0.1");
});

test("clientKey falls back to clientId when requestIP is unavailable", () => {
  const req = mockReq("http://localhost/?clientId=abc12345", { "x-client-id": "zzz99999" });
  const server = { requestIP: () => null };
  expect(clientKey(req, server)).toBe("client:zzz99999");
});

test("clientKey uses query clientId when no header", () => {
  const req = mockReq("http://localhost/?clientId=abc12345");
  const server = { requestIP: () => undefined };
  expect(clientKey(req, server)).toBe("client:abc12345");
});

test("clientKey uses connection port when address missing", () => {
  const req = mockReq("http://localhost/");
  const server = { requestIP: () => ({ port: 4321 }) };
  expect(clientKey(req, server)).toBe("conn:4321");
});

test("clientKey does not collapse to a shared key when requestIP is unavailable", () => {
  const req = mockReq("http://localhost/");
  const key = clientKey(req, { requestIP: () => null });
  expect(key.startsWith("anon:")).toBe(true);
});

test("different clientIds produce different keys", () => {
  const a = mockReq("http://localhost/?clientId=aaaaaaaa", {});
  const b = mockReq("http://localhost/?clientId=bbbbbbbb", {});
  const server = { requestIP: () => null };
  expect(clientKey(a, server)).not.toBe(clientKey(b, server));
});

test("rate limiter blocks after limit for same key", () => {
  const rl = createRateLimiter(2, 60000);
  const req = mockReq("http://localhost/?clientId=abc12345");
  const server = { requestIP: () => null };
  expect(rl(req, server)).toBe(true);
  expect(rl(req, server)).toBe(true);
  expect(rl(req, server)).toBe(false);
});

test("rate limiter tracks different keys independently", () => {
  const rl = createRateLimiter(1, 60000);
  const server = { requestIP: () => null };
  const a = mockReq("http://localhost/?clientId=aaaaaaaa");
  const b = mockReq("http://localhost/?clientId=bbbbbbbb");
  expect(rl(a, server)).toBe(true);
  expect(rl(a, server)).toBe(false);
  expect(rl(b, server)).toBe(true);
});

test("validClientId validates format", () => {
  expect(validClientId("abc12345")).toBe(true);
  expect(validClientId("short")).toBe(false);
  expect(validClientId(null)).toBe(false);
});