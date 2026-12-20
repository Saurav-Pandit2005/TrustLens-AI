import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup, configure } from "@testing-library/react";
configure({ asyncUtilTimeout: 12000 });
import userEvent from "@testing-library/user-event";
import React from "react";
import App from "../src/App.jsx";

globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
window.scrollTo = () => {};
HTMLCanvasElement.prototype.getContext = () => null;
const errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.map(String).join(" ")); };

const API = process.env.VITE_API_BASE_URL;
const EMAIL = `ui${Date.now()}@example.com`;
let PW = "Passw0rdX";

const go = (hash) => { window.location.hash = hash; };
const mount = (hash) => { cleanup(); go(hash); return render(<App />); };
const api = async (method, path, body, token) => {
  const r = await fetch(API + "/api/v1" + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
};
const field = (label) => screen.getByLabelText(new RegExp(label, "i"));

async function loginUi(email, pw) {
  mount("#/login");
  const u = userEvent.setup();
  await u.type(await screen.findByLabelText(/^email/i), email);
  await u.type(screen.getByLabelText(/^password/i), pw);
  await u.click(screen.getByRole("button", { name: /log in/i }));
  return u;
}

beforeEach(() => { errors.length = 0; });

describe("auth UI against the real backend", () => {
  it("signup → lands on the entry sequence, session has a token", async () => {
    mount("#/signup");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText(/full name/i), "UI Tester");
    await u.type(screen.getByLabelText(/^email/i), EMAIL);
    await u.type(document.getElementById("password"), PW);
    await u.type(document.getElementById("confirmPassword"), PW);
    await u.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => expect(window.location.hash).toBe("#/entering"));
    const s = JSON.parse(localStorage.getItem("trustlens.session"));
    expect(s.token).toBeTruthy();
    expect(s.settings.two_factor).toBe(false);
  });

  it("login: wrong password shows the server error (no fake 'health-verified' session)", async () => {
    localStorage.clear();
    const u = await loginUi(EMAIL, "WrongPass1");
    expect(await screen.findByText(/invalid email or password/i)).toBeTruthy();
    expect(localStorage.getItem("trustlens.session")).toBeNull();
  });

  it("FORGOT PASSWORD end-to-end: request → reset link → new password → login works, old one rejected", async () => {
    localStorage.clear();
    mount("#/login");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("link", { name: /forgot password/i }));
    await waitFor(() => expect(window.location.hash).toBe("#/forgot-password"));
    await u.type(await screen.findByLabelText(/^email/i), EMAIL);
    await u.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(await screen.findByText(/password reset link has been sent/i)).toBeTruthy();
    const link = (await screen.findByRole("link", { name: /choose a new password/i })).getAttribute("href");
    expect(link).toContain("#/reset-password?token=");

    mount(new URL(link).hash);
    const u2 = userEvent.setup();
    await u2.type(await screen.findByLabelText(/^new password/i), "weak");
    await u2.type(screen.getByLabelText(/confirm password/i), "weak");
    await u2.click(screen.getByRole("button", { name: /update password/i }));
    expect(await screen.findByText(/choose a stronger password/i)).toBeTruthy();

    PW = "BrandNew9Pass";
    const pw = screen.getByLabelText(/^new password/i);
    await u2.clear(pw); await u2.type(pw, PW);
    const cf = screen.getByLabelText(/confirm password/i);
    await u2.clear(cf); await u2.type(cf, PW);
    await u2.click(screen.getByRole("button", { name: /update password/i }));
    expect(await screen.findByText(/password updated/i)).toBeTruthy();
    await waitFor(() => expect(window.location.hash).toBe("#/login"), { timeout: 6000 });

    await loginUi(EMAIL, "Passw0rdX");
    expect(await screen.findByText(/invalid email or password/i)).toBeTruthy();
    cleanup();
    await loginUi(EMAIL, PW);
    await waitFor(() => expect(window.location.hash).toBe("#/entering"));
  });

  it("reset page with a broken link explains itself; used link is rejected with a way forward", async () => {
    mount("#/reset-password");
    expect(await screen.findByText(/incomplete/i)).toBeTruthy();
    mount(`#/reset-password?token=${"a".repeat(64)}&email=${EMAIL}`);
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText(/^new password/i), "Another1Pass");
    await u.type(screen.getByLabelText(/confirm password/i), "Another1Pass");
    await u.click(screen.getByRole("button", { name: /update password/i }));
    expect(await screen.findByText(/invalid or has expired/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /request a new link/i })).toBeTruthy();
  });
});

describe("profile UI against the real backend", () => {
  async function openProfile() {
    localStorage.clear();
    await loginUi(EMAIL, PW);
    await waitFor(() => expect(localStorage.getItem("trustlens.session")).toBeTruthy());
    mount("#/profile");
    return userEvent.setup();
  }

  it("overview: no fake defaults, email is read-only, save persists to the server", async () => {
    const u = await openProfile();
    expect(await screen.findByText("Profile Information")).toBeTruthy();
    expect(screen.queryByText(/verified analyst/i)).toBeNull();
    expect(screen.queryByDisplayValue("Financial Crime Unit")).toBeNull();
    expect(screen.getByLabelText(/email address/i).disabled).toBe(true);

    const title = screen.getByLabelText(/job title/i);
    await u.type(title, "Risk Analyst");
    await u.type(screen.getByLabelText(/^team/i), "FCU");
    await u.type(screen.getByLabelText(/phone/i), "12345");
    await u.click(screen.getByRole("button", { name: /save changes/i }));
    expect(await screen.findByText(/international format|e\.g\. \+919876543210|use international/i)).toBeTruthy();
    const ph = screen.getByLabelText(/phone/i);
    await u.clear(ph); await u.type(ph, "+919876543210");
    await u.click(screen.getByRole("button", { name: /save changes/i }));
    expect(await screen.findByText(/profile saved to your account/i)).toBeTruthy();

    const tok = JSON.parse(localStorage.getItem("trustlens.session")).token;
    const me = await api("GET", "/auth/me", null, tok);
    expect(me.job_title).toBe("Risk Analyst");
    expect(me.team).toBe("FCU");
    expect(me.phone).toBe("+919876543210");
  });

  it("alerts & controls: every toggle persists; SMS blocked with a reason; 2FA/sessions/timeouts wired", async () => {
    const u = await openProfile();
    await u.click(await screen.findByRole("button", { name: /alerts & controls/i }));
    const sw = async (name) => await screen.findByRole("switch", { name });
    const tok = () => JSON.parse(localStorage.getItem("trustlens.session")).token;

    expect((await sw("SMS alerts")).disabled).toBe(true);
    expect(await screen.findByText(/SMS provider not configured/i)).toBeTruthy();

    for (const [label, key] of [["Weekly digest", "weekly_digest"], ["Email alerts", "email_alerts"], ["Real-time fraud alerts", "fraud_alerts"], ["New login alerts", "login_alerts"], ["Auto-block high-risk transactions", "auto_block"], ["Auto sign-out after 15 min", "session_timeout"]]) {
      const el = await sw(label);
      const before = el.getAttribute("aria-checked") === "true";
      await u.click(el);
      await waitFor(async () => {
        const s = await api("GET", "/auth/settings", null, tok());
        expect(s[key]).toBe(!before);
      });
    }
    // high-risk-only is disabled while fraud alerts are off
    expect((await sw("High-risk only")).disabled).toBe(true);
    // turn session timeout back off so later tests aren't affected
    await u.click(await sw("Auto sign-out after 15 min"));
    await u.click(await sw("Real-time fraud alerts"));

    await u.click(await sw("Two-factor authentication"));
    await waitFor(async () => expect((await api("GET", "/auth/settings", null, tok())).two_factor).toBe(true));
    await u.click(await sw("Two-factor authentication"));
    await waitFor(async () => expect((await api("GET", "/auth/settings", null, tok())).two_factor).toBe(false));

    await u.click(screen.getByRole("button", { name: /^test email$/i }));
    expect((await screen.findAllByText(/printed in the backend terminal/i)).length).toBeGreaterThan(0);
  });

  it("account: change password works for real; wrong current password is explained", async () => {
    const u = await openProfile();
    await u.click(await screen.findByRole("button", { name: /account & security/i }));
    await u.type(await screen.findByLabelText(/current password/i), "NotMyPass1");
    await u.type(screen.getByLabelText(/^new password/i), "Changed2Pass");
    await u.type(screen.getByLabelText(/confirm new password/i), "Changed2Pass");
    await u.click(screen.getByRole("button", { name: /update password/i }));
    expect(await screen.findByText(/current password is incorrect/i)).toBeTruthy();

    const cur = screen.getByLabelText(/current password/i);
    await u.clear(cur); await u.type(cur, PW);
    await u.click(screen.getByRole("button", { name: /update password/i }));
    expect(await screen.findByText(/password updated/i)).toBeTruthy();
    PW = "Changed2Pass";
    expect(await screen.findByText("CURRENT")).toBeTruthy();
  });

  it("session revoked elsewhere → next call signs this browser out and login explains why", async () => {
    const u = await openProfile();
    const tok = JSON.parse(localStorage.getItem("trustlens.session")).token;
    const sessions = await api("GET", "/auth/sessions", null, tok);
    await api("DELETE", `/auth/sessions/${sessions.items[0].id}`, null, tok);
    mount("#/history"); // any API call now gets a 401 from the revoked session
    await waitFor(() => expect(window.location.hash).toBe("#/login"), { timeout: 8000 });
    expect(await screen.findByText(/session has ended/i)).toBeTruthy();
  });
});

describe("two-factor login UI", () => {
  it("password step → code step → wrong code → right code opens the session", async () => {
    localStorage.clear();
    let r = await api("POST", "/auth/login", { email: EMAIL, password: PW });
    const tok = r.access_token;
    await api("PATCH", "/auth/settings", { two_factor: true }, tok);

    const u = await loginUi(EMAIL, PW);
    expect(await screen.findByText(/two-step verification/i)).toBeTruthy();
    const dev = (await screen.findByText(/development mode/i)).closest("div").textContent.match(/\b(\d{6})\b/)[1];
    expect(localStorage.getItem("trustlens.session")).toBeNull();

    const code = screen.getByLabelText(/verification code/i);
    await u.type(code, dev === "000000" ? "111111" : "000000");
    await u.click(screen.getByRole("button", { name: /verify & sign in/i }));
    expect(await screen.findByText(/incorrect code/i)).toBeTruthy();
    await u.clear(code); await u.type(code, dev);
    await u.click(screen.getByRole("button", { name: /verify & sign in/i }));
    await waitFor(() => expect(window.location.hash).toBe("#/entering"));
    const s = JSON.parse(localStorage.getItem("trustlens.session"));
    await api("PATCH", "/auth/settings", { two_factor: false }, s.token);
  });
});

describe("app pages", () => {
  it("transaction check → result shows rules as warnings, auto-block, bands; bell opens without crashing", async () => {
    localStorage.clear();
    await loginUi(EMAIL, PW);
    await waitFor(() => expect(localStorage.getItem("trustlens.session")).toBeTruthy());
    const t0 = JSON.parse(localStorage.getItem("trustlens.session")).token;
    await api("PATCH", "/auth/settings", { auto_block: true, fraud_alerts: true, high_risk_only: false, email_alerts: true }, t0);
    mount("#/transaction-check");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: /high-risk sample/i }));
    await u.click(screen.getByRole("button", { name: /^check transaction$/i }));
    expect(await screen.findByText(/^auto-blocked$/i, {}, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText(/HIGH_AMOUNT/)).toBeTruthy();
    expect(screen.queryByText(/No warnings raised/i)).toBeNull();
    expect(screen.getByText(/High 60–100/)).toBeTruthy();
    expect(screen.getAllByText(/raises risk/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Alert raised/i)).toBeTruthy();
    expect(document.querySelector(".recharts-responsive-container")).toBeTruthy(); // SHAP chart is rendered
    expect(screen.getByText(/₹485,000 exceeds ₹200,000/)).toBeTruthy();

    errors.length = 0;
    await u.click(screen.getByRole("button", { name: /^alerts$/i }));
    expect(await screen.findByText(/auto-blocked · /i)).toBeTruthy();
    expect(errors.filter((e) => /setMenuOpen|not defined/.test(e))).toEqual([]);
  });

  it("dashboard insight panel now receives SHAP drivers + rules; history shows BLOCKED", async () => {
    mount("#/dashboard");
    expect((await screen.findAllByText(/SHAP feature drivers/i, {}, { timeout: 15000 })).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByText(/raises|↑/).length).toBeGreaterThan(0), { timeout: 15000 });
    expect(screen.getByText(/Critical \(80\+\)/)).toBeTruthy();
    mount("#/history");
    expect((await screen.findAllByText("BLOCKED", {}, { timeout: 15000 })).length).toBeGreaterThan(0);
  });

  it("enter console shows the real model metric, not the hard-coded one", async () => {
    mount("#/entering");
    expect(await screen.findByText(/AI RISK CONSOLE/i)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/103 automated tests/);
  });
});
