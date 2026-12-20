import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { User, SETTING_KEYS } from "../models/User.js";
import { Session } from "../models/Session.js";
import { issueSession, signChallenge, verifyChallenge } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/ApiError.js";
import { assertStrongPassword } from "../utils/password.js";
import { randomOtp, randomToken, safeEqualHex, sha256 } from "../utils/tokens.js";
import { describeDevice } from "../utils/device.js";
import { mailMode, renderMail, sendMail } from "../services/mailer.js";
import { sendDigest, trackLogin } from "../services/notify.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+[1-9]\d{7,14}$/; // E.164, e.g. +919876543210
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_MIN_MS = 30_000;

const normEmail = (v) => String(v ?? "").trim().toLowerCase();

/* ------------------------------ helpers ------------------------------ */

const authResponse = (user, token) => ({
  access_token: token,
  token_type: "bearer",
  user_id: String(user._id),
  email: user.email,
  role: user.role,
  full_name: user.full_name,
  job_title: user.job_title,
  team: user.team,
  phone: user.phone,
  avatar: user.avatar,
  created_at: user.created_at,
  settings: pickSettings(user),
});

const pickSettings = (user) => Object.fromEntries(SETTING_KEYS.map((k) => [k, Boolean(user.settings?.[k])]));

/** What this server can actually deliver. The Profile page uses it to explain each control honestly. */
const deliveryMeta = () => ({
  email_delivery: mailMode(), // "smtp" | "console"
  auto_block_threshold: env.autoBlockThreshold,
  idle_timeout_minutes: env.idleTimeoutMin,
  otp_ttl_minutes: env.otpTtlMin,
});

async function startSessionResponse(user, req, res, status = 200) {
  await trackLogin(user, req);
  const { token } = await issueSession(user, req);
  res.status(status).json(authResponse(user, token));
}

/** Create + email a one-time code for the second sign-in step. */
async function sendLoginOtp(user) {
  const code = randomOtp();
  user.otp_hash = sha256(`${user._id}:${code}`);
  user.otp_expires = new Date(Date.now() + env.otpTtlMin * 60_000);
  user.otp_attempts = 0;
  user.otp_sent_at = new Date();
  await user.save();

  const lines = [
    `Your TrustLens sign-in code is ${code}.`,
    `It expires in ${env.otpTtlMin} minutes. Never share this code with anyone.`,
  ];
  const mail = await sendMail({
    to: user.email,
    subject: `[TrustLens] Your sign-in code: ${code}`,
    text: lines.join("\n"),
    html: renderMail({ heading: "Your sign-in code", lines: [`Your code is:`, code, lines[1]] }),
  });
  if (!mail.ok) throw new ApiError(502, "We could not email your sign-in code. Please try again shortly.");
  return { code, mail };
}

/* ------------------------------ register ----------------------------- */

export const register = asyncHandler(async (req, res) => {
  const email = normEmail(req.body?.email);
  const password = String(req.body?.password ?? "");
  const fullName = String(req.body?.full_name ?? "").trim().slice(0, 80);

  if (!email || !password) throw new ApiError(422, "Email and password are required");
  if (!EMAIL_RE.test(email)) throw new ApiError(422, "Enter a valid email address");
  assertStrongPassword(password);
  if (await User.exists({ email })) throw new ApiError(409, "An account with this email already exists");

  const user = await User.create({
    email,
    full_name: fullName,
    password_hash: await bcrypt.hash(password, 12),
    password_changed_at: new Date(),
  });
  const withKnown = await User.findById(user._id).select("+known_logins");
  await startSessionResponse(withKnown, req, res, 201);
});

/* ------------------------------- login ------------------------------- */

export const login = asyncHandler(async (req, res) => {
  const email = normEmail(req.body?.email);
  const password = String(req.body?.password ?? "");
  if (!email || !password) throw new ApiError(422, "Email and password are required");

  const user = await User.findOne({ email }).select(
    "+password_hash +known_logins +otp_hash +otp_expires +otp_attempts +otp_sent_at"
  );
  // Same message for unknown email and wrong password (no account enumeration).
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (user.settings?.two_factor) {
    const { code } = await sendLoginOtp(user);
    return res.json({
      requires_otp: true,
      challenge_token: signChallenge(user),
      email_hint: maskEmail(user.email),
      expires_in_minutes: env.otpTtlMin,
      delivery: mailMode(),
      ...(env.exposeDevCodes ? { dev_code: code } : {}),
    });
  }

  await startSessionResponse(user, req, res);
});

const maskEmail = (email) => {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}${"•".repeat(Math.max(1, name.length - 2))}@${domain}`;
};

export const verifyOtp = asyncHandler(async (req, res) => {
  const { sub } = verifyChallenge(req.body?.challenge_token);
  const code = String(req.body?.code ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) throw new ApiError(422, "Enter the 6-digit code");

  const user = await User.findById(sub).select("+known_logins +otp_hash +otp_expires +otp_attempts +otp_sent_at");
  if (!user || !user.otp_hash || !user.otp_expires || user.otp_expires <= new Date()) {
    throw new ApiError(401, "That code has expired. Request a new one.");
  }
  if ((user.otp_attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    throw new ApiError(429, "Too many incorrect codes. Request a new code.");
  }

  if (!safeEqualHex(user.otp_hash, sha256(`${user._id}:${code}`))) {
    user.otp_attempts = (user.otp_attempts ?? 0) + 1;
    await user.save();
    throw new ApiError(401, "Incorrect code. Please try again.");
  }

  user.otp_hash = undefined;
  user.otp_expires = undefined;
  user.otp_attempts = 0;
  await startSessionResponse(user, req, res);
});

export const resendOtp = asyncHandler(async (req, res) => {
  const { sub } = verifyChallenge(req.body?.challenge_token);
  const user = await User.findById(sub).select("+otp_hash +otp_expires +otp_attempts +otp_sent_at");
  if (!user || !user.settings?.two_factor) throw new ApiError(401, "Please sign in again.");

  if (user.otp_sent_at && Date.now() - user.otp_sent_at.getTime() < OTP_RESEND_MIN_MS) {
    throw new ApiError(429, "Please wait a few seconds before requesting another code.");
  }
  const { code } = await sendLoginOtp(user);
  res.json({
    sent: true,
    email_hint: maskEmail(user.email),
    expires_in_minutes: env.otpTtlMin,
    delivery: mailMode(),
    ...(env.exposeDevCodes ? { dev_code: code } : {}),
  });
});

/* --------------------------- forgot / reset -------------------------- */

const FORGOT_MESSAGE = "If an account exists for that email, a password reset link has been sent.";

export const forgotPassword = asyncHandler(async (req, res) => {
  const email = normEmail(req.body?.email);
  if (!EMAIL_RE.test(email)) throw new ApiError(422, "Enter a valid email address");

  const user = await User.findOne({ email });
  const body = { message: FORGOT_MESSAGE, delivery: mailMode(), expires_in_minutes: env.resetTokenTtlMin };

  if (!user) return res.json(body); // identical response → no account enumeration

  const token = randomToken();
  user.password_reset_hash = sha256(token);
  user.password_reset_expires = new Date(Date.now() + env.resetTokenTtlMin * 60_000);
  await user.save();

  const link = `${env.appUrl}/#/reset-password?token=${token}&email=${encodeURIComponent(email)}`;
  const lines = [
    `We received a request to reset the password for ${email}.`,
    `This link works for ${env.resetTokenTtlMin} minutes and can be used once.`,
  ];
  const mail = await sendMail({
    to: email,
    subject: "[TrustLens] Reset your password",
    text: `${lines.join("\n")}\n\nReset link: ${link}`,
    html: renderMail({
      heading: "Reset your password",
      lines,
      cta: { label: "Choose a new password", url: link },
      footer: "If you didn't ask for this, you can safely ignore this email — your password won't change.",
    }),
  });
  if (!mail.ok) throw new ApiError(502, "We could not send the reset email. Please try again shortly.");

  res.json({ ...body, ...(env.exposeDevCodes ? { dev_reset_link: link } : {}) });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const email = normEmail(req.body?.email);
  const token = String(req.body?.token ?? "");
  const password = String(req.body?.password ?? "");
  if (!email || !token) throw new ApiError(422, "This reset link is incomplete. Request a new one.");
  assertStrongPassword(password);

  const user = await User.findOne({ email }).select("+password_hash +password_reset_hash +password_reset_expires");
  const valid =
    user?.password_reset_hash &&
    user.password_reset_expires > new Date() &&
    safeEqualHex(user.password_reset_hash, sha256(token));
  if (!valid) throw new ApiError(400, "This reset link is invalid or has expired. Request a new one.");

  user.password_hash = await bcrypt.hash(password, 12);
  user.password_changed_at = new Date();
  user.password_reset_hash = undefined;
  user.password_reset_expires = undefined;
  await user.save();

  // Anyone signed in with the old password is signed out.
  await Session.updateMany({ user: user._id, revoked_at: null }, { revoked_at: new Date() });

  sendMail({
    to: user.email,
    subject: "[TrustLens] Your password was changed",
    text: "Your TrustLens password was just changed. If this wasn't you, reset it again immediately.",
    html: renderMail({
      heading: "Password changed",
      lines: ["Your TrustLens password was just changed.", "If this wasn't you, reset it again immediately."],
    }),
  }).catch(() => {});

  res.json({ message: "Password updated. You can now sign in with your new password." });
});

/* -------------------------- account (signed in) ----------------------- */

export const me = (req, res) => res.json({ ...req.user.toJSON(), settings: pickSettings(req.user) });

export const updateProfile = asyncHandler(async (req, res) => {
  const b = req.body ?? {};
  const u = req.user;

  if ("email" in b && normEmail(b.email) !== u.email) {
    throw new ApiError(422, "Email is your sign-in ID and can't be changed here");
  }
  if ("full_name" in b) {
    const name = String(b.full_name ?? "").trim();
    if (name.length < 2) throw new ApiError(422, "Enter your full name");
    if (name.length > 80) throw new ApiError(422, "Name is too long (max 80 characters)");
    u.full_name = name;
  }
  for (const key of ["job_title", "team"]) {
    if (key in b) {
      const v = String(b[key] ?? "").trim();
      if (v.length > 80) throw new ApiError(422, `${key === "team" ? "Team" : "Job title"} is too long (max 80 characters)`);
      u[key] = v;
    }
  }
  if ("phone" in b) {
    const raw = String(b.phone ?? "").replace(/[\s()-]/g, "");
    if (raw && !PHONE_RE.test(raw)) {
      throw new ApiError(422, "Enter the phone number with country code, e.g. +919876543210");
    }
    u.phone = raw;
  }
  if ("avatar" in b) {
    if (b.avatar === null || b.avatar === "") {
      u.avatar = null;
    } else if (typeof b.avatar === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(b.avatar) && b.avatar.length <= 250_000) {
      u.avatar = b.avatar;
    } else {
      throw new ApiError(422, "Profile picture must be a JPEG, PNG or WebP image under ~180 KB");
    }
  }

  await u.save();
  res.json({ ...u.toJSON(), settings: pickSettings(u) });
});

export const changePassword = asyncHandler(async (req, res) => {
  const current = String(req.body?.current_password ?? "");
  const next = String(req.body?.new_password ?? "");
  if (!current) throw new ApiError(422, "Enter your current password");
  assertStrongPassword(next);

  const user = await User.findById(req.user._id).select("+password_hash");
  if (!(await bcrypt.compare(current, user.password_hash))) throw new ApiError(403, "Current password is incorrect");
  if (await bcrypt.compare(next, user.password_hash)) {
    throw new ApiError(422, "New password must be different from the current one");
  }

  user.password_hash = await bcrypt.hash(next, 12);
  user.password_changed_at = new Date();
  await user.save();

  // Keep this browser signed in; end every other session.
  const { modifiedCount } = await Session.updateMany(
    { user: user._id, revoked_at: null, _id: { $ne: req.session._id } },
    { revoked_at: new Date() }
  );

  sendMail({
    to: user.email,
    subject: "[TrustLens] Your password was changed",
    text: "Your TrustLens password was just changed. If this wasn't you, reset it immediately.",
    html: renderMail({ heading: "Password changed", lines: ["Your TrustLens password was just changed.", "If this wasn't you, reset it immediately."] }),
  }).catch(() => {});

  res.json({ message: "Password updated.", other_sessions_signed_out: modifiedCount });
});

/* -------------------------------- settings --------------------------- */

export const getSettings = (req, res) => res.json({ ...pickSettings(req.user), meta: deliveryMeta() });

export const updateSettings = asyncHandler(async (req, res) => {
  const update = req.body ?? {};
  const u = req.user;

  for (const [key, value] of Object.entries(update)) {
    if (!SETTING_KEYS.includes(key)) throw new ApiError(400, `Unknown setting: ${key}`);
    if (typeof value !== "boolean") throw new ApiError(422, `${key} must be a boolean`);
  }

  if (update.two_factor === true && env.isProduction && !env.mailConfigured) {
    throw new ApiError(409, "Two-factor needs email delivery. Configure SMTP_* in backend/.env first, or you would be locked out.");
  }

  for (const [key, value] of Object.entries(update)) u.settings[key] = value;
  await u.save();
  res.json({ ...pickSettings(u), meta: deliveryMeta() });
});

/** Lets the user verify each channel without waiting for a real fraud event. */
export const sendTestNotification = asyncHandler(async (req, res) => {
  const channel = String(req.body?.channel ?? "");
  const u = req.user;

  if (channel === "email") {
    const mail = await sendMail({
      to: u.email,
      subject: "[TrustLens] Test notification",
      text: "This is a test alert from TrustLens. Email alerts are working.",
      html: renderMail({ heading: "Test notification", lines: ["This is a test alert from TrustLens.", "Email alerts are working."] }),
    });
    if (!mail.ok) throw new ApiError(502, `Email could not be sent: ${mail.error}`);
    return res.json({ sent: true, channel, delivery: mail.mode });
  }
  if (channel === "digest") {
    const r = await sendDigest(u);
    if (!r.ok) throw new ApiError(502, `Digest could not be sent: ${r.error}`);
    return res.json({ sent: true, channel, delivery: r.mode });
  }
  throw new ApiError(422, "channel must be email or digest");
});

/* ------------------------------- sessions ---------------------------- */

const sessionItem = (s, currentId) => ({
  id: String(s._id),
  device: describeDevice(s.user_agent),
  user_agent: s.user_agent,
  ip_address: s.ip_address,
  issued_at: s.created_at?.toISOString() ?? null,
  last_seen_at: s.last_seen_at?.toISOString() ?? null,
  is_current: String(s._id) === String(currentId),
});

export const sessions = asyncHandler(async (req, res) => {
  const rows = await Session.find({ user: req.user._id, revoked_at: null, expires_at: { $gt: new Date() } }).sort({
    last_seen_at: -1,
  });
  const items = rows.map((s) => sessionItem(s, req.session._id));
  res.json({ items, total: items.length });
});

export const revokeSession = asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  const filter = { user: req.user._id, revoked_at: null };
  if (/^[a-f\d]{24}$/i.test(id)) filter._id = id;
  else throw new ApiError(404, "Session not found");

  const s = await Session.findOneAndUpdate(filter, { revoked_at: new Date() });
  if (!s) throw new ApiError(404, "Session not found");
  res.json({ revoked: true, was_current: String(s._id) === String(req.session._id) });
});

export const revokeOtherSessions = asyncHandler(async (req, res) => {
  const { modifiedCount } = await Session.updateMany(
    { user: req.user._id, revoked_at: null, _id: { $ne: req.session._id } },
    { revoked_at: new Date() }
  );
  res.json({ revoked: modifiedCount });
});

export const logout = asyncHandler(async (req, res) => {
  req.session.revoked_at = new Date();
  await req.session.save();
  res.json({ signed_out: true });
});

