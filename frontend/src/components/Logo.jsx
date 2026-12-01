import { cn } from "../utils/cn";

// Both files are tightly cropped (no transparent padding) so the height
// classes below map directly to the visible logo height.
const FULL_SRC = "/trustlens-logo.png"; // 1100 × 335  (shield + wordmark)
const MARK_SRC = "/trustlens-mark.png"; //  420 × 385  (shield only)

const FULL_HEIGHT = { sm: "h-9", md: "h-12", lg: "h-14 sm:h-16" };
const MARK_HEIGHT = { sm: "h-8", md: "h-9", lg: "h-14" };

/**
 * TrustLens AI logo.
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
        className={cn(
          "block w-auto max-w-full object-contain",
          (isMark ? MARK_HEIGHT : FULL_HEIGHT)[size] ?? FULL_HEIGHT.md
        )}
        draggable={false}
      />
    </div>
  );
}
