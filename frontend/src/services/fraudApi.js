/**
 * ---------------------------------------------------------------------------
 * TrustLens — REAL backend API service
 * ---------------------------------------------------------------------------
 * Every function here performs a genuine HTTP request against the Express
 * backend. There is NO mock data, NO local fraud scoring, NO setTimeout fake
 * latency and NO fallback payload. If the backend fails, an ApiError is thrown
 * and the UI renders an error state.
 *
 * Architecture:
 *     React  →  Express  →  ML service (XGBoost + SHAP)  →  MongoDB
 *
 * Endpoint paths live in src/config/api.js.
 * ---------------------------------------------------------------------------
 */

import { ENDPOINTS } from "../config/api";
import { get, post, patch, del, ApiError, ERROR_KIND } from "./httpClient";
import { riskLevelFromScore, toRiskLevelLabel, toPercent } from "../utils/format";

export { ApiError, ERROR_KIND };

/* ========================================================================== */
/* HEALTH — GET /api/v1/health                                                */
/* ========================================================================== */

export async function getHealth({ signal } = {}) {
  // Short timeout: this is a liveness probe, not an inference call.
  return get(ENDPOINTS.health, { signal, timeout: 8000 });
}

/* ========================================================================== */
/* TRANSACTION ANALYSIS — POST /api/v1/transactions/analyze                   */
/* ========================================================================== */

/**
 * Map the Transaction Check form onto the request body the backend expects.
 *
 * ⚠ THIS IS THE ONE PLACE TO EDIT if your Pydantic request schema uses
 *   different field names. Keys are snake_case.
 */
export function buildAnalyzePayload(form) {
  const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

  // Combine the separate date + time inputs into one ISO timestamp.
  let timestamp = null;
  if (form.transactionDate && form.transactionTime) {
    const parsed = new Date(`${form.transactionDate}T${form.transactionTime}`);
    if (!Number.isNaN(parsed.getTime())) timestamp = parsed.toISOString();
  }

  return {
    transaction_id: form.transactionId || `TX-${Date.now()}`,
    amount: num(form.amount) ?? 0,
    currency: "INR",
    transaction_type: form.transactionType || "Online Purchase",
    merchant_category: form.merchantCategory || "Other",
    merchant_name: form.merchantName || null,
    account_age: num(form.accountAge) ?? 0,
    previous_amount: num(form.previousAmount) ?? 0,
    location: form.location || "Unknown",
    ip_address: form.ipAddress || "0.0.0.0",
    device_type: form.deviceType || "Web",
    international_transfer: Boolean(form.internationalTransfer),
    new_recipient: Boolean(form.newRecipient),
    transaction_frequency: num(form.transactionCount) ?? 0,
    is_new_device: Boolean(form.newDevice ?? form.isNewDevice),
    ...(timestamp ? { transaction_time: timestamp } : {}),
    ...(num(form.accountBalance) !== null ? { account_balance: num(form.accountBalance) } : {}),
    card_present: Boolean(form.cardPresent),
  };
}

/** Pull the first defined value from a list of possible key names. */
const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

/** Normalise a verdict string into the three labels FraudResult.jsx themes. */
function normalizeVerdict(raw, riskScore) {
  const v = raw ? String(raw).trim().toUpperCase() : "";
  if (["FRAUD", "FRAUDULENT", "FRAUD_DETECTED", "BLOCKED"].includes(v)) return "Fraudulent";
  if (["SUSPICIOUS", "REVIEW", "FLAGGED", "MEDIUM"].includes(v)) return "Suspicious";
  if (["GENUINE", "LEGITIMATE", "SAFE", "NOT_FRAUD", "APPROVED", "LOW"].includes(v)) return "Genuine";
  // Derive from the real score only if the backend sent no verdict at all.
  if (Number.isFinite(Number(riskScore))) {
    const n = Number(riskScore);
    return n >= 70 ? "Fraudulent" : n >= 40 ? "Suspicious" : "Genuine";
  }
  return raw ? String(raw) : "Unknown";
}

/**
 * Convert whatever explainability structure the backend returns into the
 * `reasons` / `factors` arrays the Fraud Result page renders.
 *
 * Accepts any of:
 *   [{feature, contribution, description, ...}]            (array of objects)
 *   {feature_name: 0.31, ...}                              (SHAP value map)
 *   [{name, value}] / [{label, impact}]                    (other shapes)
 */
function normalizeAttribution(raw) {
  if (!raw) return [];

  let entries = [];
  if (Array.isArray(raw)) {
    entries = raw.map((item) => {
      if (item === null || typeof item !== "object") return null;
      const label =
        pick(item, "feature", "feature_name", "name", "label", "indicator_name", "title") ??
        "Feature";
      const impact = Number(
        pick(item, "contribution", "shap_value", "impact", "value", "weight", "importance") ?? 0
      );
      const text =
        pick(item, "description", "explanation", "reason", "text", "detail") ?? null;
      const detail = pick(item, "observed_value", "observed", "detail_value", "raw_value");
      const direction = pick(item, "direction") === "decreases_risk" ? "down" : "up";
      return { label: String(label), impact, text, detail, direction, severity: pick(item, "severity") };
    }).filter(Boolean);
  } else if (typeof raw === "object") {
    entries = Object.entries(raw).map(([label, value]) => ({
      label,
      impact: Number(value) || 0,
      text: null,
      detail: null,
      direction: Number(value) < 0 ? "down" : "up",
    }));
  }

  return entries.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
}

/** Prettify a raw feature key such as `amount_ratio` → `Amount Ratio`. */
const humanize = (key) =>
  String(key)
    .replace(/[_.-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Normalise the backend's analyze response into the shape the existing
 * FraudResult page consumes. Every value comes from the backend — nothing is
 * invented. If the response has no risk score at all we throw, because that
 * means the contract does not match.
 */
export function normalizeAnalysisResponse(raw, requestForm = {}) {
  if (!raw || typeof raw !== "object") {
    throw new ApiError("The backend returned an empty analysis response.", {
      kind: ERROR_KIND.PARSE,
    });
  }

  // Some APIs nest the payload under `data` / `result` / `prediction`.
  const body = pick(raw, "data", "result", "prediction", "analysis") ?? raw;
  const src = typeof body === "object" && !Array.isArray(body) ? body : raw;

  const riskScoreRaw = pick(src, "risk_score", "riskScore", "score");
  if (riskScoreRaw === undefined) {
    throw new ApiError(
      "The backend response did not include `risk_score`. Check the analyze endpoint's response schema.",
      { kind: ERROR_KIND.PARSE, details: Object.keys(src) }
    );
  }

  const riskScore = Math.round(Number(riskScoreRaw));
  const fraudProbability = pick(src, "fraud_probability", "probability", "fraudProbability");

  const riskLevel =
    toRiskLevelLabel(pick(src, "risk_level", "riskLevel")) ?? riskLevelFromScore(riskScore);

  const verdict = normalizeVerdict(
    pick(src, "verdict", "prediction_label", "prediction", "label", "decision"),
    riskScore
  );

  const attribution = normalizeAttribution(
    pick(
      src,
      "feature_contributions",
      "featureContributions",
      "shap_values",
      "shapValues",
      "explanations",
      "explanation_factors",
      "risk_indicators",
      "riskIndicators",
      "factors",
      "top_features",
      "feature_importance",
      "risk_factors",
      "riskFactors"
    )
  );

  // `reasons` = human-readable list rendered as the numbered explanation cards.
  const backendReasons = pick(src, "reasons", "risk_factors", "riskFactors", "warnings_detail");
  const reasons = Array.isArray(backendReasons) && backendReasons.length
    ? backendReasons.map((r) =>
        typeof r === "string"
          ? { key: "reason", title: "Risk Factor", text: r, detail: null, impact: 0 }
          : {
              key: String(pick(r, "type", "key", "feature") ?? "reason").toLowerCase(),
              title: String(pick(r, "title", "name", "indicator_name", "feature") ?? "Risk Factor"),
              text: String(pick(r, "description", "text", "explanation", "reason") ?? ""),
              detail: pick(r, "detail", "observed_value", "value") ?? null,
              impact: Number(pick(r, "impact", "contribution", "shap_value") ?? 0),
              direction: pick(r, "direction") === "decreases_risk" ? "down" : "up",
            }
        )
    : attribution
        .filter((f) => f.impact > 0)
        .map((f) => ({
          key: f.label.toLowerCase(),
          title: humanize(f.label),
          text: f.text ?? `${humanize(f.label)} contributed to the model's risk assessment.`,
          detail: f.detail ?? null,
          impact: Math.round(Math.abs(f.impact) * 100) / 100,
          direction: f.direction,
        }));

  // Business-rule hits (HIGH_AMOUNT, NEW_DEVICE …) are the warning indicators.
  const rulesRaw = pick(src, "triggered_rules", "triggeredRules");
  const triggeredRules = Array.isArray(rulesRaw)
    ? rulesRaw.map((r) => ({
        rule: String(pick(r, "rule", "name") ?? "RULE"),
        impact: Number(pick(r, "impact") ?? 0),
        reason: String(pick(r, "reason", "description") ?? ""),
      }))
    : [];
  const warningsRaw = pick(src, "warnings", "warning_indicators");
  const warnings = Array.isArray(warningsRaw)
    ? warningsRaw.map((w) => (typeof w === "string" ? w : pick(w, "message", "text", "description") ?? String(w)))
    : triggeredRules.map((r) => r.reason || r.rule);

  const alertsRaw = src.alerts && typeof src.alerts === "object" && !Array.isArray(src.alerts) ? src.alerts : null;

  const explanationText = pick(src, "explanation", "explanation_summary", "summary_text");

  return {
    transactionId:
      pick(src, "transaction_id", "transactionId", "reference", "id") ??
      requestForm.transactionId ??
      null,
    verdict,
    isFraud: pick(src, "is_fraud", "isFraud") ?? verdict === "Fraudulent",
    riskScore,
    riskLevel,
    fraudProbability: fraudProbability !== undefined ? Number(fraudProbability) : null,
    confidence: toPercent(pick(src, "confidence", "confidence_score", "model_confidence")),
    recommendedAction:
      pick(src, "recommended_action", "recommendedAction", "action", "decision_action") ?? null,
    modelVersion: pick(src, "model_version", "modelVersion", "model") ?? null,
    inferenceMs: pick(src, "inference_time_ms", "inferenceTimeMs", "latency_ms", "processing_time_ms") ?? null,
    evaluatedAt:
      pick(src, "predicted_at", "evaluated_at", "analyzed_at", "created_at", "timestamp") ?? null,
    autoBlocked: Boolean(pick(src, "auto_blocked", "autoBlocked")),
    triggeredRules,
    alertInfo: alertsRaw ? { raised: Boolean(alertsRaw.raised), channels: alertsRaw.channels ?? [] } : null,
    explanationText: typeof explanationText === "string" ? explanationText : null,
    reasons,
    factors: attribution.map((f) => ({
      label: humanize(f.label),
      impact: Math.round(Math.abs(f.impact) * 100) / 100,
      direction: f.direction,
    })),
    warnings,
    /** Values the user submitted — echoed back for the summary panel. */
    summary: { ...requestForm },
    /** Untouched backend payload, for debugging. */
    raw: src,
  };
}

/**
 * POST /api/v1/transactions/analyze
 * Sends the real transaction to Express → ML model → SHAP → MongoDB,
 * and returns the real result.
 */
export async function analyzeTransaction(form, { signal } = {}) {
  const payload = buildAnalyzePayload(form);
  const response = await post(ENDPOINTS.analyze, payload, { signal });
  return normalizeAnalysisResponse(response, form);
}

/* ========================================================================== */
/* TRANSACTIONS — GET /api/v1/transactions                                    */
/* ========================================================================== */

/** Normalise one transaction row from the backend to the table's field names. */
export function normalizeTransaction(row) {
  if (!row || typeof row !== "object") return null;
  const riskScore = pick(row, "risk_score", "riskScore");
  return {
    id: pick(row, "transaction_id", "reference", "transactionId", "id"),
    date: pick(row, "occurred_at", "transaction_date", "timestamp", "created_at", "date", "analyzed_at"),
    blocked: Boolean(row.auto_blocked),
    amount: Number(pick(row, "amount") ?? 0),
    currency: pick(row, "currency") ?? "INR",
    type: pick(row, "transaction_type", "type"),
    merchant: pick(row, "merchant", "merchant_name", "merchant_category"),
    location: pick(row, "location", "location_label"),
    device: pick(row, "device_type", "device"),
    status: pick(row, "status", "verdict", "prediction"),
    riskScore: riskScore !== undefined ? Math.round(Number(riskScore)) : null,
    riskLevel: toRiskLevelLabel(pick(row, "risk_level", "riskLevel")),
    accountAge: pick(row, "account_age_months", "accountAge"),
    raw: row,
  };
}

/** Unwrap list responses shaped as [] | {items:[]} | {data:[]} | {results:[]}. */
function unwrapList(payload) {
  if (Array.isArray(payload)) return { items: payload, total: payload.length };
  if (!payload || typeof payload !== "object") return { items: [], total: 0 };
  const items =
    pick(payload, "items", "data", "results", "transactions", "records") ?? [];
  const list = Array.isArray(items) ? items : [];
  return { items: list, total: Number(pick(payload, "total", "count", "total_count") ?? list.length) };
}

/**
 * GET /api/v1/transactions — server-side search/filter/pagination.
 * Query params are only appended when set, so an endpoint that ignores them
 * still works.
 */
export async function getTransactions(params = {}, { signal } = {}) {
  const qs = new URLSearchParams();
  const map = {
    search: "search",
    status: "status",
    riskLevel: "risk_level",
    dateFrom: "date_from",
    dateTo: "date_to",
    minAmount: "min_amount",
    maxAmount: "max_amount",
    sort: "sort",
    page: "page",
    pageSize: "page_size",
    limit: "limit",
  };
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "" || value === "All") return;
    const name = map[key] ?? key;
    qs.append(name, String(value));
  });

  const query = qs.toString();
  const payload = await get(`${ENDPOINTS.transactions}${query ? `?${query}` : ""}`, { signal });
  const { items, total } = unwrapList(payload);
  return { items: items.map(normalizeTransaction).filter(Boolean), total };
}

/** GET /api/v1/transactions/:id */
export async function getTransactionById(id, { signal } = {}) {
  const payload = await get(ENDPOINTS.transactionById(id), { signal });
  return normalizeTransaction(pick(payload, "data", "transaction") ?? payload);
}

/* ========================================================================== */
/* ANALYTICS — GET /api/v1/analytics/summary and /api/v1/analytics            */
/* ========================================================================== */

/** Normalise the KPI summary used by the Dashboard cards. */
export function normalizeSummary(payload) {
  if (!payload || typeof payload !== "object") return null;
  const src = pick(payload, "data", "summary", "stats") ?? payload;
  const n = (...keys) => {
    const v = pick(src, ...keys);
    return v === undefined ? null : Number(v);
  };
  return {
    totalTransactions: n("total_transactions", "totalTransactions", "total"),
    safeTransactions: n("safe_transactions", "genuine_transactions", "safeTransactions"),
    suspiciousTransactions: n("suspicious_transactions", "suspiciousTransactions"),
    fraudDetected: n("fraud_detected", "fraud_transactions", "fraudDetected", "total_fraud"),
    overallRiskScore: n("overall_risk_score", "avg_risk_score", "average_risk_score"),
    avgFraudProbability: n("avg_fraud_probability", "average_fraud_probability"),
    fraudPercentage: n("fraud_percentage", "fraud_rate", "fraudPercentage"),
    highRiskTransactions: n("high_risk_transactions", "highRiskTransactions"),
    criticalRiskTransactions: n("critical_risk_transactions"),
    blockedAmount: n("blocked_amount", "blockedAmount"),
    flaggedAmount: n("flagged_amount", "fraud_amount"),
    blockedTransactions: n("blocked_transactions"),
    totalAmount: n("total_amount", "totalAmount"),
    detectionAccuracy: n("detection_accuracy", "accuracy"),
    avgResponseMs: n("avg_response_ms", "avg_inference_ms", "average_latency_ms"),
    raw: src,
  };
}

/** GET /api/v1/analytics/summary — Dashboard KPI cards. */
export async function getDashboardSummary({ signal } = {}) {
  const payload = await get(ENDPOINTS.analyticsSummary, { signal });
  return normalizeSummary(payload);
}

/** GET /api/v1/analytics — full Analytics page dataset. */
export async function getAnalytics({ signal } = {}) {
  const payload = await get(ENDPOINTS.analytics, { signal });
  const src = pick(payload, "data") ?? payload;
  const arr = (...keys) => {
    const v = pick(src, ...keys);
    return Array.isArray(v) ? v : [];
  };
  return {
    stats: normalizeSummary(pick(src, "stats", "summary") ?? src),
    riskDistribution: arr("risk_distribution", "riskDistribution"),
    fraudTrend: arr("fraud_trend", "fraudTrend", "trend"),
    transactionActivity: arr("transaction_activity", "transactionActivity", "activity"),
    volumeByType: arr("volume_by_type", "volumeByType"),
    hourlyRisk: arr("hourly_risk", "hourlyRisk", "time_analysis"),
    deviceRisk: arr("device_risk", "deviceRisk"),
    locationRisk: arr("location_risk", "locationRisk"),
    topMerchants: arr("top_merchants", "topMerchants", "top_suspicious_merchants"),
    models: arr("models", "model_performance"),
    raw: src,
  };
}

/** GET /api/v1/risk-analysis */
export async function getRiskAnalysis({ signal } = {}) {
  const payload = await get(ENDPOINTS.riskAnalysis, { signal });
  return pick(payload, "data") ?? payload;
}

/** GET /api/v1/alerts — navbar alert feed. */
export async function getAlerts({ signal, background = false } = {}) {
  const payload = await get(ENDPOINTS.alerts, { signal, background });
  const { items } = unwrapList(payload);
  const list = items.map((a) => ({
    id: pick(a, "id", "alert_id") ?? crypto.randomUUID(),
    title: pick(a, "title", "message", "action") ?? "Alert",
    detail: pick(a, "detail", "description", "details") ?? "",
    level: toRiskLevelLabel(pick(a, "level", "severity", "risk_level")) ?? "Medium",
    time: pick(a, "created_at", "time", "timestamp") ?? null,
  }));
  return Object.assign(list, { muted: Boolean(payload?.muted), reason: payload?.reason ?? null });
}

/* ========================================================================== */
/* AUTH                                                                        */
/* ========================================================================== */

/** Normalise a user object returned by the backend. */
export function normalizeUser(payload) {
  if (!payload || typeof payload !== "object") return null;
  const src = pick(payload, "user", "data") ?? payload;
  const name = pick(src, "full_name", "name", "fullName", "username");
  const email = pick(src, "email");
  if (!name && !email) return null;
  return {
    id: pick(src, "id", "user_id") ?? null,
    name: name || email,
    email: email ?? null,
    /** Job title shown in the UI. (The backend `role` is a permission level, not a title.) */
    role: pick(src, "job_title") || null,
    accountRole: pick(src, "role") ?? "user",
    team: pick(src, "team", "department") || null,
    phone: pick(src, "phone") || "",
    avatar: pick(src, "avatar") ?? null,
    joined: pick(src, "created_at", "joined_at") ?? null,
    settings: src.settings && typeof src.settings === "object" ? { ...src.settings } : null,
  };
}

const PUBLIC = { auth: false };

/** Returns { token, user } — or { requiresOtp, challengeToken, … } when two-factor is on. */
export async function login(credentials, { signal } = {}) {
  const payload = await post(
    ENDPOINTS.login,
    { email: credentials.email, password: credentials.password },
    { signal, ...PUBLIC }
  );
  if (payload?.requires_otp) {
    return {
      requiresOtp: true,
      challengeToken: payload.challenge_token,
      emailHint: payload.email_hint,
      expiresInMinutes: payload.expires_in_minutes,
      delivery: payload.delivery,
      devCode: payload.dev_code ?? null,
    };
  }
  return {
    token: pick(payload, "access_token", "token", "accessToken") ?? null,
    user: normalizeUser(payload),
  };
}

export async function verifyOtp({ challengeToken, code }, { signal } = {}) {
  const payload = await post(ENDPOINTS.verifyOtp, { challenge_token: challengeToken, code }, { signal, ...PUBLIC });
  return { token: pick(payload, "access_token", "token") ?? null, user: normalizeUser(payload) };
}

export async function resendOtp(challengeToken, { signal } = {}) {
  const p = await post(ENDPOINTS.resendOtp, { challenge_token: challengeToken }, { signal, ...PUBLIC });
  return { delivery: p.delivery, emailHint: p.email_hint, devCode: p.dev_code ?? null };
}

export async function register(data, { signal } = {}) {
  const payload = await post(
    ENDPOINTS.register,
    { full_name: data.fullName, email: data.email, password: data.password },
    { signal, ...PUBLIC }
  );
  return {
    token: pick(payload, "access_token", "token", "accessToken") ?? null,
    user: normalizeUser(payload),
  };
}

export async function forgotPassword(email, { signal } = {}) {
  const p = await post(ENDPOINTS.forgotPassword, { email }, { signal, ...PUBLIC });
  return { message: p.message, delivery: p.delivery, expiresInMinutes: p.expires_in_minutes, devLink: p.dev_reset_link ?? null };
}

export async function resetPassword({ email, token, password }, { signal } = {}) {
  return post(ENDPOINTS.resetPassword, { email, token, password }, { signal, ...PUBLIC });
}

export async function changePassword({ currentPassword, newPassword }, { signal } = {}) {
  return post(ENDPOINTS.changePassword, { current_password: currentPassword, new_password: newPassword }, { signal });
}

export async function updateProfile(patchBody, { signal } = {}) {
  return normalizeUser(await patch(ENDPOINTS.profile, patchBody, { signal }));
}

export async function logoutRequest() {
  // Best effort: the local session is cleared either way.
  try {
    await post(ENDPOINTS.logout, {}, { timeout: 4000 });
  } catch {
    /* ignore */
  }
}

export async function getCurrentUser({ signal, token } = {}) {
  const payload = await get(ENDPOINTS.me, {
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  return normalizeUser(payload);
}

export async function getAuthSettings({ signal } = {}) {
  return get(ENDPOINTS.settings, { signal });
}

export async function updateAuthSettings(settings, { signal } = {}) {
  return patch(ENDPOINTS.settings, settings, { signal });
}

export async function getSessions({ signal } = {}) {
  const p = await get(ENDPOINTS.sessions, { signal });
  return Array.isArray(p) ? p : (p?.items ?? []);
}

export const revokeSession = (id) => del(ENDPOINTS.sessionById(id));
export const revokeOtherSessions = () => del(ENDPOINTS.sessions);
export const sendTestNotification = (channel) => post(ENDPOINTS.testNotification, { channel });

export default {
  getHealth,
  analyzeTransaction,
  buildAnalyzePayload,
  getTransactions,
  getTransactionById,
  getDashboardSummary,
  getAnalytics,
  getRiskAnalysis,
  getAlerts,
  login,
  verifyOtp,
  resendOtp,
  register,
  forgotPassword,
  resetPassword,
  changePassword,
  updateProfile,
  getSessions,
  getCurrentUser,
  getAuthSettings,
  updateAuthSettings,
};
