import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Cpu,
  Eye,
  Gauge,
  History,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Logo from "../components/Logo";
import { useAuth } from "../context/AuthContext";
import "../styles/hero.css";

/* ------------------------------------------------------------------ */
/*  Intro sequence constants                                           */
/*   0) boot counter 0 -> 100 %                                        */
/*   1) "Behind every transaction, there's a risk."  (crimson)         */
/*   2) "TrustLens finds it…"                         (cyan + lime)    */
/*   3) Home / landing stage                                           */
/* ------------------------------------------------------------------ */
const BOOT_MESSAGES = [
  [0, "Booting secure environment"],
  [25, "Loading ML risk models"],
  [50, "Calibrating rule engine"],
  [75, "Syncing threat intelligence"],
  [96, "Ready"],
];

const SEGMENTS_RISK = [
  { text: "Behind every transaction, there's a " },
  { text: "risk", cls: "text-red-400" },
  { text: "." },
];
const SEGMENTS_TRUST = [
  { text: "TrustLens", cls: "frm-logo-gradient" },
  { text: " finds it…" },
];

function typeSegments(el, segments, p) {
  if (!el) return;
  const total = segments.reduce((n, s) => n + s.text.length, 0);
  let left = Math.round(total * p);
  let html = "";
  for (const s of segments) {
    if (left <= 0) break;
    const part = s.text.slice(0, left);
    left -= part.length;
    html += s.cls ? `<span class="${s.cls}">${part}</span>` : part;
  }
  el.innerHTML = html;
}

/* ------------------------------------------------------------------ */
/*  3D Simplex Noise (powers the animated wave ribbons background)     */
/* ------------------------------------------------------------------ */
const G3 = new Float64Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
  1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
  0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
]);

function buildPerm(rng = Math.random) {
  const p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 0; i < 255; i++) {
    const j = i + ~~(rng() * (256 - i));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 256; i < 512; i++) p[i] = p[i - 256];
  return p;
}

function createNoise3D(rng = Math.random) {
  const perm = buildPerm(rng);
  const gx = new Float64Array(perm).map((v) => G3[(v % 12) * 3]);
  const gy = new Float64Array(perm).map((v) => G3[(v % 12) * 3 + 1]);
  const gz = new Float64Array(perm).map((v) => G3[(v % 12) * 3 + 2]);
  const F3 = 1 / 3;
  const G3F = 1 / 6;

  return function noise3D(x, y, z) {
    let n0, n1, n2, n3;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s) | 0;
    const j = Math.floor(y + s) | 0;
    const k = Math.floor(z + s) | 0;
    const t = (i + j + k) * G3F;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const z0 = z - (k - t);

    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }

    const x1 = x0 - i1 + G3F, y1 = y0 - j1 + G3F, z1 = z0 - k1 + G3F;
    const x2 = x0 - i2 + 2 * G3F, y2 = y0 - j2 + 2 * G3F, z2 = z0 - k2 + 2 * G3F;
    const x3 = x0 - 1 + 3 * G3F, y3 = y0 - 1 + 3 * G3F, z3 = z0 - 1 + 3 * G3F;

    const ii = i & 255, jj = j & 255, kk = k & 255;

    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 < 0) n0 = 0;
    else {
      const gi0 = ii + perm[jj + perm[kk]];
      t0 *= t0;
      n0 = t0 * t0 * (gx[gi0] * x0 + gy[gi0] * y0 + gz[gi0] * z0);
    }

    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 < 0) n1 = 0;
    else {
      const gi1 = ii + i1 + perm[jj + j1 + perm[kk + k1]];
      t1 *= t1;
      n1 = t1 * t1 * (gx[gi1] * x1 + gy[gi1] * y1 + gz[gi1] * z1);
    }

    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 < 0) n2 = 0;
    else {
      const gi2 = ii + i2 + perm[jj + j2 + perm[kk + k2]];
      t2 *= t2;
      n2 = t2 * t2 * (gx[gi2] * x2 + gy[gi2] * y2 + gz[gi2] * z2);
    }

    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 < 0) n3 = 0;
    else {
      const gi3 = ii + 1 + perm[jj + 1 + perm[kk + 1]];
      t3 *= t3;
      n3 = t3 * t3 * (gx[gi3] * x3 + gy[gi3] * y3 + gz[gi3] * z3);
    }

    return 32 * (n0 + n1 + n2 + n3);
  };
}

/* ------------------------------------------------------------------ */
/*  Wavy Noise Canvas Background (cyan + lime + emerald ribbons)       */
/* ------------------------------------------------------------------ */
const WAVE_COLORS = ["#22d3ee", "#a3e635", "#06b6d4", "#bef264", "#10b981"];

function WavyBackground({ reduceMotion }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const noise = createNoise3D();
    let w = 0;
    let h = 0;
    let nt = 0;
    let rafId = 0;

    const resize = () => {
      w = canvas.width = wrap.clientWidth;
      h = canvas.height = wrap.clientHeight;
      ctx.filter = "blur(16px)";
    };

    const drawWaves = () => {
      nt += 0.002;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.lineWidth = 50;
        ctx.strokeStyle = WAVE_COLORS[i % WAVE_COLORS.length];
        for (let x = 0; x < w; x += 5) {
          const y = noise(x / 800, 0.3 * i, nt) * (h * 0.12);
          ctx.lineTo(x, y + h * 0.5);
        }
        ctx.stroke();
        ctx.closePath();
      }
    };

    const render = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 0.18;
      drawWaves();
      rafId = requestAnimationFrame(render);
    };

    resize();
    render();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [reduceMotion]);

  if (reduceMotion) return null;

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Twinkling Sparkle Particles (cyan + lime) + Radial Vignette        */
/* ------------------------------------------------------------------ */
function SparkleField({ reduceMotion }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let rafId = 0;
    let particles = [];

    const createParticles = (width, height) => {
      const areaCount = Math.min(140, Math.max(60, Math.round((width * height) / 14000)));
      return Array.from({ length: areaCount }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: 0.45 + Math.random() * 0.9,
        alpha: 0.15 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        speed: 0.015 + Math.random() * 0.025,
        rgb: idx % 2 === 0 ? "34, 211, 238" : "163, 230, 53",
      }));
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createParticles(w, h);
    };

    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.phase += p.speed;

        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;

        const opacity = 0.12 + ((Math.sin(p.phase) + 1) * 0.5) * p.alpha;
        ctx.fillStyle = `rgba(${p.rgb}, ${opacity.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    };

    resize();
    tick();
    window.addEventListener("resize", resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [reduceMotion]);

  if (reduceMotion) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
      <canvas ref={canvasRef} className="h-full w-full" />
      <div
        className="absolute inset-0"
        style={{
          background: "var(--bg-base)",
          WebkitMaskImage:
            "radial-gradient(100% 100% at 50% 40%, transparent 55%, black 100%)",
          maskImage:
            "radial-gradient(100% 100% at 50% 40%, transparent 55%, black 100%)",
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Mouse-tracking Spotlight Card                                      */
/* ------------------------------------------------------------------ */
function SpotlightCard({ children, className = "", style }) {
  const cardRef = useRef(null);

  const handleMouseMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`frm-spotlight-card ${className}`}
      style={style}
    >
      <div className="frm-spotlight-layer" aria-hidden="true" />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Animated Metric Card                                               */
/* ------------------------------------------------------------------ */
function CountMetricCard({ label, value, decimals = 0, suffix = "" }) {
  const ref = useRef(null);
  const [display, setDisplay] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return undefined;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setDisplay(value);
      return undefined;
    }
    const duration = 900;
    const t0 = performance.now();
    let rafId = 0;
    const step = (now) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(value * eased);
      if (p < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [started, value]);

  return (
    <div ref={ref} className="h-full">
      <SpotlightCard className="h-full p-6 text-center">
        <div className="flex h-full flex-col justify-center">
          <div className="frm-mono frm-logo-gradient text-[32px] font-semibold">
            {display.toFixed(decimals)}
            {suffix}
          </div>
          <div className="mt-1.5 text-xs text-[#6b7280]">{label}</div>
        </div>
      </SpotlightCard>
    </div>
  );
}

function TextMetricCard({ label, display }) {
  return (
    <SpotlightCard className="h-full p-6 text-center">
      <div className="flex h-full flex-col justify-center">
        <div className="frm-mono frm-logo-gradient text-[24px] font-semibold">
          {display}
        </div>
        <div className="mt-1.5 text-xs text-[#6b7280]">{label}</div>
      </div>
    </SpotlightCard>
  );
}

/* ------------------------------------------------------------------ */
/*  Boot Pixel-Warp Background (diagonal pixel streaks + center orb)   */
/* ------------------------------------------------------------------ */
function BootPixelWarpCanvas({ reduceMotion }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const ANGLE = -0.44; // ~ -25deg upward-right diagonal streak angle
    const COS = Math.cos(ANGLE);
    const SIN = Math.sin(ANGLE);

    let w = 0;
    let h = 0;
    let dpr = 1;
    let rafId = 0;
    let streaks = [];

    const PALETTE = [
      "0, 240, 255",   // electric cyan
      "34, 211, 238",  // TrustLens cyan
      "103, 232, 249", // bright ice cyan
      "215, 232, 255", // crisp icy white
      "163, 230, 53",  // subtle lime highlight
    ];

    const buildParticles = (width, height) => {
      const count = Math.min(750, Math.max(380, Math.round((width * height) / 2000)));
      streaks = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        len: 10 + Math.random() * 24,
        speed: 1.8 + Math.random() * 3.4,
        thickness: Math.random() < 0.65 ? 1.4 : 2.1,
        alpha: 0.28 + Math.random() * 0.58,
        rgb: PALETTE[i % 10 === 0 ? 4 : i % 4],
      }));
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildParticles(w, h);
    };

    const drawFrame = (animate) => {
      ctx.clearRect(0, 0, w, h);

      for (const s of streaks) {
        if (animate) {
          s.x += COS * s.speed;
          s.y += SIN * s.speed;
          if (s.x > w + 40) s.x -= w + 80;
          if (s.x < -40) s.x += w + 80;
          if (s.y < -40) s.y += h + 80;
          if (s.y > h + 40) s.y -= h + 80;
        }

        const x2 = s.x - COS * s.len;
        const y2 = s.y - SIN * s.len;
        const grad = ctx.createLinearGradient(x2, y2, s.x, s.y);
        grad.addColorStop(0, `rgba(${s.rgb}, 0)`);
        grad.addColorStop(1, `rgba(${s.rgb}, ${s.alpha.toFixed(3)})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = s.thickness;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
    };

    resize();
    if (reduceMotion) {
      drawFrame(false);
    } else {
      const loop = () => {
        drawFrame(true);
        rafId = requestAnimationFrame(loop);
      };
      loop();
    }

    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [reduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

/* ------------------------------------------------------------------ */
/*  TrustLens Real Features (with Bento layout metadata)               */
/* ------------------------------------------------------------------ */
const FEATURES = [
  {
    code: "01",
    tag: "SCORING ENGINE",
    span: "lg:col-span-7",
    wide: true,
    chips: ["70% XGBoost", "30% Policy Rules"],
    icon: Layers,
    title: "Hybrid ML + rule scoring",
    description:
      "Combines a 70% XGBoost fraud probability score with 30% deterministic business rules — balancing learned patterns with transparent policy checks.",
  },
  {
    code: "02",
    tag: "EXPLAINABILITY",
    span: "lg:col-span-5",
    icon: Eye,
    title: "SHAP-backed explanations",
    description:
      "Every prediction surfaces per-feature SHAP risk factors so analysts can see exactly why a transaction was marked Safe, Suspicious, or Fraud.",
  },
  {
    code: "03",
    tag: "VERDICTS",
    span: "lg:col-span-4",
    icon: Gauge,
    title: "Real-time risk verdicts",
    description:
      "Score individual transactions instantaneously on a 0–100 scale with calibrated Low, Medium, High, and Critical risk bands and recommended actions.",
  },
  {
    code: "04",
    tag: "POLICY GUARD",
    span: "lg:col-span-4",
    icon: ShieldCheck,
    title: "5 deterministic policy rules",
    description:
      "Automatically flags high-value transfers, newly added recipients, cross-border activity, velocity spikes, and unrecognized devices.",
  },
  {
    code: "05",
    tag: "ALERTING",
    span: "lg:col-span-4",
    icon: Bell,
    title: "Live risk alert drawer",
    description:
      "High- and medium-severity findings appear in the console alert feed with timestamps and one-click drill-down to the full record.",
  },
  {
    code: "06",
    tag: "AUDIT LOGS",
    span: "lg:col-span-5",
    icon: History,
    title: "Transaction history & audit",
    description:
      "Search, filter, and audit past evaluations stored in MongoDB with complete rule triggers, model version, and confidence metadata.",
  },
  {
    code: "07",
    tag: "TELEMETRY",
    span: "lg:col-span-7",
    wide: true,
    chips: ["Fraud Rate", "Score Bands", "Volume Trends"],
    icon: BarChart3,
    title: "Risk analytics & trends",
    description:
      "Inspect fraud rates, score distributions, and verdict breakdowns across your monitored volume in one interactive analytics workspace.",
  },
  {
    code: "08",
    tag: "AVAILABILITY",
    span: "lg:col-span-6",
    icon: Cpu,
    title: "Resilient FastAPI ML service",
    description:
      "Stateless Python ML engine with automatic heuristic fallback scoring — keeping transaction checks online even without model artifacts.",
  },
  {
    code: "09",
    tag: "ACCESS CONTROL",
    span: "lg:col-span-6",
    icon: Lock,
    title: "Isolated analyst accounts",
    description:
      "JWT authentication and bcrypt-hashed credentials ensure every analyst only sees and manages their own transactions, alerts, and settings.",
  },
];

/* ------------------------------------------------------------------ */
/*  In-memory flag: skips intro when navigating back from Login/Signup */
/*  while still playing fresh on page reload (F5).                     */
/* ------------------------------------------------------------------ */
let introSeenInSession = false;
export function markIntroSeen() {
  introSeenInSession = true;
}

/* ------------------------------------------------------------------ */
/*  Home Page (3-stage Skip Intro -> Logo-matched Home)                */
/* ------------------------------------------------------------------ */
export default function HeroPage() {
  const root = useRef(null);
  const tlRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [introDone, setIntroDone] = useState(
    () => Boolean(location.state?.skipIntro || introSeenInSession)
  );

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return undefined;
    setReduceMotion(mq.matches);
    const onChange = (e) => setReduceMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    if (introDone) {
      introSeenInSession = true;
      return undefined;
    }

    const rootEl = root.current;
    if (!rootEl) return undefined;
    const $ = (sel) => rootEl.querySelector(sel);

    const ctx = gsap.context(() => {
      const countEl = $("[data-count]");
      const barEl = $("[data-bar]");
      const statusEl = $("[data-status]");
      const riskEl = $("[data-type-risk]");
      const trustEl = $("[data-type-trust]");

      if (countEl) countEl.textContent = "0";
      if (riskEl) riskEl.innerHTML = "";
      if (trustEl) trustEl.innerHTML = "";

      const count = { v: 0 };
      const risk = { p: 0 };
      const trust = { p: 0 };

      const renderCount = () => {
        if (!rootEl.isConnected) return;
        const n = Math.round(count.v);
        if (countEl) countEl.textContent = String(n);
        if (barEl) barEl.style.width = `${count.v}%`;
        const msg = [...BOOT_MESSAGES].reverse().find(([t]) => n >= t)[1];
        if (statusEl && statusEl.textContent !== msg) statusEl.textContent = msg;
      };

      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => {
          introSeenInSession = true;
          setIntroDone(true);
        },
      });
      tlRef.current = tl;

      /* ---- stage 0: counter ---- */
      tl.to(count, { v: 100, duration: 4.2, ease: "power1.inOut", onUpdate: renderCount })
        .addLabel("counted")
        .to(
          ".i-page0",
          {
            opacity: 0,
            scale: 1.06,
            duration: 1.3,
            ease: "power2.inOut",
            onComplete: () => {
              const el = $(".i-page0");
              if (el) el.style.pointerEvents = "none";
            },
          },
          "counted+=0.3"
        )

        /* ---- stage 1: risk statement ---- */
        .from(".i-chip1", { y: 16, opacity: 0, duration: 0.6 }, "counted+=0.8")
        .to(
          risk,
          {
            p: 1,
            duration: 2.6,
            ease: "none",
            onUpdate: () => typeSegments(riskEl, SEGMENTS_RISK, risk.p),
          },
          "counted+=1.1"
        )
        .from(".i-sub1", { y: 12, opacity: 0, duration: 0.7 }, ">-0.3")
        .addLabel("toTrust", "+=1.1")
        .to(".i-page1", { yPercent: 100, duration: 1.3, ease: "power3.inOut" }, "toTrust")

        /* ---- stage 2: TrustLens finds it ---- */
        .from(".i-chip2", { y: 16, opacity: 0, duration: 0.6 }, "toTrust+=0.5")
        .from(".i-lens", { scale: 0.6, opacity: 0, duration: 1.4 }, "toTrust+=0.3")
        .to(
          trust,
          {
            p: 1,
            duration: 2,
            ease: "none",
            onUpdate: () => typeSegments(trustEl, SEGMENTS_TRUST, trust.p),
          },
          "toTrust+=0.7"
        )
        .from(".i-sub2", { y: 12, opacity: 0, duration: 0.7 }, ">-0.3")
        .addLabel("out", "+=1.2")
        .to(".i-skip", { autoAlpha: 0, duration: 0.3 }, "out")
        .to(".i-page2", { yPercent: -100, duration: 1.3, ease: "power3.inOut" }, "out")

        /* ---- stage 3: home reveal ---- */
        .from(".h-nav", { y: -16, opacity: 0, duration: 0.6 }, "out+=0.5")
        .from(".h-badge", { y: 18, opacity: 0, duration: 0.5 }, "<0.15")
        .from(".h-title", { y: 20, opacity: 0, duration: 0.6 }, "<0.1")
        .from(".h-sub", { y: 18, opacity: 0, duration: 0.5 }, "<0.12")
        .from(".h-cta", { y: 18, opacity: 0, duration: 0.5 }, "<0.12");

      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        tl.progress(1);
        introSeenInSession = true;
        setIntroDone(true);
      }
    }, rootEl);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [introDone]);

  const skipIntro = () => {
    introSeenInSession = true;
    tlRef.current?.progress(1);
    setIntroDone(true);
  };

  const consoleTarget = isAuthenticated ? "/dashboard" : "/login";

  return (
    <div
      ref={root}
      className={`frm-home ${introDone ? "" : "h-screen overflow-hidden"}`}
    >
      {/* ============ SKIP INTRO BUTTON ============ */}
      {!introDone && (
        <button
          type="button"
          onClick={skipIntro}
          className="i-skip frm-mono fixed bottom-16 right-5 z-[60] cursor-pointer rounded-[3px] border border-[#323c47] bg-[#050506]/70 px-4 py-2 text-[12px] tracking-[0.14em] text-[#a7adba] backdrop-blur transition-colors hover:border-[#a3e635]/60 hover:bg-[#a3e635]/10 hover:text-[#bef264] sm:bottom-6 sm:right-8"
        >
          SKIP INTRO →
        </button>
      )}

      {/* ============ STAGE 0 - BOOT COUNTER ============ */}
      {!introDone && (
        <div className="i-page0 intro-bg-boot fixed inset-0 z-[50] flex items-center justify-center overflow-hidden">
          <BootPixelWarpCanvas reduceMotion={reduceMotion} />

          <div className="frm-mono absolute left-5 top-5 flex items-center gap-2 text-[11px] tracking-[0.25em] text-slate-300/80 sm:left-8 sm:top-7">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#a3e635]" />
            TRUSTLENS
          </div>
          <div className="frm-mono absolute right-5 top-5 text-[11px] tracking-[0.25em] text-slate-400/70 sm:right-8 sm:top-7">
            SECURE SESSION · v2.0
          </div>

          {/* Center TrustLens shield mark (clean, no border/circle) */}
          <div className="pointer-events-none relative z-10 flex items-center justify-center">
            <div className="absolute h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(34,211,238,0.18)_0%,rgba(163,230,53,0.1)_45%,transparent_72%)] blur-xl sm:h-44 sm:w-44" />
            <img
              src="/trustlens-mark.png"
              alt="TrustLens"
              draggable={false}
              className="intro-boot-mark relative h-20 w-auto select-none object-contain sm:h-24"
              style={{ height: "clamp(5rem, 8vw, 6rem)", width: "auto" }}
            />
          </div>

          {/* Centered percentage + status directly above bottom progress line */}
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center gap-1.5 px-4 text-center">
            <div className="frm-display flex items-baseline gap-0.5 font-bold leading-none tabular-nums text-white">
              <span data-count className="text-2xl sm:text-3xl">
                0
              </span>
              <span className="text-sm text-[#a3e635] sm:text-base">%</span>
            </div>
            <p
              data-status
              className="frm-mono m-0 text-[10px] uppercase tracking-[0.25em] text-cyan-300/80 sm:text-xs"
            >
              Booting secure environment
            </p>
          </div>

          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/5">
            <div
              data-bar
              className="h-full w-0 bg-gradient-to-r from-[#22d3ee] to-[#a3e635] shadow-[0_0_14px_rgba(34,211,238,0.8)]"
            />
          </div>
        </div>
      )}

      {/* ============ STAGE 1 - RISK ============ */}
      {!introDone && (
        <div className="i-page1 intro-bg-risk fixed inset-0 z-[40] flex flex-col items-center justify-center overflow-hidden px-6 text-center">
          <div className="intro-grid is-red" />
          {[0, -1.4, -2.8].map((d) => (
            <div
              key={d}
              className="intro-ring"
              style={{ "--ring": "rgba(248,113,113,0.45)", animationDelay: `${d}s` }}
            />
          ))}
          <div className="intro-scan" style={{ "--scan": "rgba(248,113,113,0.14)" }} />
          <div className="intro-vignette" />

          <div className="relative z-10 flex max-w-4xl flex-col items-center gap-6">
            <div className="i-chip1 frm-mono inline-flex items-center gap-2 rounded-full border border-red-400/30 bg-red-500/10 px-4 py-1.5 text-[11px] tracking-[0.28em] text-red-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              THREAT DETECTED
            </div>
            <h1
              data-type-risk
              className="intro-caret frm-display min-h-[2.3em] text-[clamp(1.9rem,4.8vw,3.8rem)] font-bold leading-[1.15] tracking-tight text-white"
            />
            <p className="i-sub1 frm-mono text-xs tracking-[0.18em] text-red-200/60 sm:text-sm">
              Every payment is a decision. Not every one is safe.
            </p>
          </div>
        </div>
      )}

      {/* ============ STAGE 2 - TRUSTLENS FINDS IT ============ */}
      {!introDone && (
        <div className="i-page2 intro-bg-trust fixed inset-0 z-[30] flex flex-col items-center justify-center overflow-hidden px-6 text-center">
          <div className="intro-grid is-green" />
          <div className="i-lens absolute inset-0">
            <div className="intro-sweep" />
            <div className="intro-lens h-[40vmin] w-[40vmin]" />
            <div className="intro-lens h-[62vmin] w-[62vmin]" />
            <div className="intro-lens h-[84vmin] w-[84vmin]" />
            <div className="intro-cross-h" />
            <div className="intro-cross-v" />
          </div>
          <div className="intro-vignette" />

          <div className="relative z-10 flex max-w-4xl flex-col items-center gap-6">
            <div className="i-chip2 frm-mono inline-flex items-center gap-2 rounded-full border border-[#22d3ee]/35 bg-[#22d3ee]/10 px-4 py-1.5 text-[11px] tracking-[0.28em] text-[#bef264]">
              <Eye className="h-3.5 w-3.5 text-[#22d3ee]" />
              LENS ACTIVE · SCANNING
            </div>
            <h1
              data-type-trust
              className="intro-caret frm-display min-h-[1.2em] text-[clamp(2.4rem,6.4vw,5rem)] font-bold leading-[1.1] tracking-tight text-white"
            />
            <p className="i-sub2 frm-mono text-xs tracking-[0.18em] text-cyan-100/60 sm:text-sm">
              Explainable AI that shows exactly why a transaction is risky.
            </p>
          </div>
        </div>
      )}

      {/* ============ STAGE 3 - HOME PAGE ============ */}
      {/* Ambient floating orbs */}
      {!reduceMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div className="frm-orb-cyan" />
          <div className="frm-orb-lime" />
        </div>
      )}

      {/* Animated wavy noise ribbons (cyan + lime) */}
      <WavyBackground reduceMotion={reduceMotion} />

      {/* Twinkling particle starfield + radial vignette */}
      <SparkleField reduceMotion={reduceMotion} />

      {/* ================= HEADER ================= */}
      <header className="h-nav relative z-10 mx-auto flex max-w-[1200px] items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2">
          <Logo size="sm" />
        </div>

        <div className="flex items-center gap-2.5">
          {!isAuthenticated && (
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="frm-header-btn"
            >
              Login
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(isAuthenticated ? "/dashboard" : "/signup")}
            className="frm-header-btn frm-header-btn--primary"
          >
            {isAuthenticated ? "Open console →" : "Create account →"}
          </button>
        </div>
      </header>

      {/* ================= HERO ================= */}
      <section className="relative z-10 mx-auto max-w-[780px] px-6 pb-16 pt-14 text-center sm:pt-24">
        <div className="h-badge frm-mono mb-6 inline-flex items-center gap-2 rounded-full border border-[#22d3ee]/45 bg-[#091c24] px-3.5 py-1.5 text-xs text-[#67e8f9]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#a3e635]" />
          Hybrid ML · Explainable AI · Real-time scoring
        </div>

        <h1 className="h-title frm-display m-0 mb-5 text-[clamp(32px,5vw,54px)] font-bold leading-[1.15] tracking-[-0.01em] text-[#e8eaed]">
          Stop losing money to{" "}
          <span className="frm-logo-gradient">fraud, anomalies,</span> and risky
          transactions.
        </h1>

        <p className="h-sub mx-auto mb-9 max-w-[560px] text-base leading-[1.6] text-[#a7adba]">
          An explainable fraud risk console for fintech and banking teams —
          hybrid XGBoost + rule-engine scoring, SHAP risk breakdowns, live
          alerts, and full transaction auditing.
        </p>

        <div className="h-cta flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate(consoleTarget)}
            className="frm-btn-primary"
          >
            {isAuthenticated ? "Open console now" : "Try the console now"}
            <ArrowRight size={16} />
          </button>
          <a href="#features" className="frm-btn-secondary">
            See what it does
          </a>
        </div>
      </section>

      {/* ================= 3 METRICS ================= */}
      <section className="relative z-10 mx-auto max-w-[900px] px-6 pb-20">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <CountMetricCard
            label="ROC-AUC on 15,000-txn evaluation"
            value={0.928}
            decimals={3}
          />
          <TextMetricCard
            label="XGBoost ML + deterministic rule blend"
            display="70 / 30 Hybrid"
          />
          <CountMetricCard
            label="Built-in policy rules + SHAP factors"
            value={5}
            decimals={0}
            suffix=" Rules"
          />
        </div>
      </section>

      {/* ================= FEATURES GRID ================= */}
      <section
        id="features"
        className="relative z-10 mx-auto max-w-[1080px] px-6 pb-24"
      >
        <div className="mb-12 text-center">
          <h2 className="frm-display m-0 mb-3 text-[clamp(24px,3vw,32px)] font-semibold text-[#e8eaed]">
            One console, every risk signal{" "}
            <span className="frm-logo-gradient">explained</span> end to end
          </h2>
          <p className="mx-auto max-w-[500px] text-sm text-[#a7adba]">
            Built as a working full-stack system — every capability below runs
            live in the TrustLens console.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          {FEATURES.map(({ code, tag, span, wide, chips, icon: Icon, title, description }, idx) => {
            const isCyan = idx % 2 === 0;
            return (
              <SpotlightCard
                key={title}
                className={`h-full p-6 ${span} ${
                  wide
                    ? isCyan
                      ? "border-l-2 border-l-[#22d3ee]/60"
                      : "border-l-2 border-l-[#a3e635]/60"
                    : ""
                }`}
              >
                <div
                  className={`flex h-full flex-col justify-between gap-4 ${
                    wide ? "md:flex-row md:items-center md:gap-6" : ""
                  }`}
                >
                  <div className="flex-1">
                    <div className="mb-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-[#22d3ee]/20 bg-[#091c24]">
                          <Icon
                            size={18}
                            className={isCyan ? "text-[#22d3ee]" : "text-[#a3e635]"}
                            aria-hidden="true"
                          />
                        </div>
                        <span className="frm-mono text-[10px] tracking-[0.14em] text-[#6b7280]">
                          {code} // {tag}
                        </span>
                      </div>
                    </div>

                    <h3 className="frm-display m-0 mb-2 text-[17px] font-semibold text-[#e8eaed]">
                      {title}
                    </h3>
                    <p className="m-0 text-[13px] leading-[1.6] text-[#a7adba]">
                      {description}
                    </p>
                  </div>

                  {chips && (
                    <div className="flex shrink-0 flex-wrap gap-2 md:max-w-[165px] md:flex-col md:items-end">
                      {chips.map((chip) => (
                        <span
                          key={chip}
                          className="frm-mono rounded-[3px] border border-[#232a32] bg-[#14181f] px-2.5 py-1 text-[11px] text-[#a7adba]"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </section>

      {/* ================= BOTTOM CTA ================= */}
      <section className="relative z-10 mx-auto max-w-[640px] px-6 pb-24 text-center">
        <h2 className="frm-display m-0 mb-3 text-[26px] font-semibold text-[#e8eaed]">
          See <span className="frm-logo-gradient">TrustLens</span> score a
          live transaction
        </h2>
        <p className="m-0 mb-7 text-sm text-[#a7adba]">
          Sign in or create an analyst account to explore the dashboard, the
          transaction scorer, and SHAP feature explanations.
        </p>
        <button
          type="button"
          onClick={() => navigate(consoleTarget)}
          className="frm-btn-primary px-7"
        >
          {isAuthenticated ? "Go to dashboard" : "Try now"}
          <ArrowRight size={16} />
        </button>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="relative z-10 mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 border-t border-[#232a32] px-6 py-6 text-xs text-[#6b7280] sm:px-8">
        <span>
          TrustLens — Real-time Fraud Detection &amp; Explainable Risk Console
        </span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate("/login")}
            className="cursor-pointer border-0 bg-transparent p-0 text-xs text-[#6b7280] transition-colors hover:text-[#22d3ee]"
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => navigate("/signup")}
            className="cursor-pointer border-0 bg-transparent p-0 text-xs text-[#6b7280] transition-colors hover:text-[#a3e635]"
          >
            Create Account
          </button>
        </div>
      </footer>
    </div>
  );
}
