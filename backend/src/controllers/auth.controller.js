import bcrypt from "bcryptjs";
import { User, SETTING_KEYS } from "../models/User.js";
import { signToken } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/ApiError.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Same shape the React app already expects (access_token, user_id, email, role + name). */
const authResponse = (user) => ({
  access_token: signToken(user),
  token_type: "bearer",
  user_id: String(user._id),
  email: user.email,
  role: user.role,
  full_name: user.full_name,
});

export const register = asyncHandler(async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  const fullName = String(req.body?.full_name ?? "").trim();

  if (!email || !password) throw new ApiError(422, "Email and password are required");
  if (!EMAIL_RE.test(email)) throw new ApiError(422, "Enter a valid email address");
  if (password.length < 8) throw new ApiError(422, "Password must be at least 8 characters");
  if (await User.exists({ email })) throw new ApiError(409, "An account with this email already exists");

  const user = await User.create({
    email,
    full_name: fullName,
    password_hash: await bcrypt.hash(password, 12),
  });

  res.status(201).json(authResponse(user));
});

export const login = asyncHandler(async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");

  const user = await User.findOne({ email }).select("+password_hash");
  // Same message for unknown email and wrong password (no account enumeration).
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new ApiError(401, "Invalid email or password");
  }

  res.json(authResponse(user));
});

export const me = (req, res) => res.json(req.user.toJSON());

export const getSettings = (req, res) => res.json(pickSettings(req.user));

export const updateSettings = asyncHandler(async (req, res) => {
  const update = req.body ?? {};
  for (const [key, value] of Object.entries(update)) {
    if (!SETTING_KEYS.includes(key)) throw new ApiError(400, `Unknown setting: ${key}`);
    if (typeof value !== "boolean") throw new ApiError(422, `${key} must be a boolean`);
    req.user.settings[key] = value;
  }
  await req.user.save();
  res.json(pickSettings(req.user));
});

/** The "session" is the current JWT - no sessions collection is needed. */
export const sessions = (req, res) => {
  res.json({
    items: [
      {
        id: "current",
        user_id: String(req.user._id),
        email: req.user.email,
        role: req.user.role,
        device: "Current browser",
        user_agent: req.get("User-Agent") || "Current browser session",
        ip_address: req.ip,
        issued_at: req.auth.iat ? new Date(req.auth.iat * 1000).toISOString() : null,
        is_current: true,
      },
    ],
    total: 1,
  });
};

const pickSettings = (user) =>
  Object.fromEntries(SETTING_KEYS.map((k) => [k, user.settings?.[k]]));
