import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    two_factor: { type: Boolean, default: true },
    login_alerts: { type: Boolean, default: true },
    auto_block: { type: Boolean, default: true },
    session_timeout: { type: Boolean, default: false },
    fraud_alerts: { type: Boolean, default: true },
    high_risk_only: { type: Boolean, default: false },
    weekly_digest: { type: Boolean, default: true },
    email_alerts: { type: Boolean, default: true },
    sms_alerts: { type: Boolean, default: false },
  },
  { _id: false }
);

export const SETTING_KEYS = Object.keys(settingsSchema.paths);

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true, select: false },
    full_name: { type: String, trim: true, default: "" },
    role: { type: String, default: "user" },
    settings: { type: settingsSchema, default: () => ({}) },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.password_hash;
        return ret;
      },
    },
  }
);

export const User = mongoose.model("User", userSchema);
