import { Transaction } from "../models/Transaction.js";
import { asyncHandler } from "../utils/ApiError.js";

const FRAUD_VERDICTS = ["Fraud", "Blocked"];
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const r4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000;
const one = (cond) => ({ $cond: [cond, 1, 0] });

// Risk bands are defined by the ML service (Low <30, Medium 30-59, High 60-79, Critical 80+).
// Count by the level it assigned instead of re-deriving thresholds here.
const HIGH_LEVELS = ["High", "Critical"];

/** GET /analytics/summary - Dashboard KPI cards (current user's data). */
export const summary = asyncHandler(async (req, res) => {
  const [s] = await Transaction.aggregate([
    { $match: { user: req.user._id } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        fraud: { $sum: one({ $in: ["$verdict", FRAUD_VERDICTS] }) },
        suspicious: { $sum: one({ $in: ["$risk_level", ["Medium", "High", "Critical"]] }) },
        avgRisk: { $avg: "$risk_score" },
        avgProbability: { $avg: "$confidence" },
        totalAmount: { $sum: "$amount" },
        flaggedAmount: {
          $sum: { $cond: [{ $in: ["$verdict", FRAUD_VERDICTS] }, "$amount", 0] },
        },
        blockedAmount: { $sum: { $cond: ["$auto_blocked", "$amount", 0] } },
        blockedCount: { $sum: one("$auto_blocked") },
        highRisk: { $sum: one({ $in: ["$risk_level", HIGH_LEVELS] }) },
        critical: { $sum: one({ $eq: ["$risk_level", "Critical"] }) },
      },
    },
  ]);

  const t = s ?? {};
  const total = t.total ?? 0;
  const fraud = t.fraud ?? 0;
  const suspicious = t.suspicious ?? 0;

  res.json({
    total_transactions: total,
    safe_transactions: Math.max(total - suspicious, 0),
    suspicious_transactions: suspicious,
    fraud_detected: fraud,
    overall_risk_score: r2(t.avgRisk),
    avg_fraud_probability: r4(t.avgProbability),
    fraud_percentage: total ? r2((fraud / total) * 100) : 0,
    high_risk_transactions: t.highRisk ?? 0,
    critical_risk_transactions: t.critical ?? 0,
    total_amount: t.totalAmount ?? 0,
    flagged_amount: t.flaggedAmount ?? 0,
    blocked_amount: t.blockedAmount ?? 0,
    blocked_transactions: t.blockedCount ?? 0,
  });
});

const fraudCount = { $sum: "$_fraud" };

/** GET /analytics - every dataset the Analytics page charts, in one $facet query. */
export const analytics = asyncHandler(async (req, res) => {
  const [f] = await Transaction.aggregate([
    { $match: { user: req.user._id } },
    {
      $addFields: {
        _fraud: one({ $in: ["$verdict", FRAUD_VERDICTS] }),
        _when: { $ifNull: ["$occurred_at", "$created_at"] },
      },
    },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              fraud: fraudCount,
              avgRisk: { $avg: "$risk_score" },
              highRisk: { $sum: one({ $in: ["$risk_level", HIGH_LEVELS] }) },
            },
          },
        ],
        riskDistribution: [{ $group: { _id: "$risk_level", value: { $sum: 1 } } }, { $sort: { value: -1 } }],
        volumeByType: [
          { $group: { _id: "$transaction_type", volume: { $sum: 1 }, fraud: fraudCount } },
          { $sort: { volume: -1 } },
        ],
        activity: [
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$_when" } },
              transactions: { $sum: 1 },
              flagged: fraudCount,
            },
          },
          { $sort: { _id: 1 } },
        ],
        trend: [
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$_when" } },
              volume: { $sum: 1 },
              fraud: fraudCount,
            },
          },
          { $sort: { _id: 1 } },
        ],
        hourly: [
          {
            $group: {
              _id: { $hour: "$_when" },
              avgRisk: { $avg: "$risk_score" },
              volume: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        devices: [
          { $match: { device_type: { $ne: null } } },
          { $group: { _id: "$device_type", avgRisk: { $avg: "$risk_score" }, volume: { $sum: 1 } } },
          { $sort: { avgRisk: -1 } },
        ],
        locations: [
          { $match: { location: { $ne: null } } },
          {
            $group: {
              _id: "$location",
              avgRisk: { $avg: "$risk_score" },
              fraud: fraudCount,
              volume: { $sum: 1 },
            },
          },
          { $sort: { avgRisk: -1 } },
        ],
        merchants: [
          { $match: { merchant_name: { $nin: [null, ""] } } },
          {
            $group: {
              _id: "$merchant_name",
              avgRisk: { $avg: "$risk_score" },
              volume: { $sum: 1 },
              fraud: fraudCount,
            },
          },
          { $sort: { fraud: -1, avgRisk: -1 } },
          { $limit: 10 },
        ],
        models: [
          { $match: { "evaluation.model_version": { $ne: null } } },
          {
            $group: {
              _id: "$evaluation.model_version",
              evaluations: { $sum: 1 },
              avgRisk: { $avg: "$risk_score" },
              avgConfidence: { $avg: "$confidence" },
            },
          },
          { $sort: { evaluations: -1 } },
        ],
      },
    },
  ]);

  const t = f.totals[0] ?? { total: 0, fraud: 0, avgRisk: 0, highRisk: 0 };

  res.json({
    stats: {
      total_transactions: t.total,
      overall_risk_score: r2(t.avgRisk),
      fraud_percentage: t.total ? r2((t.fraud / t.total) * 100) : 0,
      high_risk_transactions: t.highRisk,
    },
    risk_distribution: f.riskDistribution.map((x) => ({ name: x._id || "Unknown", value: x.value })),
    transaction_activity: f.activity.map((x) => ({
      time: x._id,
      transactions: x.transactions,
      flagged: x.flagged,
    })),
    fraud_trend: f.trend.map((x) => ({
      month: x._id,
      fraud: x.fraud,
      genuine: x.volume - x.fraud,
      rate: x.volume ? r2((x.fraud / x.volume) * 100) : 0,
    })),
    volume_by_type: f.volumeByType.map((x) => ({
      type: x._id || "Unknown",
      volume: x.volume,
      fraud: x.fraud,
    })),
    hourly_risk: f.hourly.map((x) => ({
      hour: `${String(x._id).padStart(2, "0")}:00`,
      avg_risk: r2(x.avgRisk),
      volume: x.volume,
    })),
    device_risk: f.devices.map((x) => ({
      device: x._id || "Unknown",
      risk: r2(x.avgRisk),
      transactions: x.volume,
    })),
    location_risk: f.locations.map((x) => ({
      location: x._id || "Unknown",
      risk: r2(x.avgRisk),
      fraud: x.fraud,
      transactions: x.volume,
    })),
    top_merchants: f.merchants.map((x) => ({
      merchant: x._id,
      name: x._id,
      risk: r2(x.avgRisk),
      transactions: x.volume,
      fraud: x.fraud,
    })),
    models: f.models.map((x) => ({
      model_version: x._id,
      version: x._id,
      evaluations: x.evaluations,
      avg_risk: r2(x.avgRisk),
      avg_confidence: r4(x.avgConfidence),
    })),
  });
});
