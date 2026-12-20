import mongoose from "mongoose";

/**
 * One document per analysed transaction. The fraud evaluation (model version,
 * SHAP risk factors, triggered rules) is EMBEDDED - in MongoDB we read them
 * together, so there is no separate evaluations/attributions collection.
 */
const evaluationSchema = new mongoose.Schema(
  {
    model_version: String,
    ml_risk_score: Number,
    rule_score: Number,
    risk_factors: [
      { _id: false, feature: String, impact: Number, direction: String, explanation: String },
    ],
    triggered_rules: [{ _id: false, rule: String, impact: Number, reason: String }],
  },
  { _id: false }
);

const transactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    transaction_id: { type: String, required: true },

    amount: { type: Number, required: true },
    currency: { type: String, default: "INR" },
    transaction_type: String,
    merchant_category: String,
    merchant_name: String,
    account_age: Number,
    previous_amount: Number,
    location: String,
    ip_address: String,
    device_type: String,
    international_transfer: { type: Boolean, default: false },
    new_recipient: { type: Boolean, default: false },
    transaction_frequency: Number,
    is_new_device: { type: Boolean, default: false },
    account_balance: Number,
    card_present: { type: Boolean, default: false },

    /** When the transaction happened (form date/time). Falls back to the analysis time. */
    occurred_at: { type: Date, default: Date.now },

    risk_score: { type: Number, required: true },
    risk_level: { type: String, required: true }, // Low | Medium | High | Critical
    verdict: { type: String, required: true }, // Safe | Suspicious | Fraud
    confidence: { type: Number, required: true }, // ML fraud probability 0..1
    recommended_action: String,

    /** True when the user's "Auto-block" control was ON and the score reached the threshold. */
    auto_blocked: { type: Boolean, default: false },
    blocked_at: Date,

    evaluation: evaluationSchema,
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.user;
        return ret;
      },
    },
  }
);

// A user cannot submit the same transaction_id twice; different users may.
transactionSchema.index({ user: 1, transaction_id: 1 }, { unique: true });
transactionSchema.index({ user: 1, created_at: -1 });
transactionSchema.index({ user: 1, occurred_at: -1 });

export const Transaction = mongoose.model("Transaction", transactionSchema);
