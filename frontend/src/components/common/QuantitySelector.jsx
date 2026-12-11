export default function QuantitySelector({ value, min = 1, max = 99, onChange, disabled }) {
  const clamp = (n) => Math.min(max, Math.max(min, n));
  return (
    <div className="inline-flex items-center border border-border">
      <button
        type="button"
        className="px-3 py-2 text-sm disabled:opacity-40"
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        aria-label="Decrease quantity"
      >
        −
      </button>
      <span className="min-w-8 px-2 text-center text-sm" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className="px-3 py-2 text-sm disabled:opacity-40"
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  );
}
