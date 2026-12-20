import { Bell, Eye, Inbox } from "lucide-react";
import RiskBadge from "./RiskBadge";
import { formatCurrency, formatDateTime, toRiskLevelLabel, toStatusLabel } from "../utils/format";
import { riskLevelFromScore } from "../utils/format";
import { cn } from "../utils/cn";

const LEVEL = {
  Low: { bar: "bg-lime-400", text: "text-lime-300", fill: "#a3e635" },
  Medium: { bar: "bg-amber-400", text: "text-amber-300", fill: "#fbbf24" },
  High: { bar: "bg-rose-500", text: "text-rose-300", fill: "#f43f5e" },
};

const levelOf = (t) => toRiskLevelLabel(t.riskLevel) ?? (t.riskScore != null ? riskLevelFromScore(t.riskScore) : null);

/** First human-readable reason the backend attached to the row, if any. */
function reasonOf(t) {
  const r = t.raw ?? {};
  const list =
    r.triggered_rules ?? r.rule_triggers ?? r.risk_factors ?? r.reasons ?? r.warnings ?? r.flags ?? null;
  if (Array.isArray(list) && list.length) {
    const first = list[0];
    return typeof first === "string" ? first : first?.description ?? first?.message ?? first?.name ?? null;
  }
  if (typeof list === "string" && list) return list;
  return null;
}

/** Compact "23%" score with a hairline meter underneath. */
function Score({ score, level }) {
  if (score === null || score === undefined) {
    return <span className="font-mono text-xs text-slate-600">—</span>;
  }
  const c = LEVEL[level] ?? LEVEL.Low;
  return (
    <div className="inline-flex w-12 flex-col gap-1">
      <span className={cn("font-mono text-[13px] font-semibold leading-none tabular-nums", c.text)}>{score}%</span>
      <span className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, score)}%`, background: c.fill }} />
      </span>
    </div>
  );
}

function SignalCell({ t }) {
  const reason = reasonOf(t);
  const fallback = [t.location, t.device].filter(Boolean).join(" · ");
  const text = reason ?? (fallback || "—");
  return (
    <span className="line-clamp-2 max-w-[260px] text-[13px] text-slate-300" title={text}>
      {text}
    </span>
  );
}

/**
 * Reusable, responsive transaction table.
 * Desktop -> real <table> with a risk-coloured left bar; Mobile -> stacked cards.
 */
export default function TransactionTable({ transactions = [], onView, compact = false, className }) {
  if (!transactions.length) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/10 py-14 text-center">
        <Inbox className="h-8 w-8 text-slate-600" />
        <p className="text-sm font-medium text-slate-400">No transactions found</p>
        <p className="text-xs text-slate-600">Try adjusting your search or filters.</p>
      </div>
    );
  }

  const th = "px-3 py-3 font-medium";

  return (
    <div className={cn("w-full", className)}>
      {/* ---------- Desktop / tablet ---------- */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr className="border-b border-white/10 uppercase text-slate-500">
              <th className={cn(th, "pl-5")}>Transaction</th>
              <th className={th}>Date / Time</th>
              <th className={th}>Amount</th>
              {!compact && <th className={th}>Type</th>}
              <th className={th}>Status</th>
              <th className={th}>Score</th>
              {!compact && <th className={th}>Risk level</th>}
              {!compact && <th className={th}>Signals</th>}
              <th className={cn(th, "text-right")}>Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {transactions.map((t) => {
              const level = levelOf(t);
              const bar = LEVEL[level]?.bar ?? "bg-slate-600";
              return (
                <tr key={t.id} className="group transition-colors hover:bg-white/[0.04]">
                  <td className="relative py-3.5 pl-5 pr-3">
                    <span className={cn("absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-full", bar)} />
                    <span className="font-mono text-[13px] font-medium text-slate-100">{t.id}</span>
                    {!compact && t.merchant && (
                      <p className="mt-0.5 max-w-[190px] truncate text-[11px] text-slate-500">{t.merchant}</p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs text-slate-400">
                    {formatDateTime(t.date)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 font-mono text-[13px] font-semibold text-white">
                    {formatCurrency(t.amount, t.currency)}
                  </td>
                  {!compact && (
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-slate-300">{t.type ?? "—"}</td>
                  )}
                  <td className="px-3 py-3.5">
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <RiskBadge value={toStatusLabel(t.status)} type="status" />
                      {t.blocked && (
                        <span className="rounded-[3px] border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-rose-300">
                          BLOCKED
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-3 py-3.5">
                    <Score score={t.riskScore} level={level} />
                  </td>
                  {!compact && (
                    <td className="px-3 py-3.5">
                      {level ? (
                        <span className="inline-flex items-center gap-1.5">
                          <RiskBadge value={level} />
                          {level === "High" && <Bell className="h-3.5 w-3.5 text-rose-400" aria-label="Alert raised" />}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  )}
                  {!compact && (
                    <td className="px-3 py-3.5">
                      <SignalCell t={t} />
                    </td>
                  )}
                  <td className="px-3 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onView?.(t)}
                      className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#323c47] px-2.5 py-1.5 font-mono text-[11px] font-medium text-slate-300 transition-colors hover:border-lime-400/55 hover:bg-lime-400/10 hover:text-lime-300"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ---------- Mobile ---------- */}
      <div className="space-y-3 md:hidden">
        {transactions.map((t) => {
          const level = levelOf(t);
          const bar = LEVEL[level]?.bar ?? "bg-slate-600";
          return (
            <div key={t.id} className="relative overflow-hidden rounded-[5px] border border-white/10 bg-white/[0.03] p-4 pl-5">
              <span className={cn("absolute inset-y-0 left-0 w-[3px]", bar)} />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-[13px] font-medium text-slate-100">{t.id}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">{formatDateTime(t.date)}</p>
                </div>
                <span className="flex items-center gap-1.5">
                  {t.blocked && (
                    <span className="rounded-[3px] border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-rose-300">
                      BLOCKED
                    </span>
                  )}
                  <RiskBadge value={toStatusLabel(t.status)} type="status" />
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-lg font-semibold text-white">{formatCurrency(t.amount, t.currency)}</p>
                  <p className="truncate text-[11px] text-slate-500">{[t.type, t.location].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <Score score={t.riskScore} level={level} />
                  {level && <RiskBadge value={level} />}
                </div>
              </div>
              {!compact && <p className="mt-2 text-xs text-slate-400">{reasonOf(t) ?? ""}</p>}
              <button
                type="button"
                onClick={() => onView?.(t)}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-[3px] border border-[#323c47] py-2 font-mono text-xs font-medium text-slate-300 transition-colors hover:border-lime-400/55 hover:bg-lime-400/10 hover:text-lime-300"
              >
                <Eye className="h-3.5 w-3.5" /> View details
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
