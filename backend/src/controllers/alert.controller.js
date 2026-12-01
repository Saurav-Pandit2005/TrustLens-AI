import { Transaction } from "../models/Transaction.js";
import { asyncHandler } from "../utils/ApiError.js";

/** Alerts are derived from the user's own High/Critical transactions - no alerts collection. */
export const list = asyncHandler(async (req, res) => {
  const rows = await Transaction.find({
    user: req.user._id,
    risk_level: { $in: ["High", "Critical"] },
  })
    .sort({ created_at: -1 })
    .limit(50);

  const items = rows.map((tx) => ({
    id: String(tx._id),
    title: `${tx.risk_level} risk transaction`,
    detail: `Transaction ${tx.transaction_id} scored ${tx.risk_score}/100.`,
    level: tx.risk_level,
    risk_level: tx.risk_level,
    risk_score: tx.risk_score,
    transaction_id: tx.transaction_id,
    created_at: tx.created_at?.toISOString() ?? null,
  }));

  res.json({ items, total: items.length });
});
