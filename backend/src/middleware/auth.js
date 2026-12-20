import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { Session } from "../models/Session.js";
import { ApiError, asyncHandler } from "../utils/ApiError.js";

const TOUCH_EVERY_MS = 30_000;

/**
 * Create a Session row and a JWT bound to it. Revoking the row later ends the login
 * immediately (sign out, password change, "sign out other devices", idle timeout).
 */
export async function issueSession(user, req) {
  const sid = new mongoose.Types.ObjectId();
  const token = jwt.sign({ sub: String(user._id), sid: String(sid), email: user.email, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
  const { exp } = jwt.decode(token);
  const session = await Session.create({
    _id: sid,
    user: user._id,
    user_agent: String(req.get("User-Agent") || "").slice(0, 400),
    ip_address: req.ip || "",
    expires_at: new Date(exp * 1000),
  });
  return { token, session };
}

/** Short-lived token proving the password step passed; only valid for the OTP endpoints. */
export const signChallenge = (user) =>
  jwt.sign({ sub: String(user._id), purpose: "otp" }, env.jwtSecret, { expiresIn: `${env.otpTtlMin}m` });

export function verifyChallenge(token) {
  try {
    const payload = jwt.verify(String(token || ""), env.jwtSecret);
    if (payload.purpose !== "otp") throw new Error("wrong purpose");
    return payload;
  } catch {
    throw new ApiError(401, "Your verification request expired. Please sign in again.");
  }
}

/** Requires `Authorization: Bearer <jwt>`; sets req.user, req.auth (token payload) and req.session. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) throw new ApiError(401, "Authentication required");

  let payload;
  try {
    payload = jwt.verify(header.slice(7).trim(), env.jwtSecret);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }
  if (!payload.sid || payload.purpose) throw new ApiError(401, "Please sign in again");

  const session = await Session.findById(payload.sid);
  if (!session || session.revoked_at || session.expires_at <= new Date()) {
    throw new ApiError(401, "Your session has ended. Please sign in again.");
  }

  const user = await User.findById(payload.sub);
  if (!user || String(session.user) !== String(user._id)) throw new ApiError(401, "User not found");

  const now = Date.now();
  const idleMs = env.idleTimeoutMin * 60_000;
  if (user.settings?.session_timeout && now - session.last_seen_at.getTime() > idleMs) {
    session.revoked_at = new Date();
    await session.save();
    throw new ApiError(401, `Signed out after ${env.idleTimeoutMin} minutes of inactivity`);
  }

  // Background polling (e.g. the alerts bell) must not keep an idle session alive.
  const isBackground = req.get("X-Background") === "1";
  if (!isBackground && now - session.last_seen_at.getTime() > TOUCH_EVERY_MS) {
    session.last_seen_at = new Date(now);
    await session.save();
  }

  req.user = user;
  req.auth = payload;
  req.session = session;
  next();
});
