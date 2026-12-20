import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Check, CheckCircle2, Eye, EyeOff, Lock } from "lucide-react";
import * as api from "../services/fraudApi";
import Logo from "../components/Logo";
import Backdrop from "../components/Backdrop";
import { markIntroSeen } from "./HeroPage";
import "../styles/auth.css";

const RULES = [
  { label: "8+ characters", test: (p) => p.length >= 8 },
  { label: "Uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { label: "Number", test: (p) => /\d/.test(p) },
];

export default function ResetPassword() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const email = params.get("email") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    markIntroSeen();
  }, []);

  useEffect(() => {
    if (!done) return undefined;
    const t = setTimeout(() => navigate("/login", { replace: true }), 2500);
    return () => clearTimeout(t);
  }, [done, navigate]);

  const linkBroken = !token || !email;
  const passed = useMemo(() => RULES.every((r) => r.test(password)), [password]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!passed) return setError("Choose a stronger password — see the rules below.");
    if (password !== confirm) return setError("Passwords do not match.");
    setLoading(true);
    try {
      await api.resetPassword({ email, token, password });
      setDone(true);
    } catch (err) {
      setError(err?.message ?? "Could not reset the password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <Backdrop intensity="full" />
      <Link to="/login" className="auth-back-btn">
        <ArrowLeft size={15} />
        Back to login
      </Link>

      <div className="auth-container">
        <span className="auth-frame" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <p className="auth-kicker">CONFIDENTIAL · ACCOUNT RECOVERY</p>
        <div className="auth-logo">
          <Logo size="lg" />
        </div>

        <h1 className="auth-heading">Choose a new password</h1>
        <p className="auth-subheading">{email ? `For ${email}` : "Reset your TrustLens password"}</p>

        {linkBroken ? (
          <div className="auth-form">
            <div className="auth-error" role="alert">
              <AlertCircle size={15} />
              <span>This reset link is incomplete. Request a new one.</span>
            </div>
            <Link to="/forgot-password" className="auth-btn" style={{ textAlign: "center", textDecoration: "none" }}>
              Request a new link
            </Link>
          </div>
        ) : done ? (
          <div className="auth-success" role="status">
            <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
            <span>Password updated. Taking you to the login page…</span>
          </div>
        ) : (
          <>
            {error && (
              <div className="auth-error" role="alert">
                <AlertCircle size={15} />
                <span>
                  {error}{" "}
                  {/invalid|expired/i.test(error) && (
                    <Link to="/forgot-password" state={{ email }} className="auth-forgot-link">
                      Request a new link
                    </Link>
                  )}
                </span>
              </div>
            )}
            <form onSubmit={submit} noValidate className="auth-form">
              <div className="auth-field">
                <label htmlFor="pw" className="auth-label">
                  New password <span className="auth-required">*</span>
                </label>
                <div className="auth-input-wrap">
                  <Lock size={16} className="auth-input-icon" />
                  <input
                    id="pw"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="auth-input auth-input-padded"
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? "Hide password" : "Show password"}
                  >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <div className="auth-rules">
                  {RULES.map((r) => {
                    const ok = r.test(password);
                    return (
                      <span key={r.label} className={`auth-rule-pill ${ok ? "auth-rule-ok" : "auth-rule-off"}`}>
                        <Check size={11} className={ok ? "opacity-100" : "opacity-25"} />
                        {r.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="auth-field">
                <label htmlFor="pw2" className="auth-label">
                  Confirm password <span className="auth-required">*</span>
                </label>
                <div className="auth-input-wrap">
                  <Lock size={16} className="auth-input-icon" />
                  <input
                    id="pw2"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className="auth-input"
                  />
                </div>
              </div>

              <button type="submit" className="auth-btn" disabled={loading}>
                {loading ? <span className="auth-spinner" /> : null}
                {loading ? "Updating…" : "Update password"}
              </button>
            </form>
          </>
        )}

        <p className="auth-foot">ENCRYPTED SESSION · AUDIT ENFORCED</p>
      </div>
    </div>
  );
}
