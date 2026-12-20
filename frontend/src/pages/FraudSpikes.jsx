import { useMemo } from "react";
import { Bell, ShieldCheck } from "lucide-react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ChartCard, { AXIS_PROPS, CHART, ChartLegend, ChartTooltip, dot } from "../components/ChartCard";
import { SpotlightLayer } from "../components/PointerField";
import ErrorState, { EmptyState } from "../components/ErrorState";
import { Skeleton } from "../components/Loading";
import { useApi } from "../hooks/useApi";
import { getAnalytics } from "../services/fraudApi";
import { SPIKE_THRESHOLD, SPIKE_WINDOW, detectSpikes, toRateSeries } from "../utils/spikes";
import { cn } from "../utils/cn";

function PageHead({ right }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
      <div>
        <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">TrustLens</p>
        <h2 className="font-display text-[28px] font-bold leading-none text-white lg:text-[32px]">
          Fraud-spike detector
        </h2>
      </div>
      {right}
    </header>
  );
}

function Metric({ kicker, title, value, unit, tone }) {
  return (
    <div className="glass-card p-6">
      <SpotlightLayer />
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500">{kicker}</p>
      <p className="mt-2 font-display text-[17px] font-bold text-white">{title}</p>
      <p className={cn("mt-6 font-mono text-[40px] font-semibold leading-none tabular-nums", tone ?? "text-white")}>
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-slate-500">{unit}</span>}
      </p>
    </div>
  );
}

export default function FraudSpikes() {
  const { data, error, loading, refetch } = useApi(({ signal }) => getAnalytics({ signal }), []);

  const points = useMemo(() => detectSpikes(toRateSeries(data)), [data]);
  const spikes = points.filter((p) => p.spike);
  const latest = points[points.length - 1];
  const latestIsSpike = Boolean(latest?.spike);
  const maxRate = Math.max(0, ...points.map((p) => p.rate));
  const yMax = Math.max(5, Math.ceil((maxRate * 1.15) / 5) * 5);

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-[76px]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[180px]" />
          ))}
        </div>
        <Skeleton className="h-[420px]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-5">
        <PageHead />
        <ErrorState error={error} onRetry={refetch} />
      </div>
    );
  }

  const enough = points.filter((p) => p.z !== null).length > 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        right={
          <span
            className={cn(
              "rounded-[3px] border px-4 py-2.5 font-mono text-[13px]",
              spikes.length
                ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
                : "border-lime-400/35 bg-lime-400/10 text-lime-300"
            )}
          >
            {spikes.length} {spikes.length === 1 ? "spike" : "spikes"} detected
          </span>
        }
      />

      <div
        role="status"
        className={cn(
          "flex items-center gap-2.5 px-2 py-4 font-mono text-[13px]",
          latestIsSpike ? "text-rose-400" : "text-emerald-400"
        )}
      >
        {latestIsSpike ? <Bell className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
        {!points.length
          ? "No reporting periods were returned by the backend yet."
          : !enough
            ? "Not enough history yet to build a baseline."
            : latestIsSpike
              ? `Latest period (${latest.label}) is a spike — flagged rate is well above its baseline.`
              : "No active spike to report right now."}
      </div>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Metric
          kicker="Most recent period"
          title="Flagged rate"
          value={latest ? latest.rate.toFixed(1) : "—"}
          unit={latest ? "%" : undefined}
        />
        <Metric
          kicker="Deviation from baseline"
          title="Latest z-score"
          value={latest?.z != null ? latest.z.toFixed(2) : "—"}
          tone={latestIsSpike ? "text-rose-400" : undefined}
        />
        <Metric kicker="Anomaly threshold" title="Flag if z-score exceeds" value={SPIKE_THRESHOLD.toFixed(1)} />
      </section>

      <ChartCard
        kicker={`Per period, trailing ${SPIKE_WINDOW}-period window`}
        title="Fraud rate over time"
        subtitle={`Red dots mark periods where the rate rose more than ${SPIKE_THRESHOLD.toFixed(0)}σ above its own trailing baseline (dashed line). This watches the aggregate rate rather than any single transaction.`}
      >
        {points.length === 0 ? (
          <EmptyState title="No fraud-rate data returned by the backend" />
        ) : (
          <>
            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={points} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="label" {...AXIS_PROPS} minTickGap={24} />
                  <YAxis {...AXIS_PROPS} domain={[0, yMax]} tickFormatter={(v) => `${v}%`} width={44} />
                  <Tooltip
                    content={<ChartTooltip formatter={(v) => `${Number(v).toFixed(2)}%`} />}
                    cursor={{ stroke: CHART.line, strokeOpacity: 0.25 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="baseline"
                    name="Baseline"
                    stroke="#8b93a1"
                    strokeDasharray="4 4"
                    strokeWidth={1.25}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="rate"
                    name="Fraud rate"
                    stroke={CHART.line}
                    strokeWidth={2}
                    dot={points.length <= 40 ? dot(CHART.line) : false}
                    activeDot={{ r: 4 }}
                  />
                  {spikes.map((s) => (
                    <ReferenceDot key={s.label} x={s.label} y={s.rate} r={5} fill={CHART.red} stroke="#0c0d10" strokeWidth={2} ifOverflow="extendDomain" />
                  ))}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend
              items={[
                { label: "Fraud rate", color: CHART.line },
                { label: "Trailing baseline", color: "#8b93a1" },
                { label: "Spike", color: CHART.red },
              ]}
            />
          </>
        )}
      </ChartCard>
    </div>
  );
}
