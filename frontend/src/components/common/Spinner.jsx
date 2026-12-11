export default function Spinner({ label = "Loading" }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted" role="status">
      <div className="h-10 w-10 rounded-full border border-gold/40 border-t-gold animate-spin" />
      <p className="text-xs uppercase tracking-[0.22em]">{label}</p>
    </div>
  );
}
