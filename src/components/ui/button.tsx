// Buttons per design-system §4 with D-002-8: the primary fill is brand deep (white text 9.4:1), hover adds a brand ring
// and, since Sprint 014 (T11), the card elevation (§4 «elevación visual sutil»). Without motion when reduced motion is asked.
type Variant = "primary" | "secondary" | "ghost";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-control px-4 py-2 text-base font-semibold transition-shadow motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-deep text-surface hover:shadow-card hover:ring-2 hover:ring-inset hover:ring-brand",
  secondary: "border-[1.5px] border-brand-deep bg-surface text-brand-deep hover:ring-1 hover:ring-brand-deep",
  ghost: "border border-line bg-surface text-ink hover:border-muted",
};

export function buttonClasses(variant: Variant = "primary", className = ""): string {
  return `${BASE} ${VARIANTS[variant]} ${className}`.trim();
}

export function Button({ variant = "primary", className, ...props }: React.ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" className={buttonClasses(variant, className)} {...props} />;
}
