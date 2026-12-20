import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ChartCard, {
  AXIS_PROPS,
  CHART,
  ChartLegend,
  ChartTooltip,
  VerdictTile,
  dot,
} from "../components/ChartCard";
import ErrorState, { EmptyState } from "../components/ErrorState";
import { SpotlightLayer } from "../components/PointerField";
import { Skeleton } from "../components/Loading";
import { useApi } from "../hooks/useApi";
import { getAnalytics } from "../services/fraudApi";
import { formatNumber } from "../utils/format";
import { cn } from "../utils/cn";

const show = (value, formatter = formatNumber) =>
  value === null || value === undefined ? "—" : formatter(value);

const RISK_TILE = { Low: "green", Medium: "amber", High: "red", Critical: "red" };
const RISK_NOTE = {
  Low: "Cleared without review",
  Medium: "Held for manual review",
  High: "Likely fraud, needs action",
  Critical: "Block immediately",
};

function Kpi({ kicker, title, value, unit, tone }) {
  return (
    <div className="glass-card p-5 lg:p-6">
      <SpotlightLayer />
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500">{kicker}</p>
      <p className="mt-2 font-display text-[16px] font-bold text-white">{title}</p>
      <p className={cn("mt-5 font-mono text-[34px] font-semibold leading-none tabular-nums", tone ?? "text-white")}>
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-slate-500">{unit}</span>}
      </p>
    </div>
  );
}

/** Line chart shell shared by every graph on this page. */
function LinePanel({ data, xKey, series, yFormat, refLine, height = 280, yDomain }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey={xKey} {...AXIS_PROPS} minTickGap={20} />
          <YAxis {...AXIS_PROPS} tickFormatter={yFormat} width={48} domain={yDomain ?? [0, "auto"]} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: CHART.line, strokeOpacity: 0.25 }} />
          {refLine && (
            <ReferenceLine
              y={refLine.value}
              stroke={CHART.line}
              strokeDasharray="4 4"
              label={{ value: refLine.label, fill: CHART.tick, fontSize: 11, position: "insideTopRight" }}
            />
          )}
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2}
              dot={data.length <= 36 ? dot(s.color) : false}
              activeDot={{ r: 4 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Analytics() {
  // GET /api/v1/analytics — real backend data only.
  const { data, error, loading, refetch } = useApi(({ signal }) => getAnalytics({ signal }), []);
  const stats = data?.stats;

  const riskDistribution = useMemo(
    () =>
      (data?.riskDistribution ?? [])
        .map((d) => ({
          name: d.name ?? d.risk_level ?? d.label,
          value: Number(d.value ?? d.count ?? 0),
        }))
        .sort((a, b) => {
          const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
          return (order[a.name] ?? 9) - (order[b.name] ?? 9);
        }),
    [data]
  );
  const fraudTrend = useMemo(
    () =>
      (data?.fraudTrend ?? []).map((f) => ({
        month: f.month ?? f.period ?? f.day ?? f.label,
        fraud: Number(f.fraud ?? f.fraud_count ?? 0),
        genuine: Number(f.genuine ?? f.genuine_count ?? 0),
        rate: Number(f.rate ?? f.fraud_rate ?? 0),
      })),
    [data]
  );
  const volumeByType = useMemo(
    () =>
      (data?.volumeByType ?? []).map((v) => ({
        type: v.type ?? v.transaction_type,
        volume: Number(v.volume ?? v.count ?? 0),
        fraud: Number(v.fraud ?? v.fraud_count ?? 0),
      })),
    [data]
  );
  const hourlyRisk = useMemo(
    () =>
      (data?.hourlyRisk ?? []).map((h) => ({
        hour: h.hour ?? h.hour_of_day,
        avgRisk: Number(h.avgRisk ?? h.avg_risk ?? h.avg_risk_score ?? 0),
        volume: Number(h.volume ?? h.count ?? 0),
      })),
    [data]
  );
  const deviceRisk = useMemo(
    () =>
      (data?.deviceRisk ?? []).map((d) => ({
        device: d.device ?? d.device_type,
        risk: Number(d.risk ?? d.avg_risk_score ?? 0),
        transactions: Number(d.transactions ?? d.count ?? 0),
      })),
    [data]
  );
  const locationRisk = useMemo(
    () =>
      (data?.locationRisk ?? []).map((l) => ({
        location: l.location ?? l.location_label ?? l.country,
        risk: Number(l.risk ?? l.avg_risk_score ?? 0),
        fraud: Number(l.fraud ?? l.fraud_count ?? 0),
      })),
    [data]
  );

  const header = (
    <header className="border-b border-white/[0.08] pb-5">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">TrustLens</p>
      <h2 className="font-display text-[28px] font-bold leading-none text-white lg:text-[32px]">Risk analytics</h2>
    </header>
  );

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-[76px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[150px]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-[400px]" />
          <Skeleton className="h-[400px]" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <ErrorState error={error} onRetry={refetch} />
      </div>
    );
  }

  const avgHourRisk = hourlyRisk.length
    ? hourlyRisk.reduce((a, h) => a + h.avgRisk, 0) / hourlyRisk.length
    : null;
  const totalBand = riskDistribution.reduce((a, d) => a + d.value, 0);

  return (
    <div className="flex flex-col gap-5">
      {header}

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi kicker="All time" title="Total transactions" value={show(stats?.totalTransactions)} />
        <Kpi
          kicker="Share of all scored"
          title="Fraud percentage"
          value={show(stats?.fraudPercentage, (v) => Number(v).toFixed(2))}
          unit={stats?.fraudPercentage != null ? "%" : undefined}
          tone="text-rose-400"
        />
        <Kpi
          kicker="Mean model output"
          title="Average risk score"
          value={show(stats?.overallRiskScore, (v) => Math.round(v))}
          unit={stats?.overallRiskScore != null ? "/ 100" : undefined}
          tone="text-amber-300"
        />
        <Kpi kicker="High or Critical (score 60+)" title="High-risk transactions" value={show(stats?.highRiskTransactions)} />
      </section>

      {/* Trend + fraud vs genuine */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          kicker="Per reporting period"
          title="Fraud rate"
          subtitle="Share of transactions confirmed as fraud in each period."
        >
          {fraudTrend.length === 0 ? (
            <EmptyState title="No fraud trend data returned" />
          ) : (
            <LinePanel
              data={fraudTrend}
              xKey="month"
              series={[{ key: "rate", name: "Fraud rate", color: CHART.line }]}
              yFormat={(v) => `${v}%`}
            />
          )}
        </ChartCard>

        <ChartCard
          kicker="Per reporting period"
          title="Fraud vs genuine"
          subtitle="Absolute counts, so you can tell a rate change from a volume change."
        >
          {fraudTrend.length === 0 ? (
            <EmptyState title="No comparison data returned" />
          ) : (
            <>
              <LinePanel
                data={fraudTrend}
                xKey="month"
                height={250}
                series={[
                  { key: "genuine", name: "Genuine", color: CHART.line },
                  { key: "fraud", name: "Fraud", color: CHART.amber },
                ]}
              />
              <ChartLegend
                items={[
                  { label: "Genuine", color: CHART.line },
                  { label: "Fraud", color: CHART.amber },
                ]}
              />
            </>
          )}
        </ChartCard>
      </section>

      {/* Channel volume + time of day */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          kicker="By transaction type"
          title="Volume by channel"
          subtitle="Total volume per channel against the fraud found in it."
        >
          {volumeByType.length === 0 ? (
            <EmptyState title="No channel volume returned" />
          ) : (
            <>
              <LinePanel
                data={volumeByType}
                xKey="type"
                height={250}
                series={[
                  { key: "volume", name: "Volume", color: CHART.line },
                  { key: "fraud", name: "Fraud", color: CHART.amber },
                ]}
              />
              <ChartLegend
                items={[
                  { label: "Volume", color: CHART.line },
                  { label: "Fraud", color: CHART.amber },
                ]}
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          kicker={avgHourRisk != null ? `Dashed line: day average ${avgHourRisk.toFixed(0)}` : "Across the day"}
          title="Risk by hour"
          subtitle="Average risk score for each hour of the day. Hours above the dashed line are riskier than usual."
        >
          {hourlyRisk.length === 0 ? (
            <EmptyState title="No hourly risk data returned" />
          ) : (
            <LinePanel
              data={hourlyRisk}
              xKey="hour"
              series={[{ key: "avgRisk", name: "Avg risk", color: CHART.line }]}
              yDomain={[0, 100]}
              refLine={avgHourRisk != null ? { value: Number(avgHourRisk.toFixed(1)), label: "avg" } : null}
            />
          )}
        </ChartCard>
      </section>

      {/* Risk bands as verdict tiles */}
      <ChartCard
        kicker="Where every scored transaction landed"
        title="Risk distribution"
        subtitle={totalBand ? `${formatNumber(totalBand)} transactions across risk bands.` : undefined}
      >
        {riskDistribution.length === 0 ? (
          <EmptyState title="No risk distribution returned" />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {riskDistribution.map((d) => (
              <VerdictTile
                key={d.name}
                tone={RISK_TILE[d.name] ?? "green"}
                value={formatNumber(d.value)}
                label={`${d.name} risk`}
                note={totalBand ? `${((d.value / totalBand) * 100).toFixed(1)}% · ${RISK_NOTE[d.name] ?? ""}` : RISK_NOTE[d.name]}
              />
            ))}
            {riskDistribution.length > 0 && (
              <VerdictTile
                tone="cyan"
                value={formatNumber(totalBand)}
                label="Total scored"
                note="All risk bands combined"
              />
            )}
          </div>
        )}
      </ChartCard>

      {/* Device + location */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard kicker="Average risk score" title="Device risk" subtitle="Which device channels carry the most risk.">
          {deviceRisk.length === 0 ? (
            <EmptyState title="No device statistics returned" />
          ) : (
            <ul className="space-y-4">
              {deviceRisk.map((d) => (
                <li key={d.device}>
                  <div className="mb-1.5 flex items-center justify-between text-[13px]">
                    <span className="text-slate-200">{d.device}</span>
                    <span className="font-mono text-xs text-slate-500">
                      {formatNumber(d.transactions)} txns ·{" "}
                      <strong className="text-white">{Math.round(d.risk)}</strong>
                    </span>
                  </div>
                  <div className="h-[3px] overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(0, d.risk))}%`,
                        background: d.risk >= 60 ? CHART.red : d.risk >= 30 ? CHART.amber : CHART.green,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard kicker="Geographic concentration" title="Location risk" subtitle="Average risk and confirmed fraud by location.">
          {locationRisk.length === 0 ? (
            <EmptyState title="No location statistics returned" />
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {locationRisk.map((l) => (
                <li key={l.location} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] text-slate-200">{l.location}</p>
                    <p className="font-mono text-[11px] text-slate-500">{formatNumber(l.fraud)} fraud cases</p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-[3px] px-2.5 py-1 font-mono text-xs font-semibold",
                      l.risk >= 60
                        ? "bg-[#2a1417] text-[#e5484d]"
                        : l.risk >= 30
                          ? "bg-[#2a2113] text-[#f0b04a]"
                          : "bg-[#12281f] text-[#3ebd7e]"
                    )}
                  >
                    {Math.round(l.risk)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
      </section>
    </div>
  );
}
