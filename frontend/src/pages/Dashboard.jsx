import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpRight,
  Gauge,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "../components/ChartCard";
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
  formatCurrency,
  formatDateTime,
  formatNumber,
  riskLevelFromScore,
  toRiskLevelLabel,
  toStatusLabel,
} from "../utils/format";
import { cn } from "../utils/cn";

/* Palette — from the TrustLens logo (cyan + lime) plus risk colours */
const C = { safe: "#a3e635", suspicious: "#fbbf24", fraud: "#fb4b5b", lens: "#38d5f0" };
const LEVEL_HEX = { Low: C.safe, Medium: C.suspicious, High: C.fraud };
const LEVEL_TEXT = { Low: "text-lime-400", Medium: "text-amber-300", High: "text-rose-300" };
const AXIS = { stroke: "#5b6877", fontSize: 11, tickLine: false, axisLine: false };

/** Render a metric only when the backend actually supplied it. */
const show = (value, formatter = formatNumber) =>
  value === null || value === undefined ? "—" : formatter(value);

/* ------------------------------------------------------------------ */
/*  Building blocks                                                    */
/* ------------------------------------------------------------------ */

function Panel({ title, subtitle, action, children, className, bodyClassName }) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border border-white/[0.07] bg-ink-900 p-5 lg:p-6",
        className
      )}
    >
      {(title || action) && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

function Legend({ items }) {
  return (
    <div className="flex items-center gap-4 text-xs text-slate-400">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

const TONES = {
  lens: { icon: "bg-cyan-400/12 text-cyan-300", bar: C.lens },
  fraud: { icon: "bg-rose-500/12 text-rose-300", bar: C.fraud },
  review: { icon: "bg-amber-400/12 text-amber-300", bar: C.suspicious },
  safe: { icon: "bg-lime-400/12 text-lime-400", bar: C.safe },
};

/** KPI tile: icon, label, big value, one line of context, thin share bar. */
function Tile({ icon: Icon, label, value, note, tone = "lens", share, loading, valueClass }) {
  const t = TONES[tone];
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-white/[0.07] bg-ink-900 p-5">
      <div className="flex items-center gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", t.icon)}>
          <Icon className="h-5 w-5" />
        </span>
        <p className="text-sm font-medium text-slate-400">{label}</p>
      </div>
      {loading ? (
        <Skeleton className="mt-5 h-9 w-28" />
      ) : (
        <p className={cn("mt-5 font-display text-[34px] font-extrabold leading-none tabular-nums text-white", valueClass)}>
          {value}
        </p>
      )}
      <p className="mt-2 min-h-[20px] text-sm text-slate-500">{loading ? "" : note}</p>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${Math.min(100, Math.max(0, share ?? 0))}%`, background: t.bar }}
        />
      </div>
    </div>
  );
}

/** One ring holding the whole population: safe / suspicious / fraud. Draws in once. */
function LensRing({ parts, total, size = 200, stroke = 16 }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 80);
    return () => clearTimeout(t);
  }, []);

  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const GAP = 5;

  let acc = 0;
  const arcs =
    total > 0
      ? parts.map((p) => {
          const frac = Math.max(0, p.value ?? 0) / total;
          const len = Math.max(0, frac * circ - (frac > 0 ? GAP : 0));
          const start = acc;
          acc += frac * circ;
          return { ...p, len, start };
        })
      : [];

  return (
    <div className="relative mx-auto shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="img"
        aria-label="Share of safe, suspicious and fraudulent transactions"
      >
        <circle cx={size / 2} cy={size / 2} r={r - stroke - 6} fill="none" stroke="rgba(56,213,240,0.14)" strokeWidth={1} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        {arcs.map((a) => (
          <circle
            key={a.key}
            className="ring-arc"
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth={stroke}
            strokeDasharray={`${ready ? a.len : 0} ${circ}`}
            strokeDashoffset={-a.start}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display font-extrabold leading-none tabular-nums text-white" style={{ fontSize: size * 0.17 }}>
          {total > 0 ? formatNumber(total) : "—"}
        </span>
        <span className="mt-1 text-xs text-slate-400">transactions</span>
      </div>
    </div>
  );
}

/** Half-circle gauge, 0–100. */
function ScoreGauge({ score, color }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setV(score ?? 0), 60);
    return () => clearTimeout(t);
  }, [score]);
  const len = Math.PI * 80;
  const d = "M 20 100 A 80 80 0 0 1 180 100";
  return (
    <div className="relative mx-auto w-full max-w-[250px]">
      <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={`Risk score ${score ?? "unknown"} out of 100`}>
        <path d={d} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="14" strokeLinecap="round" />
        <path
          className="ring-arc"
          d={d}
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${(len * v) / 100} ${len}`}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <span className="font-display text-5xl font-extrabold tabular-nums text-white">{score ?? "—"}</span>
        <span className="ml-1 text-sm text-slate-500">/ 100</span>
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

  // GET /api/v1/analytics/summary
  const summaryQuery = useApi(({ signal }) => getDashboardSummary({ signal }), []);
  // GET /api/v1/analytics  (charts)
  const analyticsQuery = useApi(({ signal }) => getAnalytics({ signal }), []);
  // GET /api/v1/transactions — newest first; feeds the review list and the table
  const recentQuery = useApi(
    ({ signal }) => getTransactions({ limit: 20, pageSize: 20, sort: "date_desc" }, { signal }),
    []
  );

  const stats = summaryQuery.data;
  const charts = analyticsQuery.data;
  const latest = recentQuery.data?.items ?? [];
  const recent = latest.slice(0, 6);
  const queue = latest
    .filter((t) => {
      const s = toStatusLabel(t.status);
      return s === "Suspicious" || s === "Fraud";
    })
    .slice(0, 5);

  // Transaction shown in "AI risk insight": the one clicked, else the newest flagged, else the newest.
  const activeId = selectedId ?? (queue[0] ?? latest[0])?.id ?? null;
  const selected = latest.find((t) => t.id === activeId) ?? null;

  // GET /api/v1/transactions/:id — detail incl. model explanation, when the backend provides it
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

  const ringParts = [
    { key: "safe", color: C.safe, value: stats?.safeTransactions ?? 0 },
    { key: "susp", color: C.suspicious, value: stats?.suspiciousTransactions ?? 0 },
    { key: "fraud", color: C.fraud, value: stats?.fraudDetected ?? 0 },
  ];

  const riskScore =
    stats?.overallRiskScore === null || stats?.overallRiskScore === undefined
      ? null
      : Math.round(stats.overallRiskScore);
  const riskLevel = riskScore === null ? null : riskLevelFromScore(riskScore);

  const activity = (charts?.transactionActivity ?? []).map((a) => ({
    time: a.time ?? a.hour ?? a.bucket,
    transactions: Number(a.transactions ?? a.total ?? 0),
    flagged: Number(a.flagged ?? a.fraud ?? 0),
  }));

  /* ---- insight panel values ---- */
  const insightScore = selected?.riskScore ?? analysis?.riskScore ?? null;
  const insightLevel =
    selected?.riskLevel ??
    analysis?.riskLevel ??
    (insightScore === null ? null : toRiskLevelLabel(riskLevelFromScore(insightScore)));
  const insightColor = LEVEL_HEX[insightLevel] ?? C.lens;
  const insightStatus = selected ? toStatusLabel(selected.status) : null;
  const factors = (analysis?.factors ?? []).slice(0, 4);
  const maxImpact = Math.max(0.0001, ...factors.map((f) => f.impact));

  return (
    <div className="flex flex-col gap-6">
      {/* ---------------- Hero ---------------- */}
      <header className="flex items-center justify-between gap-8 pb-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-400">
            {greeting}, {user?.name?.split(" ")[0] ?? "Analyst"}
          </p>
          <h1 className="mt-2 font-display text-[32px] font-extrabold leading-[1.1] text-white sm:text-[44px]">
            Spot fraud before <span className="text-cyan-300">the money moves.</span>
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-400">
            {summaryQuery.loading
              ? "Loading live figures from the risk engine…"
              : stats
                ? stats.blockedAmount !== null && stats.blockedAmount !== undefined
                  ? `${formatCurrency(stats.blockedAmount)} in flagged value held back across ${show(stats.totalTransactions)} scored transactions.`
                  : `${show(stats.totalTransactions)} transactions scored so far.`
                : "Live transaction metrics are served by the TrustLens AI backend."}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button icon={ScanSearch} onClick={() => navigate("/transaction-check")}>
              Check a transaction
            </Button>
            <Button variant="secondary" onClick={() => navigate("/analytics")}>
              Open analytics
            </Button>
            <Button variant="ghost" icon={RefreshCw} onClick={retryAll} disabled={refreshing}>
              Refresh
            </Button>
          </div>
        </div>

        {/* Shield mark with soft orbits */}
        <div className="relative hidden h-52 w-52 shrink-0 items-center justify-center lg:flex" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border border-cyan-400/15" />
          <span className="absolute inset-6 rounded-full border border-lime-400/15" />
          <span className="absolute h-28 w-28 rounded-full bg-cyan-400/20 blur-3xl" />
          <img
            src="/trustlens-mark.png"
            alt=""
            className="relative h-32 w-auto drop-shadow-[0_10px_30px_rgba(56,213,240,0.35)]"
            draggable={false}
          />
        </div>
      </header>

      {/* ---------------- KPI tiles ---------------- */}
      {summaryQuery.error ? (
        <ErrorState error={summaryQuery.error} onRetry={retryAll} />
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Tile
            icon={ScanSearch}
            tone="lens"
            label="Total transactions"
            value={show(stats?.totalTransactions)}
            note={`${show(stats?.safeTransactions)} cleared as safe`}
            share={safePct}
            loading={summaryQuery.loading}
          />
          <Tile
            icon={ShieldAlert}
            tone="fraud"
            label="Fraud detected"
            value={show(stats?.fraudDetected)}
            note={fraudPct === undefined ? "—" : `${fraudPct.toFixed(1)}% of all transactions`}
            share={fraudPct}
            loading={summaryQuery.loading}
          />
          <Tile
            icon={Gauge}
            tone={riskLevel === "High" ? "fraud" : riskLevel === "Medium" ? "review" : "safe"}
            label="Average risk score"
            value={riskScore === null ? "—" : `${riskScore}/100`}
            note={riskLevel ? `${riskLevel} risk overall` : "Not reported by the backend"}
            share={riskScore ?? 0}
            loading={summaryQuery.loading}
          />
          <Tile
            icon={AlertTriangle}
            tone="review"
            label="Awaiting review"
            value={show(stats?.suspiciousTransactions)}
            note={suspPct === undefined ? "—" : `${suspPct.toFixed(1)}% marked suspicious`}
            share={suspPct}
            loading={summaryQuery.loading}
          />
        </section>
      )}

      {/* ---------------- Activity · outcomes · review ---------------- */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
        <Panel
          className="md:col-span-2 xl:col-span-1"
          title="Transaction activity"
          subtitle="All transactions against flagged ones"
          action={
            <Legend
              items={[
                { label: "Transactions", color: C.lens },
                { label: "Flagged", color: C.fraud },
              ]}
            />
          }
        >
          <div className="h-[280px] w-full">
            {analyticsQuery.loading ? (
              <Skeleton className="h-full w-full" />
            ) : analyticsQuery.error ? (
              <ErrorState error={analyticsQuery.error} onRetry={analyticsQuery.refetch} />
            ) : activity.length === 0 ? (
              <EmptyState title="No activity data returned" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activity} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id="gradTx" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.lens} stopOpacity={0.3} />
                      <stop offset="100%" stopColor={C.lens} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradFlag" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.fraud} stopOpacity={0.3} />
                      <stop offset="100%" stopColor={C.fraud} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="time" {...AXIS} />
                  <YAxis {...AXIS} />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: C.lens, strokeOpacity: 0.3 }} />
                  <Area type="monotone" dataKey="transactions" stroke={C.lens} strokeWidth={2} fill="url(#gradTx)" name="Transactions" />
                  <Area type="monotone" dataKey="flagged" stroke={C.fraud} strokeWidth={2} fill="url(#gradFlag)" name="Flagged" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel title="Outcomes" subtitle="How every transaction was classified">
          {summaryQuery.loading ? (
            <Skeleton className="h-[280px] w-full" />
          ) : summaryQuery.error ? (
            <EmptyState title="No outcome data" />
          ) : (
            <div className="flex flex-col gap-6">
              <LensRing parts={ringParts} total={total} />
              <ul className="space-y-3">
                {[
                  { label: "Safe", color: C.safe, value: stats?.safeTransactions, p: safePct },
                  { label: "Suspicious", color: C.suspicious, value: stats?.suspiciousTransactions, p: suspPct },
                  { label: "Fraud", color: C.fraud, value: stats?.fraudDetected, p: fraudPct },
                ].map((row) => (
                  <li key={row.label} className="flex items-center gap-3 text-sm">
                    <span className="h-3 w-3 rounded-[4px]" style={{ background: row.color }} />
                    <span className="text-slate-200">{row.label}</span>
                    <span className="ml-auto font-semibold tabular-nums text-white">{show(row.value)}</span>
                    <span className="w-14 text-right text-xs tabular-nums text-slate-500">
                      {row.p === undefined ? "—" : `${row.p.toFixed(1)}%`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel
          title="Needs review"
          subtitle="Newest suspicious and fraud transactions"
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
              <p className="text-sm font-semibold text-slate-200">Nothing waiting for review</p>
              <p className="text-sm text-slate-500">None of the latest {latest.length} transactions were flagged.</p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {queue.map((t) => {
                const status = toStatusLabel(t.status);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60",
                        t.id === activeId && "bg-white/[0.04]"
                      )}
                    >
                      <span
                        className="h-9 w-1 shrink-0 rounded-full"
                        style={{ background: status === "Fraud" ? C.fraud : C.suspicious }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-xs font-medium text-cyan-300">{t.id}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{formatDateTime(t.date)}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <p className="text-sm font-semibold tabular-nums text-white">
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
      </section>

      {/* ---------------- Recent transactions · AI risk insight ---------------- */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel
          title="Recent transactions"
          subtitle="Select a row to see why the model scored it that way"
          action={
            <Button variant="ghost" size="sm" icon={ArrowUpRight} onClick={() => navigate("/history")}>
              View all
            </Button>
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
          ) : recent.length === 0 ? (
            <EmptyState title="No transactions yet" />
          ) : (
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="text-xs text-slate-500">
                    <th className="px-3 pb-3 font-medium">Transaction</th>
                    <th className="px-3 pb-3 font-medium">Amount</th>
                    <th className="px-3 pb-3 font-medium">Risk score</th>
                    <th className="px-3 pb-3 font-medium">Risk level</th>
                    <th className="px-3 pb-3 font-medium">Verdict</th>
                    <th className="px-3 pb-3 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {recent.map((t) => {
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
                          isActive && "bg-cyan-400/[0.06]"
                        )}
                      >
                        <td className="px-3 py-3.5 font-mono text-xs font-medium text-cyan-300">{t.id}</td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-sm font-semibold tabular-nums text-white">
                          {formatCurrency(t.amount, t.currency)}
                        </td>
                        <td className="px-3 py-3.5">
                          {t.riskScore === null || t.riskScore === undefined ? (
                            <span className="text-xs text-slate-600">Not scored</span>
                          ) : (
                            <RiskBar score={t.riskScore} />
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          {t.riskLevel ? <RiskBadge value={toRiskLevelLabel(t.riskLevel)} /> : "—"}
                        </td>
                        <td className="px-3 py-3.5">
                          <RiskBadge value={toStatusLabel(t.status)} type="status" />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-xs text-slate-400">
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
          title="AI risk insight"
          subtitle={selected ? `Transaction ${selected.id}` : "Pick a transaction"}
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
            <div className="flex flex-col gap-5">
              <ScoreGauge score={insightScore} color={insightColor} />

              <div className="flex flex-wrap items-center justify-center gap-2">
                {insightLevel && <RiskBadge value={insightLevel} size="md" />}
                {insightStatus && <RiskBadge value={insightStatus} type="status" size="md" />}
              </div>

              <dl className="grid grid-cols-2 divide-x divide-white/[0.07] rounded-xl border border-white/[0.07] py-3 text-center">
                <div className="px-3">
                  <dt className="text-xs text-slate-500">Model confidence</dt>
                  <dd className="mt-1 font-display text-lg font-bold text-white">
                    {detailQuery.loading
                      ? "…"
                      : analysis?.confidence !== null && analysis?.confidence !== undefined
                        ? `${analysis.confidence}%`
                        : "—"}
                  </dd>
                </div>
                <div className="px-3">
                  <dt className="text-xs text-slate-500">Amount</dt>
                  <dd className="mt-1 font-display text-lg font-bold text-white">
                    {formatCurrency(selected.amount, selected.currency)}
                  </dd>
                </div>
              </dl>

              <div>
                <h4 className="text-sm font-semibold text-slate-200">What drove this score</h4>
                {detailQuery.loading ? (
                  <div className="mt-3 space-y-3">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="h-6 w-full" />
                    ))}
                  </div>
                ) : detailQuery.error ? (
                  <ErrorState compact className="mt-3" error={detailQuery.error} onRetry={detailQuery.refetch} />
                ) : factors.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">
                    The backend did not return feature contributions for this transaction.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {factors.map((f) => (
                      <li key={f.label} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5">
                        <span className="truncate text-sm text-slate-300">{f.label}</span>
                        <span className="font-mono text-xs tabular-nums text-slate-400">+{f.impact.toFixed(2)}</span>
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
