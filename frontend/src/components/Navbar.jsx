import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bell, Menu, Search, ShieldAlert, X } from "lucide-react";
import Logo from "./Logo";
import ErrorState from "./ErrorState";
import { useAuth } from "../context/AuthContext";
import { getAlerts } from "../services/fraudApi";
import { formatDateTime } from "../utils/format";
import { cn } from "../utils/cn";

export const NAV_ITEMS = [
  { label: "Overview", to: "/dashboard" },
  { label: "Check transaction", to: "/transaction-check" },
  { label: "History", to: "/history" },
  { label: "Analytics", to: "/analytics" },
  { label: "Fraud spikes", to: "/fraud-spikes" },
];

const SEEN_KEY = "trustlens.alertsSeenAt";

const LEVEL_COLOR = {
  High: "text-rose-300 bg-rose-500/12",
  Medium: "text-amber-300 bg-amber-500/12",
  Low: "text-lime-400 bg-lime-400/12",
};

/** Top navigation: logo · page tabs · engine status · alerts · profile. */
export default function Navbar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const wrapRef = useRef(null);
  const searchRef = useRef(null);

  // Real alerts from the backend: loaded on mount, refreshed every 45 s (as a background call,
  // so polling never counts as activity for the idle sign-out) and whenever the bell is opened.
  const [alertList, setAlertList] = useState([]);
  const [muted, setMuted] = useState(false);
  const [alertsError, setAlertsError] = useState(null);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [seenAt, setSeenAt] = useState(() => Number(localStorage.getItem(SEEN_KEY) || 0));

  const loadAlerts = useCallback(async (background = true) => {
    try {
      const list = await getAlerts({ background });
      setAlertList(list);
      setMuted(list.muted);
      setAlertsError(null);
    } catch (err) {
      setAlertsError(err);
    } finally {
      setAlertsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts(true);
    const t = setInterval(() => loadAlerts(true), 45_000);
    return () => clearInterval(t);
  }, [loadAlerts]);

  const unread = alertList.filter((a) => a.time && new Date(a.time).getTime() > seenAt).length;

  const toggleAlerts = () => {
    const opening = !alertsOpen;
    setAlertsOpen(opening);
    if (opening) {
      loadAlerts(false);
      const now = Date.now();
      localStorage.setItem(SEEN_KEY, String(now));
      // keep the "new" badge for this open; it clears next time
      setTimeout(() => setSeenAt(now), 0);
    }
  };

  useEffect(() => {
    const onClick = (e) => {
if (wrapRef.current && !wrapRef.current.contains(e.target)) {
      setAlertsOpen(false);
    }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Close the mobile menu whenever the page changes.
  useEffect(() => setMobileOpen(false), [pathname]);

  // Focus quick search on "/" shortcut (when not already typing in a field).
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
      if (searchRef.current) {
        e.preventDefault();
        searchRef.current.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const q = quickQuery.trim();
    navigate("/history", { state: { query: q } });
    searchRef.current?.blur();
  };

  const initials = (user?.name ?? "U")
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#050506]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-[1360px] items-center gap-4 px-4 lg:px-8">
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg p-2 text-slate-300 transition-colors hover:bg-white/5 hover:text-white lg:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <Link to="/dashboard" aria-label="TrustLens — overview" className="shrink-0">
          <Logo size="md" />
        </Link>

        {/* Page tabs */}
        <nav className="ml-4 hidden h-full items-stretch gap-0.5 lg:flex xl:ml-6 xl:gap-1" aria-label="Main">
          {NAV_ITEMS.map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "relative flex items-center whitespace-nowrap px-2.5 font-mono text-[13px] font-medium tracking-[0.02em] transition-colors xl:px-3.5",
                  isActive ? "text-white" : "text-slate-400 hover:text-lime-300"
                )
              }
            >
              {({ isActive }) => (
                <>
                  {label}
                  <span
                    className={cn(
                      "absolute inset-x-3.5 bottom-0 h-px bg-gradient-to-r from-cyan-400 to-lime-400 transition-opacity",
                      isActive ? "opacity-100" : "opacity-0"
                    )}
                  />
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div ref={wrapRef} className="ml-auto flex flex-1 items-center justify-end gap-2.5">
          {/* Quick transaction lookup (fills the space left of Engine online) */}
          <form
            onSubmit={handleQuickSearch}
            className="relative hidden max-w-[420px] flex-1 min-[1180px]:flex"
            role="search"
          >
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              ref={searchRef}
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Search by ID, merchant, type or location…"
              aria-label="Quick transaction search"
              className="h-[34px] w-full rounded-[3px] border border-[#232a32] bg-[#050506]/60 pl-8 pr-7 font-mono text-xs text-slate-200 placeholder:text-slate-500 transition-colors focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/15"
            />
            {!quickQuery && (
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-[2px] border border-[#232a32] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] leading-none text-slate-500">
                /
              </kbd>
            )}
          </form>

          {/* Alerts */}
          <div className="relative shrink-0">
            <button
              onClick={toggleAlerts}
              className="relative flex h-[34px] w-[34px] items-center justify-center rounded-[3px] border border-[#232a32] bg-[#050506]/60 text-slate-300 transition-colors hover:border-lime-400/50 hover:bg-lime-400/[0.07] hover:text-lime-300"
              aria-label="Alerts"
            >
              <Bell className="h-4 w-4" />
              {unread > 0 && !alertsOpen && (
                <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="animate-fade-up absolute right-0 mt-2 w-[300px] overflow-hidden rounded-2xl border border-white/10 bg-[#0b0c0f] shadow-2xl sm:w-[340px]">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                  <p className="text-sm font-semibold text-white">Alerts</p>
                  {unread > 0 && (
                    <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                      {unread} new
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
                  {!alertsLoading && !alertsError && muted && (
                    <p className="px-4 py-6 text-center text-xs text-slate-500">
                      Real-time fraud alerts are turned off.{" "}
                      <Link to="/profile" onClick={() => setAlertsOpen(false)} className="text-cyan-300 hover:underline">
                        Change in Profile
                      </Link>
                    </p>
                  )}
                  {!alertsLoading && !alertsError && !muted && alertList.length === 0 && (
                    <p className="px-4 py-6 text-center text-xs text-slate-500">No active alerts.</p>
                  )}
                  {!alertsLoading && !alertsError && !muted && alertList.length > 0 && (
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
          <Link
            to="/profile"
            className="flex h-[34px] items-center gap-2 rounded-[3px] border border-[#232a32] bg-[#050506]/60 pl-1 pr-2 transition-colors hover:border-lime-400/50 hover:bg-lime-400/[0.07]"
            aria-label="Profile"
          >
            <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-[2px] border border-cyan-400/35 bg-gradient-to-br from-cyan-400 to-lime-400 font-mono text-[11px] font-bold tracking-wider text-slate-950">
              {user?.avatar ? (
                <img src={user.avatar} alt="" className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </span>
          </Link>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <nav className="border-t border-white/[0.06] bg-[#050506] px-4 py-3 lg:hidden" aria-label="Main">
          {[...NAV_ITEMS, { label: "Profile / Settings", to: "/profile" }].map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "block rounded-lg px-3 py-3 font-mono text-[13px] font-medium",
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
