import { Loader2 } from "lucide-react";
import { cn } from "../../utils/format";

const variants = {
  primary:
    "bg-charcoal text-ivory hover:bg-ink shadow-soft disabled:bg-charcoal/40",
  gold: "bg-gold text-charcoal hover:bg-champagne disabled:opacity-50",
  outline:
    "border border-charcoal/20 bg-transparent text-charcoal hover:border-charcoal hover:bg-cream",
  ghost: "text-charcoal hover:bg-cream",
  danger: "bg-rose text-ivory hover:opacity-90",
};

const sizes = {
  sm: "px-3 py-1.5 text-xs tracking-[0.16em]",
  md: "px-5 py-2.5 text-sm tracking-[0.14em]",
  lg: "px-7 py-3.5 text-sm tracking-[0.18em]",
};

export default function Button({
  as: Comp = "button",
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  type,
  onClick,
  ...props
}) {
  const isNative = Comp === "button";
  const isDisabled = Boolean(disabled || loading);

  return (
    <Comp
      className={cn(
        "inline-flex items-center justify-center gap-2 uppercase font-medium transition-all duration-300",
        isDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      type={isNative ? type || "button" : undefined}
      disabled={isNative ? isDisabled : undefined}
      aria-disabled={isDisabled || undefined}
      onClick={(event) => {
        if (isDisabled) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </Comp>
  );
}
