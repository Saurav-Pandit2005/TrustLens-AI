import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { Transaction } from "../models/Transaction.js";
import { renderMail, sendMail } from "./mailer.js";
import { describeDevice, fingerprint } from "../utils/device.js";

const RANK = { Low: 0, Medium: 1, High: 2, Critical: 3 };
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

/* ------------------------------------------------------------------ */
/*  Fraud alerts (Profile → Alerts & controls → Notification Settings) */
/* ------------------------------------------------------------------ */

/** Which risk levels produce an alert for this user's settings. null = alerts are switched off. */
export function alertThreshold(settings = {}) {
  if (!settings.fraud_alerts) return null;
  return settings.high_risk_only ? RANK.High : RANK.Medium;
}

/** The risk levels that raise an alert for these settings, or null when alerts are off. */
export function alertLevels(settings = {}) {
  const min = alertThreshold(settings);
  return min === null ? null : Object.keys(RANK).filter((l) => RANK[l] >= min);
}

export function qualifiesForAlert(settings, riskLevel) {
  const min = alertThreshold(settings);
  return min !== null && (RANK[riskLevel] ?? 0) >= min;
}

/**
 * Called right after a transaction is analysed. Raises the in-app alert (derived from the
 * transaction itself, see alert.controller), and — depending on the user's toggles —
 * sends an email. Delivery is fire-and-forget so scoring never waits on it.
 */
export function notifyTransaction(user, tx) {
  const s = user.settings ?? {};
  if (!qualifiesForAlert(s, tx.risk_level)) return { raised: false, channels: [] };

  const channels = ["in_app"];
  const jobs = [];
  const label = `${tx.risk_level} risk`;

  if (s.email_alerts) {
    channels.push("email");
    const lines = [
      `Transaction ${tx.transaction_id} for ${inr(tx.amount)} was scored ${tx.risk_score}/100 (${label}, verdict: ${tx.verdict}).`,
      tx.auto_blocked
        ? `It was automatically blocked because your Auto-block control is on (score ≥ ${env.autoBlockThreshold}).`
        : `Recommended action: ${tx.recommended_action}.`,
      ...(tx.evaluation?.triggered_rules?.length
        ? [`Rules triggered: ${tx.evaluation.triggered_rules.map((r) => r.rule).join(", ")}.`]
        : []),
    ];
    jobs.push(
      sendMail({
        to: user.email,
        subject: `[TrustLens] ${label} transaction ${tx.transaction_id}`,
        text: lines.join("\n"),
        html: renderMail({
          heading: `${label} transaction detected`,
          lines,
          cta: { label: "Review in TrustLens", url: `${env.appUrl}/#/history` },
          footer: "You receive this because Email alerts are on in Profile → Alerts & controls.",
        }),
      })
    );
  }

  Promise.allSettled(jobs).catch(() => {});
  return { raised: true, channels };
}

/* ------------------------------------------------------------------ */
/*  New-login detection (Security Settings → New login alerts)         */
/* ------------------------------------------------------------------ */

/**
 * Remember this browser+IP and, when it was never seen before (and it is not the very first
 * login), email the user. `user` must have been loaded with `+known_logins`.
 */
export async function trackLogin(user, req) {
  const ua = String(req.get("User-Agent") || "");
  const ip = req.ip || "";
  const fp = fingerprint(ua, ip);
  const now = new Date();

  const known = user.known_logins ?? [];
  const existing = known.find((k) => k.fingerprint === fp);
  const firstEver = known.length === 0;

  if (existing) {
    existing.last_seen = now;
  } else {
    known.push({ fingerprint: fp, user_agent: ua.slice(0, 300), ip_address: ip, first_seen: now, last_seen: now });
    if (known.length > 20) known.splice(0, known.length - 20);
  }
  user.known_logins = known;
  await user.save();

  const isNew = !existing && !firstEver;
  if (isNew && user.settings?.login_alerts) {
    const when = now.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
    const lines = [
      `A new sign-in to your TrustLens account was detected.`,
      `Device: ${describeDevice(ua)}`,
      `IP address: ${ip || "unknown"}`,
      `Time: ${when}`,
      `If this was you, no action is needed. If not, change your password right away from Profile → Account & security.`,
    ];
    sendMail({
      to: user.email,
      subject: "[TrustLens] New sign-in to your account",
      text: lines.join("\n"),
      html: renderMail({
        heading: "New sign-in detected",
        lines,
        footer: "You receive this because New login alerts are on in Profile → Alerts & controls.",
      }),
    }).catch(() => {});
  }
  return { isNew };
}

/* ------------------------------------------------------------------ */
/*  Weekly digest (Notification Settings → Weekly digest)              */
/* ------------------------------------------------------------------ */

export async function buildDigest(user, now = new Date()) {
  const since = new Date(now.getTime() - 7 * 864e5);
  const match = { user: user._id, occurred_at: { $gte: since, $lte: now } };

  const [agg, top] = await Promise.all([
    Transaction.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          fraud: { $sum: { $cond: [{ $eq: ["$verdict", "Fraud"] }, 1, 0] } },
          suspicious: { $sum: { $cond: [{ $eq: ["$verdict", "Suspicious"] }, 1, 0] } },
          autoBlocked: { $sum: { $cond: ["$auto_blocked", 1, 0] } },
          blockedAmount: { $sum: { $cond: ["$auto_blocked", "$amount", 0] } },
          avgRisk: { $avg: "$risk_score" },
        },
      },
    ]),
    Transaction.find(match).sort({ risk_score: -1 }).limit(3).select("transaction_id amount risk_score risk_level"),
  ]);

  const a = agg[0] ?? { total: 0, fraud: 0, suspicious: 0, autoBlocked: 0, blockedAmount: 0, avgRisk: 0 };
  const lines = [
    `Here is your TrustLens summary for the last 7 days.`,
    `Transactions scored: ${a.total}`,
    `Fraud: ${a.fraud} · Suspicious: ${a.suspicious}`,
    `Auto-blocked: ${a.autoBlocked} (${inr(a.blockedAmount)})`,
    `Average risk score: ${Math.round(a.avgRisk || 0)}/100`,
    ...(top.length
      ? [`Highest-risk transactions: ${top.map((t) => `${t.transaction_id} (${t.risk_score})`).join(", ")}`]
      : [`No transactions were scored this week.`]),
  ];
  return { lines, stats: a };
}

export async function sendDigest(user, now = new Date()) {
  const { lines } = await buildDigest(user, now);
  return sendMail({
    to: user.email,
    subject: "[TrustLens] Your weekly fraud summary",
    text: lines.join("\n"),
    html: renderMail({
      heading: "Weekly fraud summary",
      lines,
      cta: { label: "Open dashboard", url: `${env.appUrl}/#/dashboard` },
      footer: "You receive this because Weekly digest is on in Profile → Alerts & controls.",
    }),
  });
}

/** Digests go out on Monday from 08:00 (server time), once per week. */
export function isDigestDue(now, lastSent) {
  if (now.getDay() !== 1 || now.getHours() < 8) return false;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return !lastSent || lastSent < startOfToday;
}

export async function runDigestSweep(now = new Date()) {
  if (now.getDay() !== 1 || now.getHours() < 8) return 0;
  const users = await User.find({ "settings.weekly_digest": true });
  let sent = 0;
  for (const u of users) {
    if (!isDigestDue(now, u.last_digest_at)) continue;
    const r = await sendDigest(u, now);
    if (r.ok) {
      u.last_digest_at = now;
      await u.save();
      sent += 1;
    }
  }
  return sent;
}

export function startDigestScheduler() {
  const tick = () => runDigestSweep().catch((e) => console.error("[digest] sweep failed:", e.message));
  setTimeout(tick, 15_000).unref();
  setInterval(tick, 60 * 60_000).unref();
}
