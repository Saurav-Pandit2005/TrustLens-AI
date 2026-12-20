import "dotenv/config";

/** Read an env var. Empty strings count as "not set" so a blank `KEY=` line falls back to the default. */
const read = (name, fallback) => {
  const value = process.env[name];
  return value === undefined || value.trim() === "" ? fallback : value.trim();
};

const required = (name, fallback) => {
  const value = read(name, fallback);
  if (value === undefined || value === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const bool = (name, fallback = false) => {
  const v = read(name);
  return v === undefined ? fallback : /^(1|true|yes|on)$/i.test(v);
};

const nodeEnv = read("NODE_ENV", "development");
const corsOrigins = read("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const smtpHost = read("SMTP_HOST");

export const env = {
  nodeEnv,
  isProduction: nodeEnv === "production",
  port: Number(read("PORT", "5000")),
  mongoUri: required("MONGODB_URI", "mongodb://127.0.0.1:27017/trustlens"),
  jwtSecret: required("JWT_SECRET", "dev-only-secret-change-me"),
  jwtExpiresIn: read("JWT_EXPIRES_IN", "1d"),
  mlServiceUrl: read("ML_SERVICE_URL", "http://127.0.0.1:8000").replace(/\/+$/, ""),
  mlTimeoutMs: Number(read("ML_TIMEOUT_MS", "15000")),
  corsOrigins,

  /** Public URL of the React app. Used to build password-reset links. */
  appUrl: read("APP_URL", corsOrigins[0]).replace(/\/+$/, ""),

  /* ---- email (nodemailer). Without SMTP_HOST, mails are printed to the console. ---- */
  smtp: {
    host: smtpHost,
    port: Number(read("SMTP_PORT", "587")),
    secure: bool("SMTP_SECURE", false),
    user: read("SMTP_USER"),
    pass: read("SMTP_PASS"),
    from: read("MAIL_FROM", "TrustLens AI <no-reply@trustlens.local>"),
  },
  mailConfigured: Boolean(smtpHost),

  /* ---- security policy ---- */
  resetTokenTtlMin: Number(read("RESET_TOKEN_TTL_MIN", "30")),
  otpTtlMin: Number(read("OTP_TTL_MIN", "10")),
  idleTimeoutMin: Number(read("SESSION_IDLE_MIN", "15")),
  autoBlockThreshold: Number(read("AUTO_BLOCK_THRESHOLD", "85")),

  /**
   * Development convenience: when SMTP is NOT configured and we are NOT in production,
   * reset links / OTP codes are also echoed in the API response so the flow can be
   * tested without a mail server. Never active in production or when SMTP is set.
   */
  exposeDevCodes:
    nodeEnv !== "production" && !smtpHost && bool("EXPOSE_DEV_CODES", true),
};

if (env.isProduction && env.jwtSecret === "dev-only-secret-change-me") {
  throw new Error("Set a real JWT_SECRET before running in production.");
}
