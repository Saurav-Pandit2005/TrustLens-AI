import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

/** Call the Python ML service. Uses Node's built-in fetch (Node 18+). */
async function request(path, { method = "GET", body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.mlTimeoutMs);

  try {
    const res = await fetch(`${env.mlServiceUrl}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = typeof data?.detail === "string" ? data.detail : `ML service error (${res.status})`;
      throw new ApiError(502, msg);
    }
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === "AbortError") throw new ApiError(504, "ML service timed out");
    throw new ApiError(503, `ML service is unreachable at ${env.mlServiceUrl}. Is it running?`);
  } finally {
    clearTimeout(timer);
  }
}

export const analyzeTransaction = (payload) => request("/analyze", { method: "POST", body: payload });
export const mlHealth = () => request("/health");
