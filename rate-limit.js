export function validClientId(v) {
  return typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);
}

export function clientKey(req, server) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return "ip:" + forwarded.split(",")[0].trim();
  const info = server?.requestIP?.(req);
  if (info?.address) return "ip:" + info.address;
  if (info?.port) return "conn:" + info.port;
  const cid = req.headers.get("x-client-id") || new URL(req.url).searchParams.get("clientId");
  if (validClientId(cid)) return "client:" + cid;
  return "anon:" + Math.random().toString(36).slice(2);
}

export function createRateLimiter(limit = 120, windowMs = 60000) {
  const buckets = new Map();
  return function rateLimit(req, server) {
    const key = clientKey(req, server);
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) return false;
    recent.push(now);
    buckets.set(key, recent);
    return true;
  };
}