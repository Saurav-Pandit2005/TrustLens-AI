import { ApiError } from "../utils/ApiError.js";

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ detail: err.detail });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ detail: "Request body is not valid JSON" });
  }
  if (err?.name === "ValidationError") {
    return res.status(422).json({ detail: Object.values(err.errors).map((e) => e.message).join("; ") });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ detail: "Duplicate value: this record already exists" });
  }
  console.error("[error]", err);
  res.status(500).json({ detail: "Internal server error" });
}
