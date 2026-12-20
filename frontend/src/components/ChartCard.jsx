import { SpotlightLayer } from "./PointerField";
import { cn } from "../utils/cn";

/**
 * Shared chart palette + axis styling (matches the analytics reference:
 * blue line, amber second series, green / red verdict tiles, mono axis labels).
 */
export const CHART = {
  line: "#5b8def",
  amber: "#f0b04a",
  green: "#3ebd7e",
  red: "#e5484d",
  grid: "rgba(255,255,255,0.08)",
  axis: "#3a4350",
  tick: "#7b8494",
};

export const AXIS_PROPS = {
  stroke: CHART.axis,
  tick: { fill: CHART.tick, fontSize: 11, fontFamily: '"IBM Plex Mono", ui-monospace, monospace' },
  tickLine: { stroke: CHART.axis },
  axisLine: { stroke: CHART.axis },
};

/** Line dot with a dark centre, as in the reference charts. */
export const dot = (color) => ({ r: 3, fill: "#0c0d10", stroke: color, strokeWidth: 2 });

/** Consistent wrapper for every visualisation: mono kicker, Syne title, muted description. */
export default function ChartCard({
  kicker,
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
  spotlight = true,
}) {
  return (
    <section className={cn("glass-card flex flex-col p-5 lg:p-6", className)}>
      {spotlight && <SpotlightLayer />}
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {kicker && (
            <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500">
              {kicker}
            </p>
          )}
          <h3 className="font-display text-[17px] font-bold leading-tight text-white">{title}</h3>
          {subtitle && <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Square legend swatches under a chart. */
export function ChartLegend({ items }) {
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-slate-300">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Shared dark tooltip for Recharts. */
export function ChartTooltip({ active, payload, label, formatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[4px] border border-white/12 bg-[#0b0c0f]/95 px-3 py-2 shadow-xl backdrop-blur">
      {label !== undefined && (
        <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
      )}
      {payload.map((item) => (
        <p key={item.dataKey ?? item.name} className="flex items-center gap-2 text-xs text-slate-200">
          <span
            className="h-2 w-2 rounded-[2px]"
            style={{ background: item.color ?? item.payload?.color ?? CHART.line }}
          />
          <span className="text-slate-400">{item.name}</span>
          <span className="ml-auto pl-3 font-mono font-semibold text-white">
            {formatter ? formatter(item.value, item) : item.value?.toLocaleString("en-IN")}
          </span>
        </p>
      ))}
    </div>
  );
}

/** Verdict tile (green = good outcome, red = bad outcome, amber = review). */
const TILE = {
  green: { bg: "bg-[#12281f]", text: "text-[#3ebd7e]" },
  red: { bg: "bg-[#2a1417]", text: "text-[#e5484d]" },
  amber: { bg: "bg-[#2a2113]", text: "text-[#f0b04a]" },
  cyan: { bg: "bg-[#12232a]", text: "text-[#22d3ee]" },
};
export function VerdictTile({ tone = "green", value, label, note }) {
  const t = TILE[tone] ?? TILE.green;
  return (
    <div className={cn("rounded-[4px] px-5 py-4", t.bg)}>
      <p className={cn("font-mono text-[28px] font-semibold leading-none tabular-nums", t.text)}>{value}</p>
      <p className="mt-3 text-[13px] font-semibold text-slate-100">{label}</p>
      {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
    </div>
  );
}
