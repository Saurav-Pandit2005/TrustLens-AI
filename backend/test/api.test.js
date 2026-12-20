/**
 * Integration tests: real Express app + real MongoDB, with a tiny fake ML service.
 *   MONGODB_TEST_URI=mongodb://127.0.0.1:27017/trustlens_test npm test
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

let base, mlServer, mongoose, models, srv;
const logs = [];

before(async () => {
  mlServer = http.createServer((req, res) => {
    if (req.url === "/health") return res.end(JSON.stringify({ model: "fake", model_version: "t-1", roc_auc: 0.9 }));
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const t = JSON.parse(body);
      const score = Math.min(100, Math.round(t.amount / 5000));
      const level = score >= 80 ? "Critical" : score >= 60 ? "High" : score >= 30 ? "Medium" : "Low";
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({
        risk_score: score, risk_level: level, verdict: score >= 80 ? "Fraud" : score >= 50 ? "Suspicious" : "Safe",
        confidence: score / 100, recommended_action: "Review", ml_risk_score: score, rule_score: 10,
        risk_factors: [{ feature: "amount", impact: 60, direction: "increases_risk", explanation: "x" }],
        triggered_rules: [{ rule: "HIGH_AMOUNT", impact: 25, reason: "big" }],
        model_version: "t-1", evaluated_at: new Date().toISOString(),
      }));
    });
  });
  await new Promise((r) => mlServer.listen(0, r));

  process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017/trustlens_test";
  process.env.JWT_SECRET = "test-secret";
  process.env.ML_SERVICE_URL = `http://127.0.0.1:${mlServer.address().port}`;
  process.env.SMTP_HOST = "";
  process.env.NODE_ENV = "test";

  mongoose = (await import("mongoose")).default;
  const { connectDB } = await import("../src/config/db.js");
  await connectDB();
  await mongoose.connection.dropDatabase();
  models = {
    User: (await import("../src/models/User.js")).User,
    Session: (await import("../src/models/Session.js")).Session,
    Transaction: (await import("../src/models/Transaction.js")).Transaction,
  };
  const origLog = console.log;
  console.log = (...a) => { logs.push(a.join(" ")); };
  const app = (await import("../src/app.js")).default;
  console.log = origLog;
  srv = app.listen(0);
  base = `http://127.0.0.1:${srv.address().port}/api/v1`;
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  mlServer.close();
  srv.close();
});

const call = async (method, path, { token, body, headers } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const EMAIL = "ana@example.com";
const PW = "Passw0rdX";
let token;

const txn = (id, amount) => ({
  transaction_id: id, amount, account_age: 5, previous_amount: 100, transaction_frequency: 2,
  international_transfer: false, new_recipient: false, is_new_device: false,
  transaction_type: "Transfer", location: "Mumbai, IN", device_type: "Mobile App",
});

test("register enforces password policy and returns profile fields + settings", async () => {
  assert.equal((await call("POST", "/auth/register", { body: { email: EMAIL, password: "weakpass" } })).status, 422);
  const r = await call("POST", "/auth/register", { body: { email: EMAIL, password: PW, full_name: "Ana Roy" } });
  assert.equal(r.status, 201);
  assert.equal(r.body.settings.two_factor, false);
  assert.equal(r.body.job_title, "");
  token = r.body.access_token;
  assert.equal((await call("POST", "/auth/register", { body: { email: EMAIL, password: PW } })).status, 409);
});

test("login: wrong password 401, right password gives a session", async () => {
  assert.equal((await call("POST", "/auth/login", { body: { email: EMAIL, password: "nope" } })).status, 401);
  const r = await call("POST", "/auth/login", { body: { email: EMAIL, password: PW } });
  assert.equal(r.status, 200);
  assert.ok(r.body.access_token);
});

test("profile PATCH persists name/title/team/phone and rejects email change & bad phone", async () => {
  const ok = await call("PATCH", "/auth/profile", { token, body: { full_name: "Ana R", job_title: "Analyst", team: "FCU", phone: "+91 98765 43210" } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.phone, "+919876543210");
  const me = await call("GET", "/auth/me", { token });
  assert.equal(me.body.job_title, "Analyst");
  assert.equal(me.body.password_hash, undefined);
  assert.equal((await call("PATCH", "/auth/profile", { token, body: { email: "x@y.com" } })).status, 422);
  assert.equal((await call("PATCH", "/auth/profile", { token, body: { phone: "12345" } })).status, 422);
  assert.equal((await call("PATCH", "/auth/profile", { token, body: { avatar: "javascript:alert(1)" } })).status, 422);
});

test("settings: SMS needs a provider; unknown keys rejected", async () => {
  const s = await call("GET", "/auth/settings", { token });
  assert.equal(s.body.meta.sms_delivery, "unavailable");
  assert.equal((await call("PATCH", "/auth/settings", { token, body: { sms_alerts: true } })).status, 409);
  assert.equal((await call("PATCH", "/auth/settings", { token, body: { nope: true } })).status, 400);
  assert.equal((await call("PATCH", "/auth/settings", { token, body: { weekly_digest: "yes" } })).status, 422);
});

test("analyze: auto-block ON blocks >= threshold; OFF does not; blocked amount only counts auto-blocked", async () => {
  const hi = await call("POST", "/transactions/analyze", { token, body: txn("T-HI", 460000) }); // score 92
  assert.equal(hi.status, 201);
  assert.equal(hi.body.auto_blocked, true);
  assert.match(hi.body.recommended_action, /Automatically blocked/);
  assert.ok(typeof hi.body.inference_time_ms === "number");
  assert.deepEqual(hi.body.alerts.channels.sort(), ["email", "in_app"]);

  const mid = await call("POST", "/transactions/analyze", { token, body: txn("T-MID", 350000) }); // 70
  assert.equal(mid.body.auto_blocked, false);

  await call("PATCH", "/auth/settings", { token, body: { auto_block: false } });
  const off = await call("POST", "/transactions/analyze", { token, body: txn("T-OFF", 480000) });
  assert.equal(off.body.auto_blocked, false);

  const sum = await call("GET", "/analytics/summary", { token });
  assert.equal(sum.body.blocked_amount, 460000);
  assert.equal(sum.body.blocked_transactions, 1);
  assert.equal(sum.body.critical_risk_transactions, 2);
  assert.equal(sum.body.high_risk_transactions, 3);
});

test("alerts follow the user's controls", async () => {
  await call("POST", "/transactions/analyze", { token, body: txn("T-MED", 200000) }); // 40 = Medium
  let a = await call("GET", "/alerts", { token });
  assert.ok(a.body.items.some((i) => i.transaction_id === "T-MED"));
  await call("PATCH", "/auth/settings", { token, body: { high_risk_only: true } });
  a = await call("GET", "/alerts", { token });
  assert.ok(!a.body.items.some((i) => i.transaction_id === "T-MED"));
  assert.ok(a.body.items.some((i) => i.transaction_id === "T-HI"));
  await call("PATCH", "/auth/settings", { token, body: { fraud_alerts: false } });
  a = await call("GET", "/alerts", { token });
  assert.equal(a.body.muted, true);
  assert.equal(a.body.items.length, 0);
  const quiet = await call("POST", "/transactions/analyze", { token, body: txn("T-QUIET", 470000) });
  assert.equal(quiet.body.alerts.raised, false);
  await call("PATCH", "/auth/settings", { token, body: { fraud_alerts: true, high_risk_only: false } });
});

test("getOne exposes risk_factors / triggered_rules at the top level; occurred_at is honoured", async () => {
  const when = new Date(Date.now() - 3 * 864e5).toISOString();
  await call("POST", "/transactions/analyze", { token, body: { ...txn("T-PAST", 10000), transaction_time: when } });
  const one = await call("GET", "/transactions/T-HI", { token });
  assert.equal(one.body.triggered_rules[0].rule, "HIGH_AMOUNT");
  assert.equal(one.body.risk_factors[0].feature, "amount");
  const day = await call("GET", `/transactions?date_from=${encodeURIComponent(new Date(Date.now() - 864e5).toISOString())}`, { token });
  assert.ok(!day.body.items.some((i) => i.transaction_id === "T-PAST"));
  assert.equal((await call("POST", "/transactions/analyze", { token, body: { ...txn("T-FUT", 1), transaction_time: new Date(Date.now() + 9 * 864e5).toISOString() } })).status, 422);
  const blocked = await call("GET", "/transactions?status=BLOCKED", { token });
  assert.equal(blocked.body.total, 1);
});

test("change password: wrong current 403, same 422, success signs out other sessions", async () => {
  const second = (await call("POST", "/auth/login", { body: { email: EMAIL, password: PW } })).body.access_token;
  assert.equal((await call("POST", "/auth/change-password", { token, body: { current_password: "bad", new_password: "NewPassw0rd" } })).status, 403);
  assert.equal((await call("POST", "/auth/change-password", { token, body: { current_password: PW, new_password: PW } })).status, 422);
  const ok = await call("POST", "/auth/change-password", { token, body: { current_password: PW, new_password: "NewPassw0rd" } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.other_sessions_signed_out >= 1);
  assert.equal((await call("GET", "/auth/me", { token })).status, 200); // this browser stays in
  assert.equal((await call("GET", "/auth/me", { token: second })).status, 401); // others are out
  assert.equal((await call("POST", "/auth/login", { body: { email: EMAIL, password: "NewPassw0rd" } })).status, 200);
});

test("forgot/reset password: generic response, one-time token, old sessions revoked", async () => {
  const unknown = await call("POST", "/auth/forgot-password", { body: { email: "ghost@example.com" } });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.dev_reset_link, undefined);

  const f = await call("POST", "/auth/forgot-password", { body: { email: EMAIL } });
  assert.equal(f.status, 200);
  assert.equal(f.body.message, unknown.body.message);
  const link = new URL(f.body.dev_reset_link.replace("/#/", "/"));
  const resetToken = link.searchParams.get("token");

  assert.equal((await call("POST", "/auth/reset-password", { body: { email: EMAIL, token: "0".repeat(64), password: "Another1Pass" } })).status, 400);
  assert.equal((await call("POST", "/auth/reset-password", { body: { email: EMAIL, token: resetToken, password: "short" } })).status, 422);
  assert.equal((await call("POST", "/auth/reset-password", { body: { email: EMAIL, token: resetToken, password: "Another1Pass" } })).status, 200);
  assert.equal((await call("POST", "/auth/reset-password", { body: { email: EMAIL, token: resetToken, password: "Another1Pass2" } })).status, 400); // single use
  assert.equal((await call("GET", "/auth/me", { token })).status, 401);
  assert.equal((await call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" } })).status, 200);
  token = (await call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" } })).body.access_token;
});

test("reset token expires", async () => {
  const f = await call("POST", "/auth/forgot-password", { body: { email: EMAIL } });
  const t = new URL(f.body.dev_reset_link.replace("/#/", "/")).searchParams.get("token");
  await models.User.updateOne({ email: EMAIL }, { password_reset_expires: new Date(Date.now() - 1000) });
  assert.equal((await call("POST", "/auth/reset-password", { body: { email: EMAIL, token: t, password: "Another1Pass3" } })).status, 400);
});

test("two-factor: login needs the emailed OTP; wrong code counts attempts; code is single use", async () => {
  assert.equal((await call("PATCH", "/auth/settings", { token, body: { two_factor: true } })).status, 200);
  const l = await call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" } });
  assert.equal(l.body.requires_otp, true);
  assert.equal(l.body.access_token, undefined);
  const ch = l.body.challenge_token;

  assert.equal((await call("POST", "/auth/verify-otp", { body: { challenge_token: ch, code: l.body.dev_code === "000000" ? "111111" : "000000" } })).status, 401);
  assert.equal((await call("POST", "/auth/verify-otp", { body: { challenge_token: "garbage", code: l.body.dev_code } })).status, 401);
  assert.equal((await call("POST", "/auth/resend-otp", { body: { challenge_token: ch } })).status, 429); // too soon

  const ok = await call("POST", "/auth/verify-otp", { body: { challenge_token: ch, code: l.body.dev_code } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.access_token);
  assert.equal((await call("POST", "/auth/verify-otp", { body: { challenge_token: ch, code: l.body.dev_code } })).status, 401);
  token = ok.body.access_token;
  await call("PATCH", "/auth/settings", { token, body: { two_factor: false } });
});

test("OTP locks after 5 wrong attempts", async () => {
  await call("PATCH", "/auth/settings", { token, body: { two_factor: true } });
  const l = await call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" } });
  const bad = l.body.dev_code === "123456" ? "654321" : "123456";
  for (let i = 0; i < 5; i++) await call("POST", "/auth/verify-otp", { body: { challenge_token: l.body.challenge_token, code: bad } });
  assert.equal((await call("POST", "/auth/verify-otp", { body: { challenge_token: l.body.challenge_token, code: l.body.dev_code } })).status, 429);
  await call("PATCH", "/auth/settings", { token, body: { two_factor: false } });
});

test("sessions: list, revoke one, sign out others, logout", async () => {
  const other = (await call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" }, headers: { "user-agent": "Mozilla/5.0 (Windows NT 10) Chrome/120" } })).body.access_token;
  const list = await call("GET", "/auth/sessions", { token });
  assert.ok(list.body.items.filter((s) => s.is_current).length === 1);
  const otherRow = list.body.items.find((s) => !s.is_current && /Chrome/.test(s.device));
  assert.ok(otherRow);
  assert.equal((await call("DELETE", `/auth/sessions/${otherRow.id}`, { token })).status, 200);
  assert.equal((await call("GET", "/auth/me", { token: other })).status, 401);
  assert.equal((await call("DELETE", "/auth/sessions/not-an-id", { token })).status, 404);
  await call("DELETE", "/auth/sessions", { token });
  assert.equal((await call("GET", "/auth/sessions", { token })).body.total, 1);
  const out = await call("POST", "/auth/logout", { token });
  assert.equal(out.status, 200);
  assert.equal((await call("GET", "/auth/me", { token })).status, 401);
  token = (await call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" } })).body.access_token;
});

test("idle timeout: only when the control is on; background polls don't count as activity", async () => {
  await call("PATCH", "/auth/settings", { token, body: { session_timeout: true } });
  const past = new Date(Date.now() - 20 * 60_000);
  await models.Session.updateMany({ user: (await models.User.findOne({ email: EMAIL }))._id }, { last_seen_at: past });
  // background poll after 20 idle minutes is still rejected and does not refresh last_seen
  const r = await call("GET", "/alerts", { token, headers: { "x-background": "1" } });
  assert.equal(r.status, 401);
  assert.match(r.body.detail, /inactivity/);
  token = (await call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" } })).body.access_token;
  await call("PATCH", "/auth/settings", { token, body: { session_timeout: false } });
  await models.Session.updateMany({}, { last_seen_at: past });
  assert.equal((await call("GET", "/auth/me", { token })).status, 200); // control off -> no timeout
});

test("new-login alert emails only for unseen browser/IP, and only when enabled", async () => {
  const captured = [];
  const orig = console.log;
  console.log = (...a) => captured.push(a.join(" "));
  try {
    const mk = (agent) => call("POST", "/auth/login", { body: { email: EMAIL, password: "Another1Pass" }, headers: { "user-agent": agent } });
    const edge = "Mozilla/5.0 (Windows NT 10.0) Chrome/120 Edg/120";
    await mk(edge); // unseen -> alert
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(captured.filter((l) => l.includes("New sign-in to your account")).length, 1);
    await mk(edge); // seen -> no new alert
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(captured.filter((l) => l.includes("New sign-in to your account")).length, 1);

    await call("PATCH", "/auth/settings", { token, body: { login_alerts: false } });
    await mk("Mozilla/5.0 (X11; Linux x86_64) Firefox/121");
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(captured.filter((l) => l.includes("New sign-in to your account")).length, 1); // control off -> silent
    await call("PATCH", "/auth/settings", { token, body: { login_alerts: true } });
  } finally {
    console.log = orig;
  }
});

test("rate limiter blocks after the limit", async () => {
  const { rateLimit } = await import("../src/middleware/rateLimit.js");
  process.env.RATE_LIMIT_IN_TEST = "1";
  try {
    const rl = rateLimit({ windowMs: 1000, max: 2 });
    const run = () => new Promise((res) => rl({ ip: "1.1.1.1" }, { set() {} }, (e) => res(e)));
    assert.equal(await run(), undefined);
    assert.equal(await run(), undefined);
    assert.equal((await run()).status, 429);
  } finally {
    delete process.env.RATE_LIMIT_IN_TEST;
  }
});

test("digest + test notifications", async () => {
  const d = await call("POST", "/auth/notifications/test", { token, body: { channel: "digest" } });
  assert.equal(d.status, 200);
  assert.equal(d.body.delivery, "console");
  assert.equal((await call("POST", "/auth/notifications/test", { token, body: { channel: "sms" } })).status, 409);
  assert.equal((await call("POST", "/auth/notifications/test", { token, body: { channel: "pigeon" } })).status, 422);
  const { isDigestDue } = await import("../src/services/notify.js");
  const monday9 = new Date(2026, 11, 14, 9, 0); // Mon 14 Dec 2026
  assert.equal(isDigestDue(monday9, null), true);
  assert.equal(isDigestDue(monday9, new Date(2026, 11, 14, 8, 30)), false);
  assert.equal(isDigestDue(new Date(2026, 11, 15, 9, 0), null), false);
});

test("protected routes need a token; health works", async () => {
  assert.equal((await call("GET", "/transactions")).status, 401);
  const h = await call("GET", "/health");
  assert.equal(h.body.database, "connected");
  assert.equal(h.body.model_roc_auc, 0.9);
});
