import { ApiError } from "../utils/ApiError.js";

/**
 * Tiny in-memory fixed-window limiter (no extra dependency). Good enough for a single
 * Node process; put a shared store (e.g. Redis) behind it if you ever scale out.
 */
export function rateLimit({ windowMs, max, message, key = (req) => req.ip }) {
  const hits = new Map();

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, Math.max(windowMs, 60_000));
  sweep.unref();

  return (req, res, next) => {
    if (process.env.NODE_ENV === "test" && !process.env.RATE_LIMIT_IN_TEST) return next();
    const k = key(req);
    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return next(new ApiError(429, message || "Too many attempts. Please try again later."));
    }
    next();
  };
}
