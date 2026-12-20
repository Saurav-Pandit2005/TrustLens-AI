import { cn } from "../utils/cn";

// Both files are tightly cropped (no transparent padding) so the height
// classes below map directly to the visible logo height.
const FULL_SRC = "/trustlens-logo.png"; // 1100 × 335  (shield + wordmark)
const MARK_SRC = "/trustlens-mark.png"; //  420 × 385  (shield only)

// Sizes are applied as INLINE styles on purpose: the logo is a large (1100px) bitmap, so if a
// stylesheet/utility ever fails to load or gets overridden it would show at full size and wreck
// the layout. Inline style always wins, so the logo can never blow up.
const FULL_HEIGHT = { sm: "2.25rem", md: "3rem", lg: "clamp(3.5rem, 8vw, 4rem)" };
const MARK_HEIGHT = { sm: "2rem", md: "2.25rem", lg: "3.5rem" };

/**
 * TrustLens logo.
 * size:    "sm" (navbars) | "md" (sidebar, default) | "lg" (auth pages)
 * variant: "full" (shield + wordmark) | "mark" (shield only, for tight spaces)
 */
export default function Logo({ size = "md", variant = "full", className }) {
  const isMark = variant === "mark";
  return (
    <div className={cn("inline-flex shrink-0 items-center select-none", className)}>
      <img
        src={isMark ? MARK_SRC : FULL_SRC}
        alt="TrustLens"
        className="block object-contain"
        style={{
          height: (isMark ? MARK_HEIGHT : FULL_HEIGHT)[size] ?? FULL_HEIGHT.md,
          width: "auto",
          maxWidth: "100%",
        }}
        draggable={false}
      />
    </div>
  );
}
