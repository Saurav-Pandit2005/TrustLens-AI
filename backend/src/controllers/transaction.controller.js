import mongoose from "mongoose";
import { Transaction } from "../models/Transaction.js";
import { analyzeTransaction as callMl } from "../services/mlClient.js";
import { ApiError, asyncHandler } from "../utils/ApiError.js";

/* ---------------------------- validation ---------------------------- */

const isStr = (v) => typeof v === "string" && v.trim() !== "";
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

function validateAnalyzeBody(b = {}) {
  const errors = [];
  if (!isStr(b.transaction_id)) errors.push("transaction_id is required");
  if (!isNum(b.amount) || b.amount <= 0) errors.push("amount must be greater than 0");
  if (!isNum(b.account_age) || b.account_age < 0) errors.push("account_age must be 0 or more");
  if (!isNum(b.previous_amount) || b.previous_amount < 0) errors.push("previous_amount must be 0 or more");
  if (!Number.isInteger(b.transaction_frequency) || b.transaction_frequency < 0)
    errors.push("transaction_frequency must be a whole number, 0 or more");
  for (const k of ["international_transfer", "new_recipient", "is_new_device"]) {
    if (typeof b[k] !== "boolean") errors.push(`${k} must be true or false`);
  }
  if (errors.length) throw new ApiError(422, errors.join("; "));
}

/* ------------------------------ analyze ----------------------------- */

export const analyze = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  validateAnalyzeBody(body);

  const payload = {
    transaction_id: body.transaction_id.trim(),
    amount: body.amount,
    currency: body.currency || "INR",
    transaction_type: body.transaction_type ?? null,
    merchant_category: body.merchant_category ?? null,
    merchant_name: body.merchant_name ?? null,
    account_age: body.account_age,
    previous_amount: body.previous_amount,
    location: body.location ?? null,
    ip_address: body.ip_address ?? null,
    device_type: body.device_type ?? null,
    international_transfer: body.international_transfer,
    new_recipient: body.new_recipient,
    transaction_frequency: body.transaction_frequency,
    is_new_device: body.is_new_device,
  };

  if (await Transaction.exists({ user: req.user._id, transaction_id: payload.transaction_id })) {
    throw new ApiError(409, `Transaction ${payload.transaction_id} was already analysed`);
  }

  // 1) Python ML service: model + rules + hybrid score
  const result = await callMl(payload);

  // 2) Persist in MongoDB (evaluation embedded)
  const doc = await Transaction.create({
    ...payload,
    user: req.user._id,
    risk_score: result.risk_score,
    risk_level: result.risk_level,
    verdict: result.verdict,
    confidence: result.confidence,
    recommended_action: result.recommended_action,
    evaluation: {
      model_version: result.model_version,
      ml_risk_score: result.ml_risk_score,
      rule_score: result.rule_score,
      risk_factors: result.risk_factors,
      triggered_rules: result.triggered_rules,
    },
  });

  // 3) Respond in the shape FraudResult.jsx already consumes
  res.status(201).json({
    id: String(doc._id),
    transaction_id: doc.transaction_id,
    risk_score: result.risk_score,
    risk_level: result.risk_level,
    verdict: result.verdict,
    confidence: result.confidence,
    recommended_action: result.recommended_action,
    risk_factors: result.risk_factors,
    triggered_rules: result.triggered_rules,
    model_version: result.model_version,
    evaluated_at: result.evaluated_at,
  });
});

/* ------------------------------- list ------------------------------- */

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ci = (v) => new RegExp(`^${escapeRegex(v)}$`, "i");

const STATUS_MAP = {
  SAFE: ["Safe"],
  GENUINE: ["Safe"],
  SUSPICIOUS: ["Suspicious"],
  FRAUD: ["Fraud", "Blocked"],
  FRAUDULENT: ["Fraud", "Blocked"],
};

const SORTS = {
  date_desc: { created_at: -1 },
  date_asc: { created_at: 1 },
  risk_desc: { risk_score: -1, created_at: -1 },
  risk_asc: { risk_score: 1, created_at: -1 },
  amount_desc: { amount: -1, created_at: -1 },
  amount_asc: { amount: 1, created_at: -1 },
};

const toDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const list = asyncHandler(async (req, res) => {
  const q = req.query;
  const clampInt = (v, def, min, max) => Math.min(Math.max(parseInt(v, 10) || def, min), max);

  const page = clampInt(q.page, 1, 1, 1e6);
  const size = Math.min(clampInt(q.limit, 20, 1, 100), clampInt(q.page_size, 20, 1, 100));

  const filter = { user: req.user._id };

  if (q.search) {
    const rx = new RegExp(escapeRegex(String(q.search).trim()), "i");
    filter.$or = [{ transaction_id: rx }, { merchant_name: rx }, { merchant_category: rx }, { location: rx }];
  }
  if (q.status) {
    const values = STATUS_MAP[String(q.status).toUpperCase()];
    if (values) filter.verdict = { $in: values };
  }
  if (q.risk_level) {
    const lvl = String(q.risk_level).toUpperCase();
    filter.risk_level = { $in: lvl === "HIGH" ? [ci("High"), ci("Critical")] : [ci(lvl)] };
  }
  const from = q.date_from && toDate(q.date_from);
  const to = q.date_to && toDate(q.date_to);
  if (from || to) filter.created_at = { ...(from && { $gte: from }), ...(to && { $lte: to }) };

  if (q.min_amount !== undefined || q.max_amount !== undefined) {
    filter.amount = {};
    if (q.min_amount !== undefined && q.min_amount !== "") filter.amount.$gte = Number(q.min_amount);
    if (q.max_amount !== undefined && q.max_amount !== "") filter.amount.$lte = Number(q.max_amount);
    if (!Object.keys(filter.amount).length) delete filter.amount;
  }

  const sort = SORTS[q.sort] || SORTS.date_desc;

  const [total, rows] = await Promise.all([
    Transaction.countDocuments(filter),
    Transaction.find(filter, "-evaluation")
      .sort(sort)
      .skip((page - 1) * size)
      .limit(size),
  ]);

  res.json({
    items: rows.map((r) => r.toJSON()),
    total,
    page,
    page_size: size,
    total_pages: total ? Math.ceil(total / size) : 0,
  });
});

/* -------------------------------- one ------------------------------- */

/** :id may be the Mongo _id OR the human transaction_id (e.g. TX-170...). */
export const getOne = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const filter = mongoose.isValidObjectId(id)
    ? { user: req.user._id, $or: [{ _id: id }, { transaction_id: id }] }
    : { user: req.user._id, transaction_id: id };

  const doc = await Transaction.findOne(filter);
  if (!doc) throw new ApiError(404, "Transaction not found");
  res.json(doc.toJSON());
});
