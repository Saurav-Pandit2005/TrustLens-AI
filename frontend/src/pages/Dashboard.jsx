import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Cpu,
  Gauge,
  Globe,
  Laptop,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "../components/ChartCard";
import { SpotlightLayer } from "../components/PointerField";
import Button from "../components/Button";
import RiskBadge from "../components/RiskBadge";
import { RiskBar } from "../components/RiskScore";
import ErrorState, { EmptyState } from "../components/ErrorState";
import { Skeleton } from "../components/Loading";
import { useAuth } from "../context/AuthContext";
import { useApi } from "../hooks/useApi";
import {
  getAnalytics,
  getDashboardSummary,
  getTransactionById,
  getTransactions,
  normalizeAnalysisResponse,
} from "../services/fraudApi";
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateTime,
  formatNumber,
  riskLevelFromScore,
  toRiskLevelLabel,
  toStatusLabel,
} from "../utils/format";
import { cn } from "../utils/cn";

/* Palette — matched to TrustLens logo (cyan + lime) + risk severity */
const C = {
  safe: "#a3e635",
  suspicious: "#fbbf24",
  fraud: "#fb4b5b",
  lens: "#22d3ee",
  emerald: "#34d399",
};
const LEVEL_HEX = { Low: C.safe, Medium: C.suspicious, High: C.fraud };
const AXIS = {
  stroke: "#475569",
  fontSize: 11,
  tickLine: false,
  axisLine: false,
  fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
};

const show = (value, formatter = formatNumber) =>
  value === null || value === undefined ? "—" : formatter(value);

/* ------------------------------------------------------------------ */
/*  Shared panel & tile wrappers (spotlight + corner marks via CSS)    */
/* ------------------------------------------------------------------ */

function Panel({ kicker, title, subtitle, action, children, className, bodyClassName }) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border border-white/[0.07] bg-ink-900 p-5 lg:p-6",
        className
      )}
    >
      <SpotlightLayer />
      {(kicker || title || action) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {kicker && (
              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                {kicker}
              </p>
            )}
            {title && <h3 className="font-display text-base font-bold text-white">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

function SegmentedTabs({ options, value, onChange }) {
  return (
    <div className="inline-flex rounded-[3px] border border-[#232a32] bg-[#050506]/70 p-0.5">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={cn(
              "rounded-[2px] px-2.5 py-1 font-mono text-[11px] font-medium transition-colors",
              active
                ? "bg-gradient-to-r from-cyan-400/20 to-lime-400/20 text-white shadow-[inset_0_0_0_1px_rgba(34,211,238,0.35)]"
                : "text-slate-400 hover:text-slate-200"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5 font-mono text-[11px]">
          <span className="h-2 w-2 rounded-[2px]" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

const TONES = {
  lens: {
    icon: "bg-cyan-400/12 text-cyan-300 ring-1 ring-cyan-400/25",
    bar: C.lens,
    accent: "text-cyan-300",
  },
  fraud: {
    icon: "bg-rose-500/12 text-rose-300 ring-1 ring-rose-500/25",
    bar: C.fraud,
    accent: "text-rose-300",
  },
  review: {
    icon: "bg-amber-400/12 text-amber-300 ring-1 ring-amber-400/25",
    bar: C.suspicious,
    accent: "text-amber-300",
  },
  safe: {
    icon: "bg-lime-400/12 text-lime-400 ring-1 ring-lime-400/25",
    bar: C.safe,
    accent: "text-lime-400",
  },
};

function Tile({ icon: Icon, kicker, label, value, badge, note, tone = "lens", share, loading, valueClass }) {
  const t = TONES[tone] ?? TONES.lens;
  const pct = Math.min(100, Math.max(0, share ?? 0));
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-white/[0.07] bg-ink-900 p-5 transition-transform duration-200 hover:-translate-y-0.5">
      <SpotlightLayer />
      <div className="flex items-start justify-between gap-3">
        <div>
          {kicker && (
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">{kicker}</p>
          )}
          <p className="mt-1 text-sm font-medium text-slate-300">{label}</p>
        </div>
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", t.icon)}>
          <Icon className="h-4.5 w-4.5" />
        </span>
      </div>

      {loading ? (
        <Skeleton className="mt-4 h-9 w-28" />
      ) : (
        <div className="mt-4 flex items-baseline justify-between gap-2">
          <p className={cn("font-display text-[32px] font-extrabold leading-none tabular-nums text-white", valueClass)}>
            {value}
          </p>
          {badge && (
            <span className={cn("rounded-[3px] border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[11px]", t.accent)}>
              {badge}
            </span>
          )}
        </div>
      )}

      <p className="mt-2.5 min-h-[18px] text-xs text-slate-500">{loading ? "" : note}</p>

      <div className="mt-4 flex items-center gap-2.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${pct}%`, background: t.bar }}
          />
        </div>
        <span className="font-mono text-[10px] tabular-nums text-slate-500">{Math.round(pct)}%</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Custom precision SVG / telemetry visuals                           */
/* ------------------------------------------------------------------ */

const METER_SLOTS = 20;

/** Clean segmented equalizer-bar breakdown (replaces circular donut). */
function OutcomeMeters({ total, safe, suspicious, fraud, safePct, suspPct, fraudPct }) {
  const rows = [
    { key: "safe", label: "Safe", hint: "Cleared", color: C.safe, value: safe, pct: safePct },
    { key: "susp", label: "Suspicious", hint: "Escalated", color: C.suspicious, value: suspicious, pct: suspPct },
    { key: "fraud", label: "Fraud", hint: "Confirmed", color: C.fraud, value: fraud, pct: fraudPct },
  ];

  const cleanShare = safePct ?? 0;
  const flaggedShare = total > 0 ? Math.max(0, 100 - cleanShare) : 0;

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      {/* Top total + clean/flagged split bar */}
      <div className="rounded-[4px] border border-white/[0.07] bg-white/[0.02] p-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Total scored</p>
            <p className="mt-1 font-display text-3xl font-extrabold leading-none tabular-nums text-white">
              {total > 0 ? formatNumber(total) : "—"}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Clean rate</p>
            <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-lime-400">
              {safePct === undefined ? "—" : `${safePct.toFixed(1)}%`}
            </p>
          </div>
        </div>

        <div className="mt-3 flex h-1.5 w-full gap-0.5 overflow-hidden rounded-[2px] bg-white/[0.05]">
          <div
            className="h-full transition-all duration-700"
            style={{ width: `${cleanShare}%`, background: C.safe }}
          />
          <div
            className="h-full transition-all duration-700"
            style={{ width: `${flaggedShare}%`, background: C.suspicious }}
          />
        </div>
      </div>

      {/* Segmented signal bars per outcome */}
      <div className="space-y-2.5">
        {rows.map((row) => {
          const pct = Math.min(100, Math.max(0, row.pct ?? 0));
          const litCount = row.value > 0 ? Math.max(1, Math.round((pct / 100) * METER_SLOTS)) : 0;
          return (
            <div
              key={row.key}
              className="rounded-[4px] border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 transition-colors hover:border-white/15"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: row.color }} />
                  <span className="font-medium text-slate-200">{row.label}</span>
                  <span className="font-mono text-[10px] text-slate-500">· {row.hint}</span>
                </div>
                <div className="flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-sm font-semibold text-white">{show(row.value)}</span>
                  <span className="w-12 text-right text-[11px] text-slate-400">
                    {row.pct === undefined ? "—" : `${row.pct.toFixed(1)}%`}
                  </span>
                </div>
              </div>

              <div className="mt-2 flex gap-1" aria-hidden="true">
                {Array.from({ length: METER_SLOTS }, (_, i) => {
                  const lit = i < litCount;
                  return (
                    <span
                      key={i}
                      className="h-2 flex-1 rounded-[1px] transition-colors duration-300"
                      style={{
                        background: lit ? row.color : "rgba(255,255,255,0.06)",
                        opacity: lit ? 0.9 : 1,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Precision half-circle risk gauge with tick marks & risk-zone bands. */
function ScoreGauge({ score, color }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setV(score ?? 0), 60);
    return () => clearTimeout(t);
  }, [score]);
  const len = Math.PI * 80;
  const d = "M 20 100 A 80 80 0 0 1 180 100";

  // 11 radial ticks along the upper semicircle (0, 10, ..., 100)
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const angle = Math.PI - (i / 10) * Math.PI;
    const x1 = 100 + Math.cos(angle) * 63;
    const y1 = 100 - Math.sin(angle) * 63;
    const x2 = 100 + Math.cos(angle) * 68;
    const y2 = 100 - Math.sin(angle) * 68;
    return { x1, y1, x2, y2, i };
  });

  return (
    <div className="relative mx-auto w-full max-w-[250px]">
      <svg viewBox="0 0 200 116" className="w-full" role="img" aria-label={`Risk score ${score ?? "unknown"} out of 100`}>
        <path d={d} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="13" strokeLinecap="round" />
        {ticks.map((tk) => (
          <line
            key={tk.i}
            x1={tk.x1}
            y1={tk.y1}
            x2={tk.x2}
            y2={tk.y2}
            stroke={tk.i >= 7 ? "rgba(251,75,91,0.45)" : tk.i >= 4 ? "rgba(251,191,36,0.35)" : "rgba(163,230,53,0.35)"}
            strokeWidth={tk.i % 5 === 0 ? 1.6 : 1}
          />
        ))}
        <path
          className="ring-arc"
          d={d}
          fill="none"
          stroke={color}
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={`${(len * v) / 100} ${len}`}
          style={{ filter: `drop-shadow(0 0 8px ${color}55)` }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <span className="font-display text-5xl font-extrabold leading-none tabular-nums text-white">
          {score ?? "—"}
        </span>
        <span className="ml-1 font-mono text-xs text-slate-500">/100</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [selectedId, setSelectedId] = useState(null);
  const [chartTab, setChartTab] = useState("activity");
  const [hotspotTab, setHotspotTab] = useState("locations");
  const [tableFilter, setTableFilter] = useState("all");

  const summaryQuery = useApi(({ signal }) => getDashboardSummary({ signal }), []);
  const analyticsQuery = useApi(({ signal }) => getAnalytics({ signal }), []);
  const recentQuery = useApi(
    ({ signal }) => getTransactions({ limit: 20, pageSize: 20, sort: "date_desc" }, { signal }),
    []
  );

  const stats = summaryQuery.data;
  const charts = analyticsQuery.data;
  const latest = useMemo(() => recentQuery.data?.items ?? [], [recentQuery.data]);

  const queue = useMemo(
    () =>
      latest
        .filter((t) => {
          const s = toStatusLabel(t.status);
          return s === "Suspicious" || s === "Fraud";
        })
        .slice(0, 5),
    [latest]
  );

  const filteredRecent = useMemo(() => {
    const base =
      tableFilter === "flagged"
        ? latest.filter((t) => {
            const s = toStatusLabel(t.status);
            return s === "Suspicious" || s === "Fraud";
          })
        : tableFilter === "safe"
          ? latest.filter((t) => toStatusLabel(t.status) === "Safe")
          : latest;
    return base.slice(0, 6);
  }, [latest, tableFilter]);

  const activeId = selectedId ?? (queue[0] ?? latest[0])?.id ?? null;
  const selected = latest.find((t) => t.id === activeId) ?? null;

  const detailQuery = useApi(
    ({ signal }) => getTransactionById(activeId, { signal }),
    [activeId],
    { enabled: Boolean(activeId) }
  );

  const analysis = useMemo(() => {
    const d = detailQuery.data;
    if (!d?.raw || d.id !== activeId) return null;
    try {
      return normalizeAnalysisResponse(d.raw, {});
    } catch {
      return null;
    }
  }, [detailQuery.data, activeId]);

  const retryAll = useCallback(() => {
    summaryQuery.refetch();
    analyticsQuery.refetch();
    recentQuery.refetch();
  }, [summaryQuery, analyticsQuery, recentQuery]);

  const refreshing = summaryQuery.loading || analyticsQuery.loading || recentQuery.loading;

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  const total = stats?.totalTransactions ?? 0;
  const pct = (part) =>
    total && part !== null && part !== undefined ? (part / total) * 100 : undefined;
  const safePct = pct(stats?.safeTransactions);
  const suspPct = pct(stats?.suspiciousTransactions);
  const fraudPct = pct(stats?.fraudDetected);

  const riskScore =
    stats?.overallRiskScore === null || stats?.overallRiskScore === undefined
      ? null
      : Math.round(stats.overallRiskScore);
  const riskLevel = riskScore === null ? null : riskLevelFromScore(riskScore);

  /* ---- Chart datasets (100% real backend data) ---- */
  const activity = useMemo(
    () =>
      (charts?.transactionActivity ?? []).map((a) => {
        const tx = Number(a.transactions ?? a.total ?? 0);
        const fl = Number(a.flagged ?? a.fraud ?? 0);
        return {
          time: a.time ?? a.hour ?? a.bucket,
          transactions: tx,
          flagged: fl,
          safe: Math.max(tx - fl, 0),
          rate: tx > 0 ? Math.round((fl / tx) * 1000) / 10 : 0,
        };
      }),
    [charts]
  );

  const hourly = useMemo(
    () =>
      (charts?.hourlyRisk ?? []).map((h) => ({
        hour: h.hour ?? `${String(h._id ?? 0).padStart(2, "0")}:00`,
        avgRisk: Math.round(Number(h.avg_risk ?? h.avgRisk ?? 0) * 10) / 10,
        volume: Number(h.volume ?? 0),
      })),
    [charts]
  );

  const byType = useMemo(
    () =>
      (charts?.volumeByType ?? []).slice(0, 6).map((t) => ({
        type: t.type ?? t._id ?? "Other",
        volume: Number(t.volume ?? 0),
        fraud: Number(t.fraud ?? 0),
      })),
    [charts]
  );

  const locationRisk = useMemo(
    () =>
      (charts?.locationRisk ?? []).slice(0, 5).map((l) => ({
        name: l.location ?? "Unknown",
        risk: Math.round(Number(l.risk ?? l.avgRisk ?? 0)),
        fraud: Number(l.fraud ?? 0),
        volume: Number(l.transactions ?? l.volume ?? 0),
      })),
    [charts]
  );

  const deviceRisk = useMemo(
    () =>
      (charts?.deviceRisk ?? []).slice(0, 5).map((d) => ({
        name: d.device ?? "Unknown",
        risk: Math.round(Number(d.risk ?? d.avgRisk ?? 0)),
        volume: Number(d.transactions ?? d.volume ?? 0),
      })),
    [charts]
  );

  const topMerchants = useMemo(
    () =>
      (charts?.topMerchants ?? []).slice(0, 5).map((m) => ({
        name: m.merchant ?? m.name ?? "Unknown",
        risk: Math.round(Number(m.risk ?? m.avgRisk ?? 0)),
        fraud: Number(m.fraud ?? 0),
        volume: Number(m.transactions ?? m.volume ?? 0),
      })),
    [charts]
  );

  /* ---- Insight panel values ---- */
  const insightScore = selected?.riskScore ?? analysis?.riskScore ?? null;
  const insightLevel =
    selected?.riskLevel ??
    analysis?.riskLevel ??
    (insightScore === null ? null : toRiskLevelLabel(riskLevelFromScore(insightScore)));
  const insightColor = LEVEL_HEX[insightLevel] ?? C.lens;
  const insightStatus = selected ? toStatusLabel(selected.status) : null;
  const factors = (analysis?.factors ?? []).slice(0, 4);
  const maxImpact = Math.max(0.0001, ...factors.map((f) => f.impact));
  // Rules/factors live on the single-transaction response (the list endpoint omits them).
  const triggeredRules = analysis?.triggeredRules ?? [];

  return (
    <div className="flex flex-col gap-5">
      {/* ---------------- Command Hero ---------------- */}
      <header className="tl-static-panel relative rounded-2xl border border-white/[0.07] bg-ink-900 p-6 lg:p-7">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-[3px] border border-lime-400/25 bg-lime-400/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-lime-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime-400" />
                Live Console
              </span>
              <span className="font-mono text-xs text-slate-400">
                {greeting}, {user?.name?.split(" ")[0] ?? "Analyst"}
              </span>
            </div>

            <h1 className="mt-3 font-display text-[28px] font-extrabold leading-[1.12] text-white sm:text-[38px]">
              Spot fraud before <span className="text-brand-gradient">the money moves.</span>
            </h1>

            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-400">
              {summaryQuery.loading
                ? "Loading live figures from the risk engine…"
                : stats
                  ? stats.flaggedAmount != null
                    ? `${formatCurrency(stats.flaggedAmount)} flagged as fraud across ${show(stats.totalTransactions)} scored transactions${stats.blockedAmount ? ` · ${formatCurrency(stats.blockedAmount)} auto-blocked` : ""}.`
                    : `${show(stats.totalTransactions)} transactions scored so far.`
                  : "Live transaction metrics are served by the TrustLens backend."}
            </p>

            {/* Telemetry strip (real summary values) */}
            {stats && (
              <div className="mt-5 grid max-w-3xl grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  [
                    "Total volume",
                    stats.totalAmount != null ? formatCompactCurrency(stats.totalAmount) : "—",
                    stats.totalAmount != null ? formatCurrency(stats.totalAmount) : undefined,
                    "text-slate-100",
                  ],
                  [
                    "Blocked value",
                    stats.blockedAmount != null ? formatCompactCurrency(stats.blockedAmount) : "—",
                    stats.blockedAmount != null ? formatCurrency(stats.blockedAmount) : undefined,
                    "text-rose-300",
                  ],
                  ["High risk", show(stats.highRiskTransactions), undefined, "text-amber-300"],
                  ["Critical (80+)", show(stats.criticalRiskTransactions), undefined, "text-rose-400"],
                ].map(([k, v, full, cls]) => (
                  <div
                    key={k}
                    title={full}
                    className="min-w-0 rounded-[4px] border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                  >
                    <p className="truncate font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">{k}</p>
                    <p className={cn("mt-1 truncate font-mono text-sm font-semibold tabular-nums", cls)}>{v}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button icon={ScanSearch} onClick={() => navigate("/transaction-check")}>
                Check a transaction
              </Button>
              <Button variant="secondary" icon={TrendingUp} onClick={() => navigate("/analytics")}>
                Open analytics
              </Button>
              <Button variant="ghost" icon={RefreshCw} onClick={retryAll} disabled={refreshing}>
                Refresh
              </Button>
            </div>
          </div>

          {/* Shield emblem */}
          <div className="relative hidden h-44 w-44 shrink-0 items-center justify-center lg:flex" aria-hidden="true">
            <span className="absolute inset-0 rounded-full border border-cyan-400/15" />
            <span className="absolute inset-5 rounded-full border border-dashed border-lime-400/20" />
            <span className="absolute h-24 w-24 rounded-full bg-cyan-400/20 blur-3xl" />
            <img
              src="/trustlens-mark.png"
              alt=""
              className="relative h-28 w-auto drop-shadow-[0_10px_30px_rgba(56,213,240,0.35)]"
              draggable={false}
            />
          </div>
        </div>
      </header>

      {/* ---------------- KPI tiles ---------------- */}
      {summaryQuery.error ? (
        <ErrorState error={summaryQuery.error} onRetry={retryAll} />
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Tile
            kicker="THROUGHPUT"
            icon={ScanSearch}
            tone="lens"
            label="Total transactions"
            value={show(stats?.totalTransactions)}
            badge={safePct === undefined ? undefined : `${safePct.toFixed(0)}% safe`}
            note={`${show(stats?.safeTransactions)} cleared without escalation`}
            share={safePct}
            loading={summaryQuery.loading}
          />
          <Tile
            kicker="INTERCEPTED"
            icon={ShieldAlert}
            tone="fraud"
            label="Fraud detected"
            value={show(stats?.fraudDetected)}
            badge={
              stats?.blockedAmount !== null && stats?.blockedAmount !== undefined
                ? formatCompactCurrency(stats.blockedAmount)
                : undefined
            }
            note={fraudPct === undefined ? "—" : `${fraudPct.toFixed(1)}% confirmed fraud rate`}
            share={fraudPct}
            loading={summaryQuery.loading}
          />
          <Tile
            kicker="MODEL SCORE"
            icon={Gauge}
            tone={riskLevel === "High" ? "fraud" : riskLevel === "Medium" ? "review" : "safe"}
            label="Average risk score"
            value={riskScore === null ? "—" : `${riskScore}/100`}
            badge={riskLevel ? `${riskLevel} band` : undefined}
            note={
              stats?.highRiskTransactions != null
                ? `${formatNumber(stats.highRiskTransactions)} transactions scored ≥ 70`
                : "Mean hybrid score across portfolio"
            }
            share={riskScore ?? 0}
            loading={summaryQuery.loading}
          />
          <Tile
            kicker="REVIEW QUEUE"
            icon={AlertTriangle}
            tone="review"
            label="Flagged / suspicious"
            value={show(stats?.suspiciousTransactions)}
            badge={suspPct === undefined ? undefined : `${suspPct.toFixed(1)}%`}
            note={
              stats?.avgFraudProbability != null
                ? `Avg ML probability ${(stats.avgFraudProbability * 100).toFixed(1)}%`
                : "Held or flagged by hybrid engine"
            }
            share={suspPct}
            loading={summaryQuery.loading}
          />
        </section>
      )}

      {/* ---------------- Multi-mode Signal Chart · Outcomes · Hotspots ---------------- */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,0.95fr)_minmax(0,1.1fr)]">
        <Panel
          className="md:col-span-2 xl:col-span-1"
          kicker="SIGNAL TELEMETRY"
          title={
            chartTab === "activity"
              ? "Transaction activity & fraud rate"
              : chartTab === "hourly"
                ? "Hourly risk curve"
                : "Volume & fraud by channel"
          }
          subtitle={
            chartTab === "activity"
              ? "Daily scored volume vs flagged alerts with fraud rate overlay"
              : chartTab === "hourly"
                ? "Average hybrid risk score across hours of the day"
                : "Transaction distribution and fraud concentration by type"
          }
          action={
            <SegmentedTabs
              value={chartTab}
              onChange={setChartTab}
              options={[
                { id: "activity", label: "Activity" },
                { id: "hourly", label: "Hourly" },
                { id: "channels", label: "Channels" },
              ]}
            />
          }
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {chartTab === "activity" && (
              <Legend
                items={[
                  { label: "Total txns", color: C.lens },
                  { label: "Flagged", color: C.fraud },
                  { label: "Fraud %", color: C.suspicious },
                ]}
              />
            )}
            {chartTab === "hourly" && (
              <Legend
                items={[
                  { label: "Avg risk score", color: C.lens },
                  { label: "High-risk threshold (70)", color: C.fraud },
                ]}
              />
            )}
            {chartTab === "channels" && (
              <Legend
                items={[
                  { label: "Volume", color: C.lens },
                  { label: "Fraud", color: C.fraud },
                ]}
              />
            )}
          </div>

          <div className="h-[270px] w-full">
            {analyticsQuery.loading ? (
              <Skeleton className="h-full w-full" />
            ) : analyticsQuery.error ? (
              <ErrorState error={analyticsQuery.error} onRetry={analyticsQuery.refetch} />
            ) : chartTab === "activity" ? (
              activity.length === 0 ? (
                <EmptyState title="No activity data returned" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={activity} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
                    <defs>
                      <linearGradient id="gradTxDash" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C.lens} stopOpacity={0.32} />
                        <stop offset="100%" stopColor={C.lens} stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradFlagDash" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C.fraud} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={C.fraud} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="time" {...AXIS} minTickGap={18} />
                    <YAxis yAxisId="left" {...AXIS} />
                    <YAxis yAxisId="right" orientation="right" {...AXIS} domain={[0, 100]} unit="%" width={38} />
                    <Tooltip content={<ChartTooltip />} cursor={{ stroke: C.lens, strokeOpacity: 0.3 }} />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="transactions"
                      stroke={C.lens}
                      strokeWidth={2}
                      fill="url(#gradTxDash)"
                      name="Total txns"
                    />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="flagged"
                      stroke={C.fraud}
                      strokeWidth={2}
                      fill="url(#gradFlagDash)"
                      name="Flagged"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="rate"
                      stroke={C.suspicious}
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      dot={false}
                      name="Fraud rate %"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )
            ) : chartTab === "hourly" ? (
              hourly.length === 0 ? (
                <EmptyState title="No hourly risk data yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={hourly} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                    <defs>
                      <linearGradient id="gradHourDash" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C.lens} stopOpacity={0.32} />
                        <stop offset="100%" stopColor={C.lens} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="hour" {...AXIS} />
                    <YAxis {...AXIS} domain={[0, 100]} />
                    <Tooltip content={<ChartTooltip />} cursor={{ stroke: C.lens, strokeOpacity: 0.3 }} />
                    <ReferenceLine
                      y={70}
                      stroke={C.fraud}
                      strokeDasharray="4 4"
                      label={{ value: "High risk (70)", fill: C.fraud, fontSize: 10, position: "insideTopRight" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="avgRisk"
                      stroke={C.lens}
                      strokeWidth={2}
                      fill="url(#gradHourDash)"
                      name="Avg risk"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )
            ) : byType.length === 0 ? (
              <EmptyState title="No channel breakdown yet" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byType} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="type" {...AXIS} interval={0} tick={{ ...AXIS, fontSize: 10 }} />
                  <YAxis {...AXIS} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="volume" fill={C.lens} radius={[3, 3, 0, 0]} name="Volume" maxBarSize={28} />
                  <Bar dataKey="fraud" fill={C.fraud} radius={[3, 3, 0, 0]} name="Fraud" maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel kicker="CLASSIFICATION" title="Outcomes" subtitle="Classification share across scored volume">
          {summaryQuery.loading ? (
            <Skeleton className="h-[290px] w-full" />
          ) : summaryQuery.error ? (
            <EmptyState title="No outcome data" />
          ) : (
            <OutcomeMeters
              total={total}
              safe={stats?.safeTransactions}
              suspicious={stats?.suspiciousTransactions}
              fraud={stats?.fraudDetected}
              safePct={safePct}
              suspPct={suspPct}
              fraudPct={fraudPct}
            />
          )}
        </Panel>

        <Panel
          kicker="RISK VECTORS"
          title="Threat hotspots"
          subtitle="Highest average risk scores"
          action={
            <SegmentedTabs
              value={hotspotTab}
              onChange={setHotspotTab}
              options={[
                { id: "locations", label: "Geo" },
                { id: "devices", label: "Device" },
                { id: "merchants", label: "Merchant" },
              ]}
            />
          }
        >
          {analyticsQuery.loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : analyticsQuery.error ? (
            <ErrorState compact error={analyticsQuery.error} onRetry={analyticsQuery.refetch} />
          ) : (() => {
              const rows =
                hotspotTab === "locations"
                  ? locationRisk
                  : hotspotTab === "devices"
                    ? deviceRisk
                    : topMerchants;
              const Icon = hotspotTab === "locations" ? Globe : hotspotTab === "devices" ? Laptop : Cpu;

              if (rows.length === 0) {
                return (
                  <EmptyState
                    icon={Icon}
                    title={`No ${hotspotTab} signals yet`}
                    hint="Score transactions to populate risk vectors."
                  />
                );
              }

              return (
                <ul className="space-y-3.5">
                  {rows.map((item) => {
                    const barColor =
                      item.risk >= 70 ? C.fraud : item.risk >= 40 ? C.suspicious : C.safe;
                    return (
                      <li key={item.name} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2 font-medium text-slate-200">
                            <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                            {item.volume} tx
                            {item.fraud ? <span className="text-rose-400"> · {item.fraud} fraud</span> : null}
                            {" · "}
                            <span style={{ color: barColor }} className="font-semibold">
                              {item.risk}
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${Math.min(100, Math.max(4, item.risk))}%`,
                              background: barColor,
                            }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              );
            })()}
        </Panel>
      </section>

      {/* ---------------- Needs review · Recent transactions · AI risk inspector ---------------- */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,1.05fr)]">
        <Panel
          kicker="PRIORITY TRIAGE"
          title="Needs review"
          subtitle="Flagged & suspicious activity"
          action={
            <Button variant="ghost" size="sm" icon={ArrowUpRight} onClick={() => navigate("/history")}>
              All
            </Button>
          }
          bodyClassName="-mx-2"
        >
          {recentQuery.loading ? (
            <div className="space-y-2 px-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : recentQuery.error ? (
            <div className="px-2">
              <ErrorState compact error={recentQuery.error} onRetry={recentQuery.refetch} />
            </div>
          ) : queue.length === 0 ? (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2 px-6 text-center">
              <ShieldCheck className="h-8 w-8 text-lime-400" />
              <p className="text-sm font-semibold text-slate-200">Queue clear</p>
              <p className="text-xs text-slate-500">None of the latest {latest.length} transactions were flagged.</p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {queue.map((t) => {
                const status = toStatusLabel(t.status);
                const isSelected = t.id === activeId;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-[4px] px-2.5 py-3 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60",
                        isSelected && "bg-cyan-400/[0.08] shadow-[inset_2px_0_0_#22d3ee]"
                      )}
                    >
                      <span
                        className="h-9 w-1 shrink-0 rounded-full"
                        style={{ background: status === "Fraud" ? C.fraud : C.suspicious }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-xs font-medium text-cyan-300">{t.id}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {[t.type, t.location].filter(Boolean).join(" · ") || formatDateTime(t.date)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <p className="font-mono text-xs font-semibold tabular-nums text-white">
                          {formatCurrency(t.amount, t.currency)}
                        </p>
                        <RiskBadge value={status} type="status" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          kicker="LIVE STREAM"
          title="Recent transactions"
          subtitle="Click any row to load its SHAP explanation"
          action={
            <div className="flex items-center gap-2">
              <SegmentedTabs
                value={tableFilter}
                onChange={setTableFilter}
                options={[
                  { id: "all", label: "All" },
                  { id: "flagged", label: "Flagged" },
                  { id: "safe", label: "Safe" },
                ]}
              />
              <Button variant="ghost" size="sm" icon={ArrowUpRight} onClick={() => navigate("/history")}>
                All
              </Button>
            </div>
          }
        >
          {recentQuery.loading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : recentQuery.error ? (
            <ErrorState error={recentQuery.error} onRetry={recentQuery.refetch} />
          ) : filteredRecent.length === 0 ? (
            <EmptyState icon={Activity} title="No matching transactions" hint="Try switching the stream filter." />
          ) : (
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs text-slate-500">
                    <th className="px-3 pb-3 font-medium">Transaction</th>
                    <th className="px-3 pb-3 font-medium">Amount</th>
                    <th className="px-3 pb-3 font-medium">Score</th>
                    <th className="px-3 pb-3 font-medium">Verdict</th>
                    <th className="px-3 pb-3 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredRecent.map((t) => {
                    const isActive = t.id === activeId;
                    return (
                      <tr
                        key={t.id}
                        tabIndex={0}
                        onClick={() => setSelectedId(t.id)}
                        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSelectedId(t.id)}
                        aria-selected={isActive}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-white/[0.035] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400/60",
                          isActive && "bg-cyan-400/[0.07]"
                        )}
                      >
                        <td className="px-3 py-3">
                          <p className="font-mono text-xs font-medium text-cyan-300">{t.id}</p>
                          {(t.merchant || t.device) && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {[t.merchant, t.device].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs font-semibold tabular-nums text-white">
                          {formatCurrency(t.amount, t.currency)}
                        </td>
                        <td className="px-3 py-3">
                          {t.riskScore === null || t.riskScore === undefined ? (
                            <span className="text-xs text-slate-600">—</span>
                          ) : (
                            <RiskBar score={t.riskScore} />
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <RiskBadge value={toStatusLabel(t.status)} type="status" />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-400">
                          {formatDateTime(t.date)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel
          kicker="EXPLAINABLE AI"
          title="AI risk inspector"
          subtitle={selected ? `Inspecting ${selected.id}` : "Select any transaction"}
          action={
            selected && (
              <Button
                variant="ghost"
                size="sm"
                icon={ArrowUpRight}
                onClick={() => navigate("/history", { state: { focusId: selected.id } })}
              >
                Details
              </Button>
            )
          }
        >
          {recentQuery.loading ? (
            <Skeleton className="h-[320px] w-full" />
          ) : !selected ? (
            <EmptyState title="No transaction selected" hint="Select a row in the table to see its analysis." />
          ) : (
            <div className="flex flex-col gap-4">
              <ScoreGauge score={insightScore} color={insightColor} />

              <div className="flex flex-wrap items-center justify-center gap-2">
                {insightLevel && <RiskBadge value={insightLevel} size="md" />}
                {insightStatus && <RiskBadge value={insightStatus} type="status" size="md" />}
              </div>

              <dl className="grid grid-cols-2 divide-x divide-white/[0.07] rounded-[4px] border border-white/[0.07] bg-white/[0.02] py-2.5 text-center">
                <div className="px-3">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">Confidence</dt>
                  <dd className="mt-1 font-mono text-base font-bold text-white">
                    {detailQuery.loading
                      ? "…"
                      : analysis?.confidence !== null && analysis?.confidence !== undefined
                        ? `${analysis.confidence}%`
                        : "—"}
                  </dd>
                </div>
                <div className="min-w-0 px-3" title={formatCurrency(selected.amount, selected.currency)}>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">Amount</dt>
                  <dd className="mt-1 truncate font-mono text-base font-bold text-white">
                    {formatCompactCurrency(selected.amount, selected.currency)}
                  </dd>
                </div>
              </dl>

              {triggeredRules.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {triggeredRules.slice(0, 3).map((r, idx) => {
                    const label = typeof r === "string" ? r : r.rule ?? r.name ?? "Rule";
                    return (
                      <span
                        key={`${label}-${idx}`}
                        className="rounded-[3px] border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-300"
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              )}

              <div>
                <h4 className="font-mono text-[11px] uppercase tracking-[0.1em] text-slate-400">
                  SHAP feature drivers
                </h4>
                {detailQuery.loading ? (
                  <div className="mt-3 space-y-2.5">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="h-6 w-full" />
                    ))}
                  </div>
                ) : detailQuery.error ? (
                  <ErrorState compact className="mt-3" error={detailQuery.error} onRetry={detailQuery.refetch} />
                ) : factors.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No feature contributions returned for this transaction.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {factors.map((f) => (
                      <li key={f.label} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                        <span className="truncate text-xs text-slate-300">{f.label}</span>
                        <span className={cn("font-mono text-[11px] tabular-nums", f.direction === "down" ? "text-lime-300" : "text-slate-400")}>
                          {f.direction === "down" ? "↓" : "↑"} {f.impact.toFixed(1)}%
                        </span>
                        <div className="col-span-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{ width: `${(f.impact / maxImpact) * 100}%`, background: insightColor }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </Panel>
      </section>
    </div>
  );
}
