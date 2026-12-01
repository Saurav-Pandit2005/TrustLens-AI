import { cn } from "../utils/cn";

const VARIANTS = {
  primary:
    "bg-lime-400 text-slate-950 font-bold hover:bg-lime-300 shadow-[0_8px_25px_-4px_rgba(163,230,53,0.45)] active:scale-[0.98]",
  secondary:
    "bg-white/[0.05] text-slate-100 border border-white/12 hover:bg-white/[0.08] hover:border-lime-400/50 hover:text-lime-400",
  ghost: "bg-transparent text-slate-300 hover:bg-white/5 hover:text-lime-400",
  danger:
    "bg-gradient-to-r from-rose-600 to-red-500 text-white hover:from-rose-500 hover:to-red-400 shadow-lg shadow-rose-500/20",
  success:
    "bg-gradient-to-r from-lime-400 to-emerald-400 text-slate-950 font-bold hover:from-lime-300 hover:to-emerald-300 shadow-lg shadow-lime-400/20",
  outline:
    "bg-transparent border border-lime-400/50 text-lime-400 hover:bg-lime-400/10 hover:border-lime-400",
};

const SIZES = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-12.5 px-7 text-sm sm:text-base rounded-2xl",
};

export default function Button({
  as: Tag = "button",
  variant = "primary",
  size = "md",
  loading = false,
  icon: Icon,
  className,
  children,
  disabled,
  ...props
}) {
  return (
    <Tag
      disabled={Tag === "button" ? disabled || loading : undefined}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold tracking-wide transition-all duration-200",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070f]",
        "disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]",
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        Icon && <Icon className="h-4 w-4" />
      )}
      {children}
    </Tag>
  );
}
