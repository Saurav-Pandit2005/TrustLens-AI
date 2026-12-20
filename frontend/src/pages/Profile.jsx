import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  Briefcase,
} from "lucide-react";
import ChartCard from "../components/ChartCard";
import Input, { Toggle } from "../components/Input";
import Button from "../components/Button";
import ErrorState from "../components/ErrorState";
import { Skeleton } from "../components/Loading";
import { useAuth } from "../context/AuthContext";
import { useApi } from "../hooks/useApi";
import {
  changePassword,
  getAuthSettings,
  getDashboardSummary,
  getSessions,
  revokeOtherSessions,
  revokeSession,
  sendTestNotification,
  updateAuthSettings,
  updateProfile as saveProfile,
} from "../services/fraudApi";
import { formatCompactCurrency, formatDateTime, formatNumber } from "../utils/format";
import { fileToAvatar } from "../utils/image";
import { cn } from "../utils/cn";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "account", label: "Account & security" },
  { id: "alerts", label: "Alerts & controls" },
];

const NOTIFICATION_ITEMS = [
  { key: "fraudAlerts", apiKey: "fraud_alerts", label: "Real-time fraud alerts", description: "Raise an alert (bell + result page) the moment a transaction scores Medium risk or higher" },
  { key: "highRiskOnly", apiKey: "high_risk_only", label: "High-risk only", description: "Only alert for High and Critical risk — Medium is ignored" },
  { key: "weeklyDigest", apiKey: "weekly_digest", label: "Weekly digest", description: "Summary email every Monday morning (08:00 server time)" },
  { key: "emailAlerts", apiKey: "email_alerts", label: "Email alerts", description: "Also email each alert to your account address" },
];

const SECURITY_ITEMS = [
  { key: "twoFactor", apiKey: "two_factor", label: "Two-factor authentication", description: "Ask for a 6-digit code emailed to you at every sign-in" },
  { key: "loginAlerts", apiKey: "login_alerts", label: "New login alerts", description: "Email you when your account is opened from a new browser or IP" },
  { key: "autoBlock", apiKey: "auto_block", label: "Auto-block high-risk transactions", description: "Mark transactions as blocked when the risk score reaches the threshold" },
  { key: "sessionTimeout", apiKey: "session_timeout", label: "Auto sign-out after 15 min", description: "Sign you out after 15 minutes without activity" },
];

const toLocal = (s = {}) => ({
  notifications: {
    fraudAlerts: Boolean(s.fraud_alerts),
    highRiskOnly: Boolean(s.high_risk_only),
    weeklyDigest: Boolean(s.weekly_digest),
    emailAlerts: Boolean(s.email_alerts),
  },
  security: {
    twoFactor: Boolean(s.two_factor),
    loginAlerts: Boolean(s.login_alerts),
    autoBlock: Boolean(s.auto_block),
    sessionTimeout: Boolean(s.session_timeout),
  },
});

const PW_RULES = [
  { label: "8+ chars", test: (pw) => pw.length >= 8 },
  { label: "Uppercase", test: (pw) => /[A-Z]/.test(pw) },
  { label: "Number", test: (pw) => /\d/.test(pw) },
];

const PHONE_RE = /^\+[1-9]\d{7,14}$/;

function Note({ children, tone = "muted" }) {
  return (
    <p className={cn("mt-1 text-[11px] leading-snug", tone === "warn" ? "text-amber-300/90" : "text-slate-500")}>
      {children}
    </p>
  );
}

export default function Profile() {
  const navigate = useNavigate();
  const { user, logout, updateProfile } = useAuth();

  const [activeTab, setActiveTab] = useState("overview");
  const [profile, setProfile] = useState({
    name: user?.name ?? "",
    role: user?.role ?? "",
    team: user?.team ?? "",
    phone: user?.phone ?? "",
  });
  const [profileErrors, setProfileErrors] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [showPw, setShowPw] = useState(false);
  const [pwError, setPwError] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const [saved, setSaved] = useState("");
  const [savedTone, setSavedTone] = useState("success");
  const [uploading, setUploading] = useState(false);
  const [syncingKey, setSyncingKey] = useState(null);
  const [testing, setTesting] = useState(null);
  const fileRef = useRef(null);
  const flashTimer = useRef(null);

  const [notifications, setNotifications] = useState(() => toLocal(user?.settings).notifications);
  const [security, setSecurity] = useState(() => toLocal(user?.settings).security);
  const [meta, setMeta] = useState(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState(null);

  const loadSettings = async () => {
    setSettingsError(null);
    setSettingsLoading(true);
    try {
      const data = await getAuthSettings();
      const local = toLocal(data);
      setNotifications(local.notifications);
      setSecurity(local.security);
      setMeta(data.meta ?? null);
      updateProfile({ settings: Object.fromEntries(Object.entries(data).filter(([k]) => k !== "meta")) });
    } catch (err) {
      setSettingsError(err);
    } finally {
      setSettingsLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
    return () => clearTimeout(flashTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sessionsQuery = useApi(({ signal }) => getSessions({ signal }), []);
  const summaryQuery = useApi(({ signal }) => getDashboardSummary({ signal }), []);

  const flash = (msg, tone = "success") => {
    clearTimeout(flashTimer.current);
    setSaved(msg);
    setSavedTone(tone);
    flashTimer.current = setTimeout(() => setSaved(""), tone === "error" ? 5500 : 3000);
  };

  /* ---------------- profile ---------------- */

  const handleProfileSave = async (e) => {
    e.preventDefault();
    const errs = {};
    if (profile.name.trim().length < 2) errs.name = "Enter your full name";
    const phone = profile.phone.replace(/[\s()-]/g, "");
    if (phone && !PHONE_RE.test(phone)) errs.phone = "Use international format, e.g. +919876543210";
    setProfileErrors(errs);
    if (Object.keys(errs).length) return;

    setSavingProfile(true);
    try {
      const u = await saveProfile({
        full_name: profile.name.trim(),
        job_title: profile.role.trim(),
        team: profile.team.trim(),
        phone,
      });
      updateProfile({ name: u.name, role: u.role, team: u.team, phone: u.phone, settings: u.settings ?? user?.settings });
      setProfile({ name: u.name, role: u.role ?? "", team: u.team ?? "", phone: u.phone ?? "" });
      if (u.settings) setNotifications(toLocal(u.settings).notifications);
      flash("Profile saved to your account.");
    } catch (err) {
      flash(err?.message ?? "Could not save your profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await fileToAvatar(file);
      const u = await saveProfile({ avatar: dataUrl });
      updateProfile({ avatar: u.avatar });
      flash("Profile picture updated.");
    } catch (err) {
      flash(err?.message ?? "Could not update the profile picture.", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleAvatarRemove = async () => {
    try {
      await saveProfile({ avatar: null });
      updateProfile({ avatar: null });
      flash("Profile picture removed.");
    } catch (err) {
      flash(err?.message ?? "Could not remove the profile picture.", "error");
    }
  };

  /* ---------------- password ---------------- */

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwError("");
    if (!passwords.current) return setPwError("Enter your current password.");
    if (!PW_RULES.every((r) => r.test(passwords.next)))
      return setPwError("New password needs 8+ characters, an uppercase letter and a number.");
    if (passwords.next !== passwords.confirm) return setPwError("Passwords do not match.");

    setSavingPw(true);
    try {
      const r = await changePassword({ currentPassword: passwords.current, newPassword: passwords.next });
      setPasswords({ current: "", next: "", confirm: "" });
      sessionsQuery.refetch();
      flash(
        r?.other_sessions_signed_out
          ? `Password updated. ${r.other_sessions_signed_out} other session(s) were signed out.`
          : "Password updated."
      );
    } catch (err) {
      setPwError(err?.message ?? "Could not change the password.");
    } finally {
      setSavingPw(false);
    }
  };

  /* ---------------- controls ---------------- */

  const handleToggleSetting = async (setter, item, nextValue) => {
    setter((prev) => ({ ...prev, [item.key]: nextValue }));
    setSyncingKey(item.apiKey);
    try {
      const data = await updateAuthSettings({ [item.apiKey]: nextValue });
      updateProfile({ settings: Object.fromEntries(Object.entries(data).filter(([k]) => k !== "meta")) });
      if (data.meta) setMeta(data.meta);
      flash(`${item.label} ${nextValue ? "turned on" : "turned off"}.`);
    } catch (err) {
      setter((prev) => ({ ...prev, [item.key]: !nextValue }));
      flash(err?.message ?? `Could not save ${item.label.toLowerCase()}.`, "error");
    } finally {
      setSyncingKey(null);
    }
  };

  const handleTest = async (channel, label) => {
    setTesting(channel);
    try {
      const r = await sendTestNotification(channel);
      flash(
        r.delivery === "console"
          ? `${label} generated — SMTP isn't configured, so it was printed in the backend terminal.`
          : `${label} sent.`
      );
    } catch (err) {
      flash(err?.message ?? `Could not send the ${label.toLowerCase()}.`, "error");
    } finally {
      setTesting(null);
    }
  };

  /* ---------------- sessions ---------------- */

  const handleRevoke = async (id) => {
    try {
      await revokeSession(id);
      sessionsQuery.refetch();
      flash("Session signed out.");
    } catch (err) {
      flash(err?.message ?? "Could not sign that session out.", "error");
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const r = await revokeOtherSessions();
      sessionsQuery.refetch();
      flash(r?.revoked ? `Signed out ${r.revoked} other session(s).` : "No other sessions were active.");
    } catch (err) {
      flash(err?.message ?? "Could not sign out the other sessions.", "error");
    }
  };

  /* ---------------- derived ---------------- */

  const initials = (profile.name || user?.name || "U")
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const activeAlertsCount = useMemo(() => Object.values(notifications).filter(Boolean).length, [notifications]);
  const activeSecurityCount = useMemo(() => Object.values(security).filter(Boolean).length, [security]);
  const sessions = sessionsQuery.data ?? [];
  const otherSessions = sessions.filter((s) => !s.is_current).length;
  const stats = summaryQuery.data;

  const emailMode = meta?.email_delivery; // smtp | console
  const threshold = meta?.auto_block_threshold ?? 85;

  const noteFor = (apiKey) => {
    switch (apiKey) {
      case "email_alerts":
        return emailMode === "console" ? <Note tone="warn">Email isn't configured on the server (SMTP) — alerts are printed in the backend terminal.</Note> : null;
      case "weekly_digest":
        return emailMode === "console" ? <Note tone="warn">Email isn't configured on the server (SMTP) — digests are printed in the backend terminal.</Note> : null;
      case "two_factor":
        return emailMode === "console" ? <Note tone="warn">Dev mode: codes appear on the sign-in screen and in the backend terminal.</Note> : null;
      case "auto_block":
        return <Note>Current threshold: risk score ≥ {threshold}.</Note>;
      default:
        return null;
    }
  };

  const isDisabled = (item) =>
    syncingKey === item.apiKey ||
    (item.apiKey === "high_risk_only" && !notifications.fraudAlerts);

  const renderToggles = (items, state, setter) => (
    <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
      {items.map((item) => (
        <div key={item.key}>
          <Toggle
            label={item.label}
            description={
              <>
                {item.description}
                {noteFor(item.apiKey)}
              </>
            }
            checked={state[item.key]}
            disabled={isDisabled(item)}
            onChange={(v) => handleToggleSetting(setter, item, v)}
          />
        </div>
      ))}
    </div>
  );

  const settingsBody = (items, state, setter, rows) =>
    settingsLoading ? (
      <div className="space-y-2.5 p-5 lg:p-6">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    ) : settingsError ? (
      <div className="p-5">
        <ErrorState compact error={settingsError} onRetry={loadSettings} title="Settings unavailable" />
      </div>
    ) : (
      renderToggles(items, state, setter)
    );

  const profileForm = (
    <form onSubmit={handleProfileSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
      <Input
        label="Full Name"
        icon={User}
        value={profile.name}
        error={profileErrors.name}
        onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
      />
      <Input
        label="Email Address"
        type="email"
        icon={Mail}
        value={user?.email ?? ""}
        readOnly
        disabled
        hint="Your sign-in ID — it can't be changed here"
      />
      <Input
        label="Job Title (optional)"
        icon={Briefcase}
        placeholder="e.g. Risk Analyst"
        value={profile.role}
        onChange={(e) => setProfile((p) => ({ ...p, role: e.target.value }))}
      />
      <Input
        label="Team (optional)"
        icon={Building2}
        placeholder="e.g. Financial Crime Unit"
        value={profile.team}
        onChange={(e) => setProfile((p) => ({ ...p, team: e.target.value }))}
      />
      <Input
        label="Phone (optional)"
        icon={Phone}
        placeholder="+919876543210"
        inputMode="tel"
        value={profile.phone}
        error={profileErrors.phone}
        hint={profileErrors.phone ? undefined : "Optional · international format with country code"}
        onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
        containerClassName="sm:col-span-2"
      />
      <div className="sm:col-span-2">
        <Button type="submit" icon={Save} loading={savingProfile} disabled={savingProfile}>
          Save Changes
        </Button>
      </div>
    </form>
  );

  return (
    <div className="flex flex-col gap-5">
      {saved && (
        <div
          role={savedTone === "error" ? "alert" : "status"}
          className={cn(
            "animate-fade-up flex items-center gap-2.5 rounded-[4px] border px-4 py-3 font-mono text-xs",
            savedTone === "error"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
              : "border-lime-400/35 bg-lime-400/10 text-lime-300"
          )}
        >
          {savedTone === "error" ? <AlertCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{saved}</span>
        </div>
      )}

      {/* ---------------- Identity header ---------------- */}
      <header className="glass-card tl-static-panel overflow-hidden p-5 lg:p-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="relative w-fit shrink-0">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-[4px] border border-cyan-400/40 bg-gradient-to-br from-cyan-400 to-lime-400 font-mono text-2xl font-bold tracking-wider text-slate-950 shadow-[0_0_24px_-6px_rgba(34,211,238,0.45)] sm:h-24 sm:w-24">
                {user?.avatar ? (
                  <img src={user.avatar} alt="Your profile picture" className="h-full w-full object-cover" />
                ) : (
                  initials
                )}
                {uploading && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-[4px] bg-black/65">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-lime-400 border-t-transparent" />
                  </span>
                )}
              </div>

              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={handleAvatarPick} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="absolute -bottom-2 -right-2 flex h-7 w-7 items-center justify-center rounded-[3px] border border-[#232a32] bg-[#0b0c0f] text-slate-300 transition-colors hover:border-lime-400/60 hover:text-lime-300 disabled:opacity-50"
                aria-label="Change picture"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              {user?.avatar && (
                <button
                  type="button"
                  onClick={handleAvatarRemove}
                  className="absolute -bottom-2 -left-2 flex h-7 w-7 items-center justify-center rounded-[3px] border border-[#232a32] bg-[#0b0c0f] text-slate-300 transition-colors hover:border-rose-500/60 hover:text-rose-300"
                  aria-label="Remove picture"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-lime-400/25 bg-lime-400/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-lime-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-lime-400" />
                  {user?.joined ? `Member since ${new Date(user.joined).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}` : "Active account"}
                </span>
                {user?.role && (
                  <span className="rounded-[3px] border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-cyan-300">
                    {user.role}
                  </span>
                )}
              </div>

              <h1 className="mt-2 truncate font-display text-2xl font-extrabold text-white sm:text-[28px]">
                {user?.name || "TrustLens Analyst"}
              </h1>
              <p className="mt-0.5 truncate font-mono text-xs text-slate-400">
                {[user?.email, user?.team].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
            <div className="grid grid-cols-3 gap-2">
              {[
                ["Alerts", `${activeAlertsCount}/${NOTIFICATION_ITEMS.length}`, "text-cyan-300"],
                ["Security", `${activeSecurityCount}/${SECURITY_ITEMS.length}`, "text-lime-400"],
                ["Sessions", sessionsQuery.loading ? "…" : String(sessions.length), "text-white"],
              ].map(([k, v, cls]) => (
                <div key={k} className="rounded-[4px] border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-center">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">{k}</p>
                  <p className={cn("mt-0.5 font-mono text-sm font-semibold tabular-nums", cls)}>{v}</p>
                </div>
              ))}
            </div>

            <Button
              variant="danger"
              icon={LogOut}
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
            >
              Logout
            </Button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-4">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rounded-[3px] border px-3 py-1.5 font-mono text-xs font-medium transition-colors",
                activeTab === tab.id
                  ? "border-cyan-400/50 bg-cyan-400/12 text-white"
                  : "border-[#232a32] bg-[#050506]/50 text-slate-400 hover:border-white/20 hover:text-slate-200"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* ---------------- Overview ---------------- */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <ChartCard kicker="IDENTITY" title="Profile Information" subtitle="Saved to your account" spotlight={false} className="tl-border-hover-only">
              {profileForm}
            </ChartCard>
          </div>

          <ChartCard kicker="ACTIVITY" title="Account snapshot" subtitle="Your scored transactions" spotlight={false} className="tl-border-hover-only">
            {summaryQuery.loading ? (
              <div className="space-y-2.5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : summaryQuery.error ? (
              <ErrorState compact error={summaryQuery.error} onRetry={summaryQuery.refetch} title="Snapshot unavailable" />
            ) : (
              <dl className="divide-y divide-white/[0.06] text-sm">
                {[
                  ["Transactions scored", formatNumber(stats?.totalTransactions ?? 0)],
                  ["Fraud detected", formatNumber(stats?.fraudDetected ?? 0)],
                  ["Auto-blocked", `${formatNumber(stats?.blockedTransactions ?? 0)} · ${formatCompactCurrency(stats?.blockedAmount ?? 0)}`],
                  ["Member since", user?.joined ? formatDateTime(user.joined) : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-right font-mono font-semibold text-slate-100">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </ChartCard>
        </div>
      )}

      {/* ---------------- Account & security ---------------- */}
      {activeTab === "account" && (
        <div className="flex flex-col gap-4">
          <ChartCard kicker="CREDENTIALS" title="Change Password" subtitle="Other devices are signed out when you change it" spotlight={false} className="tl-border-hover-only">
            <form onSubmit={handlePasswordChange} className="space-y-4" noValidate>
              <Input
                label="Current Password"
                type={showPw ? "text" : "password"}
                icon={Lock}
                placeholder="••••••••"
                autoComplete="current-password"
                value={passwords.current}
                onChange={(e) => setPasswords((p) => ({ ...p, current: e.target.value }))}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/5 hover:text-lime-400"
                    aria-label="Toggle password visibility"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="New Password"
                  type={showPw ? "text" : "password"}
                  icon={KeyRound}
                  placeholder="Min. 8 characters"
                  autoComplete="new-password"
                  value={passwords.next}
                  onChange={(e) => setPasswords((p) => ({ ...p, next: e.target.value }))}
                />
                <Input
                  label="Confirm New Password"
                  type={showPw ? "text" : "password"}
                  icon={KeyRound}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  value={passwords.confirm}
                  onChange={(e) => setPasswords((p) => ({ ...p, confirm: e.target.value }))}
                />
              </div>

              {passwords.next && (
                <div className="flex flex-wrap gap-1.5">
                  {PW_RULES.map((r) => {
                    const ok = r.test(passwords.next);
                    return (
                      <span
                        key={r.label}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 font-mono text-[10px]",
                          ok ? "border-lime-400/40 bg-lime-400/10 text-lime-300" : "border-white/10 text-slate-500"
                        )}
                      >
                        <Check className={cn("h-3 w-3", ok ? "opacity-100" : "opacity-30")} />
                        {r.label}
                      </span>
                    );
                  })}
                </div>
              )}
              {pwError && (
                <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5" /> {pwError}
                </p>
              )}

              <Button type="submit" variant="secondary" icon={KeyRound} loading={savingPw} disabled={savingPw}>
                Update Password
              </Button>
            </form>
          </ChartCard>

          <ChartCard
            kicker="ACCESS LOG"
            title="Active Sessions"
            subtitle="Browsers currently signed in to your account"
            spotlight={false}
            className="tl-border-hover-only"
            action={
              <div className="flex items-center gap-2">
                <span className="rounded-[3px] border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] text-slate-400">
                  {sessions.length} active
                </span>
                {otherSessions > 0 && (
                  <Button variant="secondary" size="sm" icon={LogOut} onClick={handleRevokeOthers}>
                    Sign out others
                  </Button>
                )}
              </div>
            }
          >
            {sessionsQuery.loading ? (
              <div className="space-y-2">
                {[0, 1].map((i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : sessionsQuery.error ? (
              <ErrorState compact error={sessionsQuery.error} onRetry={sessionsQuery.refetch} title="Session list unavailable" />
            ) : (
              <ul className="space-y-2.5">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    title={s.user_agent || undefined}
                    className="flex items-center justify-between gap-3 rounded-[4px] border border-white/8 bg-white/[0.02] px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
                        <Smartphone className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-100">{s.device}</p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                          {[s.ip_address, `last active ${formatDateTime(s.last_seen_at ?? s.issued_at)}`].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                    {s.is_current ? (
                      <span className="shrink-0 rounded-[3px] border border-lime-400/35 bg-lime-400/12 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-lime-300">
                        CURRENT
                      </span>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => handleRevoke(s.id)}>
                        Sign out
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>
        </div>
      )}

      {/* ---------------- Alerts & controls ---------------- */}
      {activeTab === "alerts" && (
        <div className="flex flex-col gap-4">
          {meta && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[4px] border border-white/[0.07] bg-white/[0.02] px-4 py-3 font-mono text-[11px] text-slate-400">
              <span>
                Email:{" "}
                <b className={emailMode === "smtp" ? "text-lime-300" : "text-amber-300"}>
                  {emailMode === "smtp" ? "connected (SMTP)" : "not configured — printed in backend terminal"}
                </b>
              </span>
              <span className="ml-auto flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" icon={Send} loading={testing === "email"} disabled={testing !== null} onClick={() => handleTest("email", "Test email")}>
                  Test email
                </Button>
                <Button variant="ghost" size="sm" icon={Send} loading={testing === "digest"} disabled={testing !== null} onClick={() => handleTest("digest", "Sample digest")}>
                  Send sample digest
                </Button>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              kicker="PREFERENCES"
              title="Notification Settings"
              subtitle="Saved to your account — applied to every new transaction"
              spotlight={false}
              className="tl-border-hover-only"
              bodyClassName="-mx-5 -mb-5 lg:-mx-6 lg:-mb-6"
              action={
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                  <Bell className="h-3.5 w-3.5 text-cyan-300" />
                  {activeAlertsCount}/{NOTIFICATION_ITEMS.length} on
                </span>
              }
            >
              {settingsBody(NOTIFICATION_ITEMS, notifications, setNotifications, 4)}
            </ChartCard>

            <ChartCard
              kicker="PROTECTION"
              title="Security Settings"
              subtitle="Sign-in & auto-block controls"
              spotlight={false}
              className="tl-border-hover-only"
              bodyClassName="-mx-5 -mb-5 lg:-mx-6 lg:-mb-6"
              action={
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-lime-400" />
                  {activeSecurityCount}/{SECURITY_ITEMS.length} on
                </span>
              }
            >
              {settingsBody(SECURITY_ITEMS, security, setSecurity, 4)}
            </ChartCard>
          </div>
        </div>
      )}
    </div>
  );
}
