import { formatStatus } from "../../utils/format";

const TONES = {
  pending: "bg-cream text-ink",
  payment_processing: "bg-lavender/30 text-ink",
  confirmed: "bg-sage/20 text-ink",
  processing: "bg-champagne/40 text-ink",
  shipped: "bg-gold/30 text-ink",
  delivered: "bg-sage/40 text-ink",
  cancelled: "bg-parchment text-muted",
  payment_failed: "bg-rose/20 text-rose",
  refund_pending: "bg-blush/30 text-ink",
  refunded: "bg-lavender/40 text-ink",
  success: "bg-sage/30 text-ink",
  failed: "bg-rose/20 text-rose",
  sent: "bg-sage/20 text-ink",
  requested: "bg-gold/20 text-ink",
  approved: "bg-sage/30 text-ink",
  rejected: "bg-rose/20 text-rose",
  completed: "bg-sage/40 text-ink",
};

export default function StatusBadge({ status }) {
  const key = String(status || "").toLowerCase();
  return (
    <span className={`inline-block px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] ${TONES[key] || "bg-cream text-muted"}`}>
      {formatStatus(status)}
    </span>
  );
}
