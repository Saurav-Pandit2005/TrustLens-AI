import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertCircle, ArrowLeft, CheckCircle2, Info, Mail } from "lucide-react";
import * as api from "../services/fraudApi";
import Logo from "../components/Logo";
import Backdrop from "../components/Backdrop";
import { markIntroSeen } from "./HeroPage";
import "../styles/auth.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function ForgotPassword() {
  const { state } = useLocation();
  const [email, setEmail] = useState(state?.email ?? "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    markIntroSeen();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setError("Enter the email address of your account.");
      return;
    }
    setLoading(true);
    try {
      setResult(await api.forgotPassword(value));
    } catch (err) {
      setError(err?.message ?? "Could not send the reset email. Please try again.");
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

        <h1 className="auth-heading">Forgot your password?</h1>
        <p className="auth-subheading">We'll email you a link to choose a new one</p>

        {error && (
          <div className="auth-error" role="alert">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        {result ? (
          <div className="auth-form">
            <div className="auth-success" role="status">
              <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              <span>
                {result.message} The link works for {result.expiresInMinutes} minutes and can be used once.
              </span>
            </div>

            {result.devLink && (
              <div className="auth-info" role="note">
                <Info size={15} className="mt-0.5 shrink-0" />
                <span>
                  Development mode — email (SMTP) is not configured on the backend, so nothing was emailed. Open your
                  reset link here:
                  <br />
                  <a href={result.devLink}>Choose a new password</a>
                </span>
              </div>
            )}

            <button type="button" className="auth-link-btn" onClick={() => setResult(null)}>
              Use a different email
            </button>
            <Link to="/login" className="auth-btn" style={{ textAlign: "center", textDecoration: "none" }}>
              Back to login
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="auth-form">
            <div className="auth-field">
              <label htmlFor="email" className="auth-label">
                Email <span className="auth-required">*</span>
              </label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  className={`auth-input${error ? " auth-input-error" : ""}`}
                />
              </div>
            </div>
            <button type="submit" className="auth-btn" disabled={loading}>
              {loading ? <span className="auth-spinner" /> : null}
              {loading ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}

        <p className="auth-foot">ENCRYPTED SESSION · AUDIT ENFORCED</p>
      </div>
    </div>
  );
}
