import { Link } from "react-router-dom";
import { ChevronLeft, Eye, Gauge, Layers, Lock } from "lucide-react";
import Logo from "./Logo";
import background from "../assets/background.png";
import lockImg from "../assets/lock.png";
import "../styles/auth.css";

const COPY = {
  login: {
    eyebrow: "Analyst console",
    line1: "Catch fraud",
    line2: "before it costs you.",
    text: "Sign in to review risk scores, SHAP explanations and flagged transactions in real time.",
  },
  signup: {
    eyebrow: "Create your account",
    line1: "Protect every",
    line2: "transaction.",
    text: "Set up your analyst console in under a minute and start scoring transactions with explainable AI.",
  },
};

const FEATURES = [
  [Layers, "Hybrid ML + rule engine", "XGBoost model combined with business rules"],
  [Eye, "Explainable decisions", "SHAP shows exactly why a transaction is risky"],
  [Gauge, "Real-time scoring", "Instant risk score, level and verdict"],
];

const SAMPLE_FACTORS = [
  ["New device", "+24"],
  ["International transfer", "+18"],
  ["Amount vs. history", "+15"],
];

/**
 * Split-screen layout shared by Login & Signup.
 * Left  : brand panel (desktop only)
 * Right : the form (children)
 */
export default function AuthShell({ children, variant = "login" }) {
  const copy = COPY[variant] ?? COPY.login;

  return (
    <div className="grid min-h-screen w-full bg-[#05070f] lg:grid-cols-[1.05fr_1fr]">
      {/* ================= LEFT: BRAND PANEL ================= */}
      <aside className="auth-brand-bg sticky top-0 hidden h-screen flex-col justify-between overflow-hidden p-10 lg:flex xl:p-14">
        <img
          src={background}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40 mix-blend-screen"
        />
        <div className="auth-dots pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05070f]/80 via-transparent to-[#05070f]/40" />

        <Link to="/" className="relative z-10 w-fit" aria-label="TrustLens AI home">
          <Logo />
        </Link>

        <div className="relative z-10 max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-lime-400/25 bg-lime-400/10 px-4 py-1.5 text-xs font-medium tracking-wide text-lime-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" />
            {copy.eyebrow}
          </div>

          <h2 className="mt-6 font-display text-5xl font-bold leading-[1.08] tracking-tight text-white xl:text-6xl">
            {copy.line1}
            <br />
            <span className="bg-gradient-to-r from-lime-300 via-lime-400 to-emerald-400 bg-clip-text text-transparent">
              {copy.line2}
            </span>
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-slate-300/80">{copy.text}</p>

          <ul className="mt-8 space-y-4">
            {FEATURES.map(([Icon, title, desc]) => (
              <li key={title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-lime-400/20 bg-lime-400/10">
                  <Icon className="h-4.5 w-4.5 text-lime-400" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{title}</p>
                  <p className="text-xs text-slate-400">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* lock + illustrative sample card (hidden on short screens) */}
        <div className="relative z-10 h-[26vh] min-h-[170px] [@media(max-height:820px)]:hidden">
          <div className="auth-glow absolute left-[28%] top-1/2 h-[70%] w-[34%] rounded-full bg-lime-400/25 blur-3xl" />
          <img
            src={lockImg}
            alt=""
            className="absolute -left-6 bottom-[-14%] h-[110%] w-auto object-contain drop-shadow-[0_10px_40px_rgba(163,230,53,0.25)]"
          />
          <div className="auth-float absolute bottom-0 right-0 w-[19rem] rounded-2xl border border-white/10 bg-[#0b1220]/80 p-4 shadow-2xl shadow-black/50 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <span className="font-mono-ui text-[10px] tracking-[0.2em] text-slate-400">SAMPLE ANALYSIS</span>
              <span className="rounded-full border border-red-400/30 bg-red-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-red-300">
                HIGH RISK
              </span>
            </div>
            <div className="mt-2 flex items-end gap-1">
              <span className="font-display text-4xl font-bold leading-none text-white">87</span>
              <span className="pb-0.5 text-sm text-slate-500">/100</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="auth-bar h-full rounded-full bg-gradient-to-r from-amber-400 to-red-500"
                style={{ "--w": "87%" }}
              />
            </div>
            <ul className="mt-3 space-y-1.5">
              {SAMPLE_FACTORS.map(([name, pts]) => (
                <li key={name} className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{name}</span>
                  <span className="font-mono-ui text-red-300">{pts}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>

      {/* ================= RIGHT: FORM ================= */}
      <main className="auth-form-bg relative flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <div className="mx-auto flex w-full max-w-[460px] items-center justify-between">
          <Link to="/" className="lg:hidden" aria-label="TrustLens AI home">
            <Logo size="sm" />
          </Link>
          <Link
            to="/"
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-2 pr-3.5 text-xs text-slate-300 transition-colors hover:border-lime-400/40 hover:text-lime-300"
          >
            <ChevronLeft className="h-4 w-4" /> Back to home
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center gap-5 py-8">
          {children}
          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
            <Lock className="h-3 w-3" />
            Passwords are hashed and never stored in plain text.
          </p>
        </div>
      </main>
    </div>
  );
}
