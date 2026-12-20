import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Lock, Mail, AlertCircle, ShieldCheck, Info } from "lucide-react";
import { useAuth, LOGOUT_REASON_KEY } from "../context/AuthContext";
import * as api from "../services/fraudApi";
import Logo from "../components/Logo";
import Backdrop from "../components/Backdrop";
import { markIntroSeen } from "./HeroPage";
import "../styles/auth.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_COOLDOWN_S = 30;

export default function Login() {
  const navigate = useNavigate();
  const { login, verifyOtp } = useAuth();

  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  // Second step (two-factor): set when the server asks for an emailed code.
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef(null);

  useEffect(() => {
    markIntroSeen();
    // Tell the user why they were sent back here (expired / idle / signed out elsewhere).
    try {
      const reason = sessionStorage.getItem(LOGOUT_REASON_KEY);
      if (reason) {
        setInfo(reason);
        sessionStorage.removeItem(LOGOUT_REASON_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (challenge) codeRef.current?.focus();
  }, [challenge]);

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((err) => ({ ...err, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!form.email.trim()) next.email = "Email is required";
    else if (!EMAIL_RE.test(form.email.trim())) next.email = "Enter a valid email address";
    if (!form.password) next.password = "Password is required";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNotice("");
    setInfo("");
    if (!validate()) return;
    setLoading(true);
    try {
      const result = await login({ email: form.email.trim(), password: form.password });
      if (result?.requiresOtp) {
        setChallenge(result);
        setCode("");
        setCooldown(RESEND_COOLDOWN_S);
        return;
      }
      navigate("/entering", { replace: true });
    } catch (err) {
      setNotice(err?.message ?? "Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setNotice("");
    if (!/^\d{6}$/.test(code)) {
      setNotice("Enter the 6-digit code.");
      return;
    }
    setLoading(true);
    try {
      await verifyOtp({ challengeToken: challenge.challengeToken, code });
      navigate("/entering", { replace: true });
    } catch (err) {
      setNotice(err?.message ?? "Could not verify the code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setNotice("");
    try {
      const r = await api.resendOtp(challenge.challengeToken);
      setChallenge((c) => ({ ...c, devCode: r.devCode, delivery: r.delivery }));
      setCooldown(RESEND_COOLDOWN_S);
      setInfo("A new code has been sent.");
    } catch (err) {
      setNotice(err?.message ?? "Could not resend the code.");
    }
  };

  const backToPassword = () => {
    setChallenge(null);
    setCode("");
    setNotice("");
    setInfo("");
  };

  return (
    <div className="auth-page">
      <Backdrop intensity="full" />

      <Link to="/" state={{ skipIntro: true }} className="auth-back-btn">
        <ArrowLeft size={15} />
        Back to Home
      </Link>

      <div className="auth-container">
        <span className="auth-frame" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <p className="auth-kicker">CONFIDENTIAL · ANALYST ACCESS</p>

        <div className="auth-logo">
          <Logo size="lg" />
        </div>

        {!challenge ? (
          <>
            <h1 className="auth-heading">Welcome back</h1>
            <p className="auth-subheading">Log in to your TrustLens account</p>
          </>
        ) : (
          <>
            <h1 className="auth-heading">Two-step verification</h1>
            <p className="auth-subheading">
              Enter the 6-digit code we emailed to {challenge.emailHint}
            </p>
          </>
        )}

        {info && (
          <div className="auth-info" role="status">
            <Info size={15} className="mt-0.5 shrink-0" />
            <span>{info}</span>
          </div>
        )}
        {notice && (
          <div className="auth-error" role="alert">
            <AlertCircle size={15} />
            <span>{notice}</span>
          </div>
        )}

        {!challenge ? (
          <form onSubmit={handleSubmit} noValidate className="auth-form">
            <div className="auth-field">
              <label htmlFor="email" className="auth-label">
                Email <span className="auth-required">*</span>
              </label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" />
                <input
                  id="email"
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={update("email")}
                  autoComplete="email"
                  className={`auth-input${errors.email ? " auth-input-error" : ""}`}
                />
              </div>
              {errors.email && <p className="auth-field-error">{errors.email}</p>}
            </div>

            <div className="auth-field">
              <label htmlFor="password" className="auth-label">
                Password <span className="auth-required">*</span>
              </label>
              <div className="auth-input-wrap">
                <Lock size={16} className="auth-input-icon" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={update("password")}
                  autoComplete="current-password"
                  className={`auth-input auth-input-padded${errors.password ? " auth-input-error" : ""}`}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <p className="auth-field-error">{errors.password}</p>}
            </div>

            <div className="auth-forgot-row">
              <Link
                to="/forgot-password"
                state={{ email: form.email }}
                className="auth-forgot-link"
              >
                Forgot password?
              </Link>
            </div>

            <button type="submit" className="auth-btn" disabled={loading}>
              {loading ? <span className="auth-spinner" /> : null}
              {loading ? "Verifying…" : "Log In"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} noValidate className="auth-form">
            {challenge.devCode && (
              <div className="auth-info" role="note">
                <Info size={15} className="mt-0.5 shrink-0" />
                <span>
                  Development mode — email (SMTP) is not configured, so no email was sent. Your code is{" "}
                  <code>{challenge.devCode}</code> (also printed in the backend terminal).
                </span>
              </div>
            )}
            <div className="auth-field">
              <label htmlFor="otp" className="auth-label">
                Verification code <span className="auth-required">*</span>
              </label>
              <input
                id="otp"
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="auth-input auth-code-input"
              />
            </div>

            <div className="auth-actions-row">
              <button type="button" className="auth-link-btn" onClick={backToPassword}>
                ← Use a different account
              </button>
              <button type="button" className="auth-link-btn" onClick={handleResend} disabled={cooldown > 0}>
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
              </button>
            </div>

            <button type="submit" className="auth-btn" disabled={loading || code.length !== 6}>
              {loading ? <span className="auth-spinner" /> : <ShieldCheck size={16} />}
              {loading ? "Checking…" : "Verify & sign in"}
            </button>
          </form>
        )}

        <p className="auth-switch">
          Don't have an account?{" "}
          <Link to="/signup" className="auth-switch-link">Register</Link>
        </p>

        <p className="auth-foot">ENCRYPTED SESSION · AUDIT ENFORCED</p>
      </div>
    </div>
  );
}
