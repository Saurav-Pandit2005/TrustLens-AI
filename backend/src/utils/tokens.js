import crypto from "node:crypto";

export const sha256 = (value) => crypto.createHash("sha256").update(String(value)).digest("hex");

/** Constant-time comparison of two hex digests. */
export function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** URL-safe random token (returned to the user once; only its hash is stored). */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("hex");

/** 6-digit numeric one-time code, uniformly distributed. */
export const randomOtp = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
