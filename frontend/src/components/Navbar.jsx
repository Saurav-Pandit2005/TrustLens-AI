import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronDown, LogOut, Menu, Settings, ShieldAlert, User, X } from "lucide-react";
import Logo from "./Logo";
import BackendStatus from "./BackendStatus";
import ErrorState from "./ErrorState";
import { useAuth } from "../context/AuthContext";
import { useApi } from "../hooks/useApi";
import { getAlerts } from "../services/fraudApi";
import { formatDateTime } from "../utils/format";
import { cn } from "../utils/cn";

export const NAV_ITEMS = [
  { label: "Overview", to: "/dashboard" },
  { label: "Check transaction", to: "/transaction-check" },
  { label: "History", to: "/history" },
  { label: "Analytics", to: "/analytics" },
];

const LEVEL_COLOR = {
  High: "text-rose-300 bg-rose-500/12",
  Medium: "text-amber-300 bg-amber-500/12",
  Low: "text-lime-400 bg-lime-400/12",
};

/** Top navigation: logo · page tabs · engine status · alerts · profile. */
export default function Navbar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const wrapRef = useRef(null);

  // Real alerts from the backend. Only requested when the dropdown is opened.
  const {
    data: alerts,
    error: alertsError,
    loading: alertsLoading,
  } = useApi(({ signal }) => getAlerts({ signal }), [], { enabled: alertsOpen });
  const alertList = alerts ?? [];

  useEffect(() => {
    const onClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setAlertsOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Close the mobile menu whenever the page changes.
  useEffect(() => setMobileOpen(false), [pathname]);

  const initials = (user?.name ?? "U")
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-[1360px] items-center gap-4 px-4 lg:px-8">
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg p-2 text-slate-300 transition-colors hover:bg-white/5 hover:text-white lg:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <Link to="/dashboard" aria-label="TrustLens AI — overview" className="shrink-0">
          <Logo size="md" />
        </Link>

        {/* Page tabs */}
        <nav className="ml-6 hidden h-full items-stretch gap-1 lg:flex" aria-label="Main">
          {NAV_ITEMS.map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "relative flex items-center px-4 text-sm font-medium transition-colors",
                  isActive ? "text-white" : "text-slate-400 hover:text-slate-100"
                )
              }
            >
              {({ isActive }) => (
                <>
                  {label}
                  <span
                    className={cn(
                      "absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-cyan-400 transition-opacity",
                      isActive ? "opacity-100" : "opacity-0"
                    )}
                  />
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div ref={wrapRef} className="ml-auto flex items-center gap-2">
          <BackendStatus compact className="hidden md:inline-flex" />

          {/* Alerts */}
          <div className="relative">
            <button
              onClick={() => {
                setAlertsOpen((v) => !v);
                setMenuOpen(false);
              }}
              className="relative rounded-lg p-2.5 text-slate-300 transition-colors hover:bg-white/5 hover:text-cyan-300"
              aria-label="Alerts"
            >
              <Bell className="h-5 w-5" />
              {alertList.length > 0 && (
                <span className="absolute right-2 top-2 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="animate-fade-up absolute right-0 mt-2 w-[300px] overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-2xl sm:w-[340px]">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                  <p className="text-sm font-semibold text-white">Alerts</p>
                  {alertList.length > 0 && (
                    <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                      {alertList.length} new
                    </span>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {alertsLoading && (
                    <p className="px-4 py-6 text-center text-xs text-slate-500">Loading alerts…</p>
                  )}
                  {!alertsLoading && alertsError && (
                    <ErrorState compact error={alertsError} className="m-3" title="Alerts unavailable" />
                  )}
                  {!alertsLoading && !alertsError && alertList.length === 0 && (
                    <p className="px-4 py-6 text-center text-xs text-slate-500">No active alerts.</p>
                  )}
                  {!alertsLoading && !alertsError && alertList.length > 0 && (
                    <ul className="divide-y divide-white/[0.06]">
                      {alertList.map((a) => (
                        <li key={a.id} className="flex gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03]">
                          <div className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", LEVEL_COLOR[a.level] ?? LEVEL_COLOR.Medium)}>
                            <ShieldAlert className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-100">{a.title}</p>
                            <p className="truncate text-[11px] text-slate-500">{a.detail}</p>
                            {a.time && <p className="mt-0.5 text-[10px] text-slate-600">{formatDateTime(a.time)}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <Link
                  to="/history"
                  onClick={() => setAlertsOpen(false)}
                  className="block border-t border-white/[0.07] px-4 py-2.5 text-center text-xs font-semibold text-cyan-300 hover:bg-cyan-400/10"
                >
                  View all transactions
                </Link>
              </div>
            )}
          </div>

          {/* Profile */}
          <div className="relative">
            <button
              onClick={() => {
                setMenuOpen((v) => !v);
                setAlertsOpen(false);
              }}
              className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] py-1 pl-1 pr-2.5 transition-colors hover:border-cyan-400/40"
              aria-label="Account menu"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-400 text-xs font-bold text-slate-950">
                {initials}
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500" />
            </button>

            {menuOpen && (
              <div className="animate-fade-up absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-2xl">
                <div className="border-b border-white/[0.07] px-4 py-3">
                  <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                </div>
                <Link to="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/5 hover:text-cyan-300">
                  <User className="h-4 w-4" /> My profile
                </Link>
                <Link to="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/5 hover:text-cyan-300">
                  <Settings className="h-4 w-4" /> Settings
                </Link>
                <button
                  onClick={() => {
                    logout();
                    navigate("/login", { replace: true });
                  }}
                  className="flex w-full items-center gap-2.5 border-t border-white/[0.07] px-4 py-2.5 text-sm text-rose-300 hover:bg-rose-500/10"
                >
                  <LogOut className="h-4 w-4" /> Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <nav className="border-t border-white/[0.06] bg-ink-950 px-4 py-3 lg:hidden" aria-label="Main">
          {[...NAV_ITEMS, { label: "Profile / Settings", to: "/profile" }].map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "block rounded-lg px-3 py-3 text-sm font-medium",
                  isActive ? "bg-white/[0.06] text-white" : "text-slate-400 hover:text-white"
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
