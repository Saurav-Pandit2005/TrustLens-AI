import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Check, ShieldAlert } from "lucide-react";
import Backdrop from "../components/Backdrop";
import { useAuth } from "../context/AuthContext";
import { getHealth } from "../services/fraudApi";
import "../styles/entry.css";

/**
 * Post-login hand-off, shown once after a successful sign-in / sign-up:
 *   card 1  "gate"    — session authenticated
 *   card 2  "ledger"  — system status, then → /dashboard
 *
 * Edit the constants below to change copy / figures / timing.
 * The model metric is read from the backend health endpoint (the loaded model's own
 * training metadata) — nothing here is hard-coded.
 */
const PRODUCT = "TrustLens";
const TIMING = { gate: 2100, ledger: 2900 }; // ms
const TIMING_REDUCED = { gate: 700, ledger: 1200 };

function useReducedMotion() {
  const [reduce] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
  return reduce;
}

/** 0 → value ease-out count-up (skipped for reduced motion). */
function useCountUp(value, duration, delay, enabled) {
  const [n, setN] = useState(enabled ? 0 : value);
  useEffect(() => {
    if (!enabled) return undefined;
    let raf = 0;
    const timer = setTimeout(() => {
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min((now - t0) / duration, 1);
        setN(value * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value, duration, delay, enabled]);
  return n;
}

function CornerMarks() {
  return (
    <span className="entry-frame" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

function GateCard({ ms }) {
  return (
    <section className="entry-card entry-gate" aria-label="Authenticated">
      <CornerMarks />
      <p className="entry-kicker">CONFIDENTIAL · LIVE SYSTEM</p>
      <h1 className="entry-title">{PRODUCT}</h1>
      <p className="entry-subtitle">AI RISK CONSOLE</p>
      <span className="entry-shield" aria-hidden="true">
        <ShieldAlert size={15} />
      </span>
      <div className="entry-rule" aria-hidden="true">
        <span style={{ animationDuration: `${ms}ms` }} />
      </div>
      <p className="entry-foot">AUTHENTICATED · AUDIT ENFORCED</p>
    </section>
  );
}

function LedgerCard({ reduce, health }) {
  const roc = Number(health?.model_roc_auc);
  const hasRoc = Number.isFinite(roc);
  const rocAuc = useCountUp(hasRoc ? roc : 0, 900, 250, !reduce && hasRoc);
  return (
    <section className="entry-card entry-ledger" aria-label="System status">
      <div className="entry-ledger-left">
        <p className="entry-folio">FOLIO // NO. 001</p>
        <ShieldAlert className="entry-ledger-icon" size={26} aria-hidden="true" />
        <h1 className="entry-ledger-title">{PRODUCT}</h1>
        <p className="entry-muted">SYSTEM LEDGER</p>
        <p className="entry-foot entry-foot--left">CONFIDENTIAL · ACCESS LOG</p>
      </div>

      <div className="entry-ledger-right">
        <div className="entry-status-row">
          <span>SYSTEM STATUS</span>
          <span>LIVE</span>
        </div>
        <p className="entry-metric">
          <b>{hasRoc ? rocAuc.toFixed(3) : "—"}</b>
          <small>ROC-AUC</small>
        </p>
        <p className="entry-tests">{health?.model_version ? `Model ${health.model_version}` : "Model status unavailable"}</p>
        <span className="entry-stamp">
          <Check size={13} aria-hidden="true" />
          SYSTEM ACTIVE
        </span>
        <p className="entry-loading">
          Loading console<span className="entry-dots" aria-hidden="true" />
        </p>
      </div>
    </section>
  );
}

export default function EnterConsole() {
  const navigate = useNavigate();
  const { isAuthenticated, booting } = useAuth();
  const reduce = useReducedMotion();
  const ms = reduce ? TIMING_REDUCED : TIMING;
  const [stage, setStage] = useState("gate");
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let alive = true;
    getHealth()
      .then((h) => alive && setHealth(h))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const enter = useCallback(() => navigate("/dashboard", { replace: true }), [navigate]);

  useEffect(() => {
    if (booting || !isAuthenticated) return undefined;
    const t1 = setTimeout(() => setStage("ledger"), ms.gate);
    const t2 = setTimeout(enter, ms.gate + ms.ledger);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [booting, isAuthenticated, ms.gate, ms.ledger, enter]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" || e.key === "Enter") enter();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enter]);

  if (booting) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return (
    <div className="entry-stage">
      <Backdrop intensity="full" />
      <main className="entry-center">
        {stage === "gate" ? (
          <GateCard key="gate" ms={ms.gate} />
        ) : (
          <LedgerCard key="ledger" reduce={reduce} health={health} />
        )}
      </main>
      <button type="button" className="entry-skip" onClick={enter}>
        Skip
      </button>
      <p className="sr-only" role="status">
        Signed in. Opening the console.
      </p>
    </div>
  );
}
