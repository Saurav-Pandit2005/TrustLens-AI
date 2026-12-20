import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    two_factor: { type: Boolean, default: false },
    login_alerts: { type: Boolean, default: true },
    auto_block: { type: Boolean, default: true },
    session_timeout: { type: Boolean, default: false },
    fraud_alerts: { type: Boolean, default: true },
    high_risk_only: { type: Boolean, default: false },
    weekly_digest: { type: Boolean, default: true },
    email_alerts: { type: Boolean, default: true },
  },
  { _id: false }
);

export const SETTING_KEYS = Object.keys(settingsSchema.paths);

const knownLoginSchema = new mongoose.Schema(
  {
    fingerprint: String,
    user_agent: String,
    ip_address: String,
    first_seen: Date,
    last_seen: Date,
  },
  { _id: false }
);

/** Never leave the server. */
const PRIVATE_FIELDS = [
  "password_hash",
  "password_reset_hash",
  "password_reset_expires",
  "otp_hash",
  "otp_expires",
  "otp_attempts",
  "otp_sent_at",
  "known_logins",
];

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true, select: false },
    full_name: { type: String, trim: true, default: "" },
    /** Permission role (user/admin). The analyst's job title lives in `job_title`. */
    role: { type: String, default: "user" },
    job_title: { type: String, trim: true, default: "", maxlength: 80 },
    team: { type: String, trim: true, default: "", maxlength: 80 },
    phone: { type: String, trim: true, default: "" },
    /** Small square JPEG data-URL produced by the browser (see utils/image.js). */
    avatar: { type: String, default: null },
    settings: { type: settingsSchema, default: () => ({}) },

    password_changed_at: Date,
    last_digest_at: Date,
    /** Marks users created after two_factor became a real, enforced feature (see migrations). */
    twofa_migrated: { type: Boolean, default: true },

    password_reset_hash: { type: String, select: false },
    password_reset_expires: { type: Date, select: false },

    otp_hash: { type: String, select: false },
    otp_expires: { type: Date, select: false },
    otp_attempts: { type: Number, default: 0, select: false },
    otp_sent_at: { type: Date, select: false },

    known_logins: { type: [knownLoginSchema], default: [], select: false },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        for (const f of PRIVATE_FIELDS) delete ret[f];
        return ret;
      },
    },
  }
);

export const User = mongoose.model("User", userSchema);
