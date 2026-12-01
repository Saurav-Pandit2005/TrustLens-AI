import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { ApiError, asyncHandler } from "../utils/ApiError.js";

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), email: user.email, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

/** Requires `Authorization: Bearer <jwt>`; sets req.user (Mongoose doc) and req.auth (token payload). */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) throw new ApiError(401, "Authentication required");

  let payload;
  try {
    payload = jwt.verify(header.slice(7).trim(), env.jwtSecret);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, "User not found");

  req.user = user;
  req.auth = payload;
  next();
});
