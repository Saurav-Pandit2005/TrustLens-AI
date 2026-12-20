import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail, User, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Logo from "../components/Logo";
import Backdrop from "../components/Backdrop";
import { markIntroSeen } from "./HeroPage";
import "../styles/auth.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function scorePassword(pw) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}

const RULES = [
  { label: "8+ characters", test: (p) => p.length >= 8 },
  { label: "Uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { label: "Lowercase letter", test: (p) => /[a-z]/.test(p) },
  { label: "Number", test: (p) => /\d/.test(p) },
];

export default function Signup() {
  const navigate = useNavigate();
  const { signup } = useAuth();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [show, setShow] = useState({ pw: false, confirm: false });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    markIntroSeen();
  }, []);

  const strength = useMemo(() => scorePassword(form.password), [form.password]);

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((err) => ({ ...err, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!form.fullName.trim()) next.fullName = "Full name is required";
    else if (form.fullName.trim().length < 3) next.fullName = "Enter your full name";

    if (!form.email.trim()) next.email = "Email is required";
    else if (!EMAIL_RE.test(form.email)) next.email = "Enter a valid email address";

    if (!form.password) next.password = "Password is required";
    else if (form.password.length < 8) next.password = "Minimum 8 characters";
    else if (!/[A-Z]/.test(form.password)) next.password = "Include at least one uppercase letter";
    else if (!/\d/.test(form.password)) next.password = "Include at least one number";

    if (!form.confirmPassword) next.confirmPassword = "Please confirm your password";
    else if (form.confirmPassword !== form.password) next.confirmPassword = "Passwords do not match";

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNotice("");
    if (!validate()) return;
    setLoading(true);
    try {
      await signup(form);
      navigate("/entering", { replace: true });
    } catch (err) {
      setNotice(err?.message ?? "Unable to create the account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const strengthColors = ["bg-red-500", "bg-red-400", "bg-amber-400", "bg-lime-400", "bg-lime-300", "bg-emerald-400"];

  return (
    <div className="auth-page">
      <Backdrop intensity="full" />

      {/* Back to Home — outside the card */}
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
        <p className="auth-kicker">CONFIDENTIAL · NEW ANALYST</p>

        {/* Logo */}
        <div className="auth-logo">
          <Logo size="lg" />
        </div>

        {/* Heading */}
        <h1 className="auth-heading">Create your account</h1>
        <p className="auth-subheading">Start protecting transactions with TrustLens</p>

        {/* Error Notice */}
        {notice && (
          <div className="auth-error" role="alert">
            <AlertCircle size={15} />
            <span>{notice}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="auth-form">

          {/* Full Name */}
          <div className="auth-field">
            <label htmlFor="fullName" className="auth-label">
              Full name <span className="auth-required">*</span>
            </label>
            <div className="auth-input-wrap">
              <User size={16} className="auth-input-icon" />
              <input
                id="fullName"
                type="text"
                name="fullName"
                placeholder="Saurav Pandit"
                value={form.fullName}
                onChange={update("fullName")}
                autoComplete="name"
                className={`auth-input${errors.fullName ? " auth-input-error" : ""}`}
              />
            </div>
            {errors.fullName && <p className="auth-field-error">{errors.fullName}</p>}
          </div>

          {/* Email */}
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

          {/* Password */}
          <div className="auth-field">
            <label htmlFor="password" className="auth-label">
              Password <span className="auth-required">*</span>
            </label>
            <div className="auth-input-wrap">
              <Lock size={16} className="auth-input-icon" />
              <input
                id="password"
                type={show.pw ? "text" : "password"}
                name="password"
                placeholder="••••••••"
                value={form.password}
                onChange={update("password")}
                autoComplete="new-password"
                className={`auth-input auth-input-padded${errors.password ? " auth-input-error" : ""}`}
              />
              <button
                type="button"
                className="auth-eye-btn"
                onClick={() => setShow((s) => ({ ...s, pw: !s.pw }))}
                aria-label="Toggle password visibility"
              >
                {show.pw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.password && <p className="auth-field-error">{errors.password}</p>}

            {/* Password strength & rules */}
            {form.password && (
              <div className="auth-pw-feedback">
                {/* Strength bar */}
                <div className="auth-strength-bar">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`auth-strength-seg ${i < strength ? strengthColors[strength] : "bg-white/10"}`}
                    />
                  ))}
                </div>
                {/* Rules pills */}
                <div className="auth-rules">
                  {RULES.map((r) => {
                    const ok = r.test(form.password);
                    return (
                      <span
                        key={r.label}
                        className={`auth-rule-pill ${ok ? "auth-rule-ok" : "auth-rule-off"}`}
                      >
                        <Check size={11} className={ok ? "opacity-100" : "opacity-25"} />
                        {r.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Confirm Password */}
          <div className="auth-field">
            <label htmlFor="confirmPassword" className="auth-label">
              Confirm password <span className="auth-required">*</span>
            </label>
            <div className="auth-input-wrap">
              <Lock size={16} className="auth-input-icon" />
              <input
                id="confirmPassword"
                type={show.confirm ? "text" : "password"}
                name="confirmPassword"
                placeholder="••••••••"
                value={form.confirmPassword}
                onChange={update("confirmPassword")}
                autoComplete="new-password"
                className={`auth-input auth-input-padded${errors.confirmPassword ? " auth-input-error" : ""}`}
              />
              <button
                type="button"
                className="auth-eye-btn"
                onClick={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
                aria-label="Toggle confirm password visibility"
              >
                {show.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.confirmPassword && <p className="auth-field-error">{errors.confirmPassword}</p>}
          </div>

          {/* Submit */}
          <button type="submit" className="auth-btn" disabled={loading}>
            {loading ? <span className="auth-spinner" /> : null}
            {loading ? "Creating account…" : "Create Account"}
          </button>
        </form>

        {/* Switch to Login */}
        <p className="auth-switch">
          Already have an account?{" "}
          <Link to="/login" className="auth-switch-link">Log in</Link>
        </p>

        <p className="auth-foot">ENCRYPTED SESSION · AUDIT ENFORCED</p>
      </div>
    </div>
  );
}
