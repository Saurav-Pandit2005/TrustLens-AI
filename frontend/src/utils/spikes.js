/**
 * Spike detection on real backend data (no invented numbers).
 *
 * Series source, in order of preference:
 *   1. analytics.fraudTrend      -> fraud / (fraud + genuine), or the backend's own `rate`
 *   2. analytics.transactionActivity -> flagged / transactions
 * A period is a "spike" when its rate sits more than `threshold` standard
 * deviations above the mean of the preceding `window` periods.
 */
export const SPIKE_WINDOW = 8;
export const SPIKE_THRESHOLD = 2.0;
const MIN_BASELINE = 3;

export function toRateSeries(analytics) {
  const trend = analytics?.fraudTrend ?? [];
  const fromTrend = trend
    .map((f) => {
      const fraud = Number(f.fraud ?? f.fraud_count ?? NaN);
      const genuine = Number(f.genuine ?? f.genuine_count ?? NaN);
      const given = Number(f.rate ?? f.fraud_rate ?? NaN);
      let rate = Number.isFinite(given) ? given : NaN;
      if (!Number.isFinite(rate) && Number.isFinite(fraud) && Number.isFinite(genuine) && fraud + genuine > 0) {
        rate = (fraud / (fraud + genuine)) * 100;
      }
      return { label: String(f.month ?? f.period ?? f.day ?? f.label ?? ""), rate, fraud, genuine };
    })
    .filter((p) => Number.isFinite(p.rate));
  if (fromTrend.length) return fromTrend;

  return (analytics?.transactionActivity ?? [])
    .map((a) => {
      const total = Number(a.transactions ?? a.total ?? 0);
      const flagged = Number(a.flagged ?? a.fraud ?? 0);
      return {
        label: String(a.time ?? a.hour ?? a.bucket ?? ""),
        rate: total > 0 ? (flagged / total) * 100 : NaN,
        fraud: flagged,
        genuine: Math.max(0, total - flagged),
      };
    })
    .filter((p) => Number.isFinite(p.rate));
}

export function detectSpikes(series, { window = SPIKE_WINDOW, threshold = SPIKE_THRESHOLD } = {}) {
  return series.map((p, i) => {
    const prev = series.slice(Math.max(0, i - window), i).map((x) => x.rate);
    if (prev.length < MIN_BASELINE) return { ...p, baseline: null, z: null, spike: false };
    const mean = prev.reduce((a, b) => a + b, 0) / prev.length;
    const variance = prev.reduce((a, b) => a + (b - mean) ** 2, 0) / prev.length;
    const sd = Math.sqrt(variance);
    const z = sd > 0 ? (p.rate - mean) / sd : 0;
    return { ...p, baseline: mean, z, spike: z > threshold };
  });
}
