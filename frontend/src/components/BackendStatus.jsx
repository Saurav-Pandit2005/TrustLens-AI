import { useEffect, useState } from "react";
import { getHealth } from "../services/fraudApi";
import { API_BASE_URL } from "../config/api";
import { cn } from "../utils/cn";

/**
 * Live backend connectivity indicator.
 * Polls the REAL GET /api/v1/health endpoint — no simulated status.
 */
export default function BackendStatus({ className, intervalMs = 30000, compact = false }) {
  const [state, setState] = useState({ status: "checking", data: null, error: null });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const check = async () => {
      try {
        const data = await getHealth({ signal: controller.signal });
        if (active) setState({ status: "online", data, error: null });
      } catch (err) {
        if (active && !controller.signal.aborted) {
          setState({ status: "offline", data: null, error: err });
        }
      }
    };

    check();
    const timer = setInterval(check, intervalMs);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [intervalMs]);

  const { status, data } = state;
  const online = status === "online";
  const checking = status === "checking";

  // Show whatever detail the backend's health payload actually provides.
  const detail = (() => {
    if (checking) return "Contacting backend…";
    if (!online) return `No response from ${API_BASE_URL || "backend"}`;
    if (!data || typeof data !== "object") return API_BASE_URL || null;
    const parts = [];
    const version = data.version ?? data.app_version ?? data.api_version;
    const model = data.model_version ?? data.model ?? data.ml_model;
    const db = data.database ?? data.db ?? data.database_status;
    if (model) parts.push(String(model));
    if (version) parts.push(`v${String(version).replace(/^v/, "")}`);
    if (db) parts.push(`db: ${String(db)}`);
    return parts.length ? parts.join(" · ") : API_BASE_URL || null;
  })();

  if (compact) {
    return (
      <div
        title={detail ?? undefined}
        className={cn(
          "inline-flex h-[34px] items-center gap-2 rounded-[3px] border bg-[#050506]/60 px-3 font-mono text-xs font-medium tracking-[0.02em] transition-colors",
          online
            ? "border-[#232a32] text-slate-200 hover:border-lime-400/50 hover:bg-lime-400/[0.07]"
            : checking
              ? "border-[#232a32] text-slate-500"
              : "border-rose-500/40 bg-rose-500/[0.06] text-rose-300",
          className
        )}
      >
        <span className="relative flex h-2 w-2">
          {online && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-400 opacity-60" />
          )}
          <span
            className={cn(
              "relative inline-flex h-2 w-2 rounded-full",
              online ? "bg-lime-400" : checking ? "bg-slate-500" : "bg-rose-500"
            )}
          />
        </span>
        {online ? "Engine online" : checking ? "Checking…" : "Engine offline"}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3 py-2.5",
        online
          ? "border-white/[0.07] bg-white/[0.03]"
          : checking
            ? "border-white/[0.07] bg-white/[0.02]"
            : "border-rose-500/30 bg-rose-500/[0.07]",
        className
      )}
    >
      <span className="relative mt-1 flex h-2 w-2 shrink-0">
        {online && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-400 opacity-60" />
        )}
        <span
          className={cn(
            "relative inline-flex h-2 w-2 rounded-full",
            online ? "bg-lime-400" : checking ? "bg-slate-500" : "bg-rose-500"
          )}
        />
      </span>
      <div className="min-w-0">
        <p
          className={cn(
            "text-xs font-medium",
            online ? "text-slate-100" : checking ? "text-slate-400" : "text-rose-300"
          )}
        >
          {online ? "Risk engine online" : checking ? "Checking engine…" : "Risk engine offline"}
        </p>
        {detail && <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-500">{detail}</p>}
      </div>
    </div>
  );
}
