import { useEffect } from "react";

/**
 * Spotlight tracker — updates `--spot-x` / `--spot-y` on whichever console
 * panel is under the pointer so `.tl-spotlight-layer` reveals the cyan/lime
 * dot-grid spotlight (matching HeroPage's SpotlightCard).
 */
const PANEL_SELECTOR = ".glass-card, [class*='bg-ink-900'], [data-field]";

export function SpotlightLayer() {
  return <span className="tl-spotlight-layer" aria-hidden="true" />;
}

export default function PointerField() {
  useEffect(() => {
    const updateSpot = (e) => {
      if (!(e.target instanceof Element)) return;
      const panel = e.target.closest(PANEL_SELECTOR);
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      panel.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
      panel.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    };

    document.addEventListener("pointermove", updateSpot, { passive: true });
    document.addEventListener("pointerdown", updateSpot, { passive: true });

    return () => {
      document.removeEventListener("pointermove", updateSpot);
      document.removeEventListener("pointerdown", updateSpot);
    };
  }, []);

  return null;
}
