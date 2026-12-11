import { useId } from "react";

export default function Field({
  label,
  name,
  type = "text",
  error,
  hint,
  as: Comp = "input",
  className = "",
  children,
  ...props
}) {
  const generatedId = useId();
  const id = props.id || name || generatedId;
  return (
    <label className={`block ${className}`} htmlFor={id}>
      {label ? (
        <span className="mb-1.5 block text-[11px] uppercase tracking-[0.2em] text-muted">{label}</span>
      ) : null}
      <Comp
        id={id}
        name={name}
        type={Comp === "input" ? type : undefined}
        className="w-full border border-border bg-surface px-3 py-2.5 text-sm text-charcoal outline-none transition focus:border-gold"
        {...props}
      >
        {children}
      </Comp>
      {hint && !error ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs text-rose">{error}</span> : null}
    </label>
  );
}
