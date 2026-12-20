import { useEffect, useRef } from "react";

const EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];

/**
 * Signs the user out after `minutes` without any interaction.
 * Mirrors the server rule (the server also rejects the session after the same idle time),
 * so the screen locks even if the tab just sits there making no requests.
 */
export function useIdleLogout({ enabled, minutes, onIdle }) {
  const cb = useRef(onIdle);
  cb.current = onIdle;
  const last = useRef(Date.now());

  useEffect(() => {
    if (!enabled) return undefined;
    last.current = Date.now();
    const bump = () => {
      last.current = Date.now();
    };
    EVENTS.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = setInterval(() => {
      if (Date.now() - last.current >= minutes * 60_000) cb.current?.();
    }, 15_000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(timer);
    };
  }, [enabled, minutes]);
}
