import { cn } from "../utils/cn";

const VARIANTS = {
  primary:
    "bg-gradient-to-br from-cyan-400 to-lime-400 text-slate-950 font-semibold hover:brightness-110 shadow-[0_8px_24px_-6px_rgba(163,230,53,0.3)] active:scale-[0.98]",
  secondary:
    "bg-transparent text-slate-100 border border-[#323c47] hover:bg-lime-400/[0.06] hover:border-lime-400/55 hover:text-lime-300",
  ghost: "bg-transparent text-slate-300 hover:bg-white/5 hover:text-lime-400",
  danger:
    "bg-gradient-to-r from-rose-600 to-red-500 text-white hover:from-rose-500 hover:to-red-400 shadow-lg shadow-rose-500/20",
  success:
    "bg-gradient-to-r from-lime-400 to-emerald-400 text-slate-950 font-semibold hover:brightness-110 shadow-lg shadow-lime-400/20",
  outline:
    "bg-transparent border border-lime-400/50 text-lime-400 hover:bg-lime-400/10 hover:border-lime-400",
};

const SIZES = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-7 text-sm sm:text-base",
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
        "inline-flex select-none items-center justify-center gap-2 rounded-[3px] font-semibold transition-all duration-200",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050506]",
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
