import mongoose from "mongoose";

/**
 * One document per signed-in browser. The JWT carries `sid`; revoking the document
 * (sign out, "sign out other devices", password change, idle timeout) invalidates
 * that token immediately, even though the JWT itself has not expired.
 */
const sessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    user_agent: { type: String, default: "" },
    ip_address: { type: String, default: "" },
    last_seen_at: { type: Date, default: Date.now },
    revoked_at: { type: Date, default: null },
    /** MongoDB removes the document automatically after this moment (TTL index). */
    expires_at: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: { createdAt: "created_at", updatedAt: false } }
);

export const Session = mongoose.model("Session", sessionSchema);
