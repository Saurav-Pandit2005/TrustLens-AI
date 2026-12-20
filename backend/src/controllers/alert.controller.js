import { Transaction } from "../models/Transaction.js";
import { asyncHandler } from "../utils/ApiError.js";
import { alertLevels } from "../services/notify.js";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

/**
 * Alerts are derived from the user's own scored transactions - no alerts collection.
 * What counts as an alert follows the user's controls:
 *   Real-time fraud alerts OFF  -> feed is empty (muted)
 *   High-risk only ON           -> High + Critical
 *   otherwise                   -> Medium + High + Critical
 */
export const list = asyncHandler(async (req, res) => {
  const levels = alertLevels(req.user.settings);
  if (!levels) {
    return res.json({ items: [], total: 0, muted: true, reason: "Real-time fraud alerts are turned off" });
  }

  const rows = await Transaction.find({ user: req.user._id, risk_level: { $in: levels } })
    .sort({ created_at: -1 })
    .limit(30);

  const items = rows.map((tx) => ({
    id: String(tx._id),
    title: `${tx.auto_blocked ? "Auto-blocked · " : ""}${tx.risk_level} risk transaction`,
    detail: `${tx.transaction_id} · ${inr(tx.amount)} · scored ${tx.risk_score}/100`,
    level: tx.risk_level,
    risk_level: tx.risk_level,
    risk_score: tx.risk_score,
    transaction_id: tx.transaction_id,
    auto_blocked: tx.auto_blocked,
    created_at: tx.created_at?.toISOString() ?? null,
  }));

  res.json({
    items,
    total: items.length,
    muted: false,
    includes: levels,
  });
});
