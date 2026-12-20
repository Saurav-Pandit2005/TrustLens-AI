import { useEffect, useRef } from "react";

/**
 * Fixed full-screen backdrop shared by every non-hero page:
 *   · a field of slow-twinkling stars (canvas)
 *   · two soft aurora ribbons drifting across the middle of the screen (CSS)
 *
 * intensity="full"  → auth + entry screens (aurora fully visible)
 * intensity="calm"  → logged-in console (aurora dimmed so tables/charts stay readable)
 */
const STAR_TINTS = [
  "150, 175, 255", // cool blue (most stars)
  "150, 175, 255",
  "190, 205, 255",
  "34, 211, 238", // cyan
  "163, 230, 53", // lime
];

export default function Backdrop({ intensity = "full" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let rafId = 0;
    let stars = [];

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(260, Math.max(90, Math.round((w * h) / 7000)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.35 + Math.random() * 0.95,
        base: 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        speed: 0.004 + Math.random() * 0.012,
        rgb: STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)],
      }));
    };

    const paint = () => {
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        s.phase += s.speed;
        const a = reduce ? s.base : s.base * (0.55 + 0.45 * Math.sin(s.phase));
        ctx.fillStyle = `rgba(${s.rgb}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reduce) rafId = requestAnimationFrame(paint);
    };

    build();
    paint();
    window.addEventListener("resize", build);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", build);
    };
  }, []);

  return (
    <div className={`tl-backdrop tl-backdrop--${intensity}`} aria-hidden="true">
      <div className="tl-aurora tl-aurora--left" />
      <div className="tl-aurora tl-aurora--right" />
      <canvas ref={canvasRef} className="tl-stars" />
    </div>
  );
}
