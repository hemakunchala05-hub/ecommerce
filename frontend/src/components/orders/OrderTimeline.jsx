import { motion } from "framer-motion";
import { formatDateTime, formatStatus } from "../../utils/format";
import { ORDER_STATUSES } from "../../constants";

const FLOW = ["pending", "payment_processing", "confirmed", "processing", "shipped", "delivered"];

export default function OrderTimeline({ order }) {
  const history = order?.statusHistory || [];
  const current = order?.status;
  const terminal = ["cancelled", "payment_failed", "refund_pending", "refunded"].includes(current);
  const steps = terminal ? [...FLOW.filter((s) => history.some((h) => h.status === s) || s === current), current].filter((v, i, a) => a.indexOf(v) === i) : FLOW;

  return (
    <ol className="space-y-4">
      {steps.map((status, index) => {
        const entry = [...history].reverse().find((h) => h.status === status);
        const reached = history.some((h) => h.status === status) || current === status;
        const active = current === status;
        return (
          <li key={status} className="flex gap-4">
            <div className="flex flex-col items-center">
              <motion.span
                className={`h-3 w-3 rounded-full ${active ? "bg-gold" : reached ? "bg-sage" : "bg-border"}`}
                animate={active ? { scale: [1, 1.25, 1] } : {}}
                transition={{ repeat: active ? Infinity : 0, duration: 1.8 }}
              />
              {index < steps.length - 1 ? <span className="mt-1 w-px flex-1 bg-border" /> : null}
            </div>
            <div className="pb-4">
              <p className={`text-sm ${active ? "text-charcoal" : "text-muted"}`}>{formatStatus(status)}</p>
              {entry ? (
                <>
                  <p className="text-xs text-muted">{formatDateTime(entry.updatedAt)}</p>
                  {entry.note ? <p className="mt-1 text-xs text-ink/80">{entry.note}</p> : null}
                </>
              ) : null}
            </div>
          </li>
        );
      })}
      {!history.length ? (
        <li className="text-sm text-muted">Current status: {formatStatus(current || ORDER_STATUSES[0])}</li>
      ) : null}
    </ol>
  );
}
