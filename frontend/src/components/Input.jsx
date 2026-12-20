import { useId } from "react";
import { cn } from "../utils/cn";

const baseField =
  "w-full rounded-[3px] border border-[#232a32] bg-[#14161b]/90 px-4 text-sm text-slate-100 placeholder:text-slate-500 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-cyan-400/25 focus:border-cyan-400/65 disabled:opacity-50";

export default function Input({
  label,
  error,
  hint,
  icon: Icon,
  rightSlot,
  className,
  containerClassName,
  id,
  ...props
}) {
  const autoId = useId();
  const inputId = id || props.name || autoId;
  return (
    <div className={cn("space-y-1.5 mt-2", containerClassName)}>
      {label && (
        <label htmlFor={inputId} className="block font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        )}
        <input
          id={inputId}
          className={cn(
            baseField,
            "h-12",
            Icon && "pl-10",
            rightSlot && "pr-11",
            error ? "border-rose-500/70 focus:ring-rose-500/40" : "border-white/[0.08]",
            className
          )}
          {...props}
        />
        {rightSlot && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">{rightSlot}</div>
        )}
      </div>
      {error ? (
        <p className="text-xs font-medium text-rose-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function Select({ label, error, hint, children, className, containerClassName, id, ...props }) {
  const autoId = useId();
  const selectId = id || props.name || autoId;
  return (
    <div className={cn("space-y-1.5", containerClassName)}>
      {label && (
        <label htmlFor={selectId} className="block font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          baseField,
          "h-12 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 fill=%22none%22 stroke=%22%2394a3b8%22 stroke-width=%222%22 viewBox=%220 0 24 24%22><path d=%22M6 9l6 6 6-6%22/></svg>')] bg-[length:18px] bg-[right_0.75rem_center] bg-no-repeat pr-10",
          error ? "border-rose-500/70" : "border-white/[0.08]",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p className="text-xs font-medium text-rose-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function Checkbox({ label, className, ...props }) {
  const isTopAligned = className?.includes("items-start");
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer gap-2.5 text-sm text-slate-300 select-none",
        isTopAligned ? "items-start" : "items-center",
        className
      )}
    >
      <input
        type="checkbox"
        className={cn(
          "h-4.5 w-4.5 shrink-0 cursor-pointer appearance-none rounded-[3px] border border-slate-600 bg-transparent transition-all",
          "checked:border-lime-400 checked:bg-lime-400 checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 fill=%22none%22 stroke=%22%2305070f%22 stroke-width=%223%22 viewBox=%220 0 24 24%22><path d=%22M20 6L9 17l-5-5%22/></svg>')] checked:bg-center checked:bg-no-repeat",
          "focus:outline-none focus:ring-2 focus:ring-lime-400/40",
          isTopAligned && "mt-0.5"
        )}
        {...props}
      />
      <span className="leading-snug">{label}</span>
    </label>
  );
}

export function Toggle({
  label,
  description,
  checked = false,
  onChange,
  disabled = false,
}) {
  const isOn = Boolean(checked);

  return (
    <div className="flex w-full items-center justify-between gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-slate-200">
          {label}
        </div>

        {description && (
          <div className="mt-1 text-xs leading-5 text-slate-400">
            {description}
          </div>
        )}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={label}
        disabled={disabled}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onChange?.(!isOn);
        }}
        className={cn(
          "relative z-10 flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border p-0",
          "transition-all duration-200",
          "focus:outline-none focus:ring-2 focus:ring-lime-400/50",
          isOn
            ? "border-lime-400/40 bg-lime-400"
            : "border-white/10 bg-slate-700",
          disabled && "cursor-not-allowed opacity-50"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none block h-5 w-5 rounded-full shadow-md transition-transform duration-200",
            isOn ? "translate-x-6 bg-slate-950" : "translate-x-1 bg-white"
          )}
        />
      </button>
    </div>
  );
}
