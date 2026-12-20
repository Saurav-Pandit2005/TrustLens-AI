/**
 * Pure presentation helpers.
 * These contain NO application data — they only format values that come from
 * the backend. (Relocated out of the deleted src/data/mockData.js.)
 */

export const formatCurrency = (value, currency = "INR") => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 0,
  }).format(num);
};

/** Compact currency for tight KPI/telemetry tiles; falls back to full formatting below 1 Cr. */
export const formatCompactCurrency = (value, currency = "INR") => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  const abs = Math.abs(num);
  if (abs < 1e7) return formatCurrency(num, currency);
  const sign = num < 0 ? "-" : "";
  const sym = !currency || currency === "INR" ? "₹" : `${currency} `;
  if (abs >= 1e12) return `${sign}${sym}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(2)}B`;
  return `${sign}${sym}${(abs / 1e7).toFixed(2)} Cr`;
};

export const formatNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString("en-IN") : "—";
};

export const formatDateTime = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/**
 * Risk band boundaries — mirror the ML service (hybrid_scoring.py):
 * 0-29 Low, 30-59 Medium, 60-79 High, 80-100 Critical (shown as "High" in badges).
 * Only used as a display fallback when the backend omits risk_level.
 */
export const RISK_BANDS = { medium: 30, high: 60, critical: 80 };
export const riskLevelFromScore = (score) => {
  const n = Number(score);
  if (!Number.isFinite(n)) return "Low";
  if (n >= RISK_BANDS.high) return "High";
  if (n >= RISK_BANDS.medium) return "Medium";
  return "Low";
};

/** Normalise a backend risk level (LOW / CRITICAL / high …) to UI casing. */
export const toRiskLevelLabel = (level) => {
  if (!level) return null;
  const v = String(level).trim().toUpperCase();
  if (v === "CRITICAL" || v === "HIGH") return "High";
  if (v === "MEDIUM" || v === "MODERATE") return "Medium";
  if (v === "LOW" || v === "SAFE" || v === "MINIMAL") return "Low";
  return String(level).charAt(0).toUpperCase() + String(level).slice(1).toLowerCase();
};

/** Normalise a backend transaction status to the labels the table renders. */
export const toStatusLabel = (status) => {
  if (!status) return "Pending";
  const v = String(status).trim().toUpperCase();
  if (["FRAUD", "FRAUDULENT", "BLOCKED", "REVERSED"].includes(v)) return "Fraud";
  if (["SUSPICIOUS", "REVIEW", "FLAGGED"].includes(v)) return "Suspicious";
  if (["SAFE", "GENUINE", "APPROVED", "LEGITIMATE"].includes(v)) return "Safe";
  return String(status).charAt(0).toUpperCase() + String(status).slice(1).toLowerCase();
};

/** Convert a confidence value that may be 0-1 or 0-100 into a 0-100 number. */
export const toPercent = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n > 0 && n <= 1 ? Math.round(n * 1000) / 10 : Math.round(n * 10) / 10;
};
