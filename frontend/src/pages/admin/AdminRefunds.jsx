import { useEffect, useState } from "react";
import { toast } from "sonner";
import { approveRefund, getRefundRequests, reconcilePayment, rejectRefund } from "../../api/payments";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import Modal from "../../components/common/Modal";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { formatCurrency, formatDateTime } from "../../utils/format";

export default function AdminRefunds() {
  const [status, setStatus] = useState("requested");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState(null);
  const [action, setAction] = useState("approve");
  const [note, setNote] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const data = await getRefundRequests(status || undefined);
      setItems(data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return (
    <div>
      <h1 className="font-serif text-4xl">Refunds</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">
        There is no separate admin list of all payments. Refund requests and per-payment reconciliation are the
        payment-service admin surfaces.
      </p>
      <select
        className="mt-6 border border-border bg-surface px-3 py-2 text-sm"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
      >
        <option value="requested">Requested</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
        <option value="completed">Completed</option>
      </select>
      {loading ? (
        <Spinner />
      ) : (
        <ul className="mt-6 space-y-4">
          {items.map((p) => (
            <li key={p._id} className="border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-serif text-xl">{formatCurrency(p.amount, p.currency)}</p>
                  <p className="text-xs text-muted">
                    Payment {p._id} · order {p.orderId} · {formatDateTime(p.refundRequest?.requestedAt)}
                  </p>
                  <p className="mt-1 text-sm">{p.refundRequest?.reason}</p>
                </div>
                <StatusBadge status={p.refundRequest?.status || p.status} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {p.refundRequest?.status === "requested" ? (
                  <>
                    <Button
                      size="sm"
                      onClick={() => {
                        setTarget(p);
                        setAction("approve");
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTarget(p);
                        setAction("reject");
                      }}
                    >
                      Reject
                    </Button>
                  </>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await reconcilePayment(p._id);
                      toast.success("Reconciliation ran");
                      load();
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                >
                  Reconcile
                </Button>
              </div>
              {p.reconciliation?.lastSyncError ? (
                <p className="mt-2 text-xs text-rose">{p.reconciliation.lastSyncError}</p>
              ) : null}
            </li>
          ))}
          {!items.length ? <li className="text-sm text-muted">No refund records for this filter.</li> : null}
        </ul>
      )}
      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={action === "approve" ? "Approve refund?" : "Reject refund?"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={action === "approve" ? "primary" : "danger"}
              onClick={async () => {
                try {
                  if (action === "approve") await approveRefund(target._id, note);
                  else await rejectRefund(target._id, note);
                  toast.success("Refund decision saved");
                  setTarget(null);
                  setNote("");
                  load();
                } catch (err) {
                  toast.error(err.message);
                }
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-muted">This talks to the payment service. Success is only shown after the API confirms it.</p>
        <Field label="Admin note" as="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </div>
  );
}
