import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { cancelOrder, getOrder } from "../../api/orders";
import { getPaymentsByOrder, requestRefund } from "../../api/payments";
import Button from "../../components/common/Button";
import ErrorState from "../../components/common/ErrorState";
import Field from "../../components/common/Field";
import Modal from "../../components/common/Modal";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import OrderTimeline from "../../components/orders/OrderTimeline";
import { CANCELLABLE_STATUSES } from "../../constants";
import { useOrderSocket } from "../../hooks/useOrderSocket";
import { formatCurrency, formatDateTime } from "../../utils/format";

export default function OrderDetailsPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [refundOpen, setRefundOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [o, p] = await Promise.all([getOrder(id), getPaymentsByOrder(id).catch(() => ({ data: [] }))]);
      setOrder(o.data);
      setPayments(p.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const onStatus = useCallback(
    (payload) => {
      if (String(payload?.orderId) === String(id)) {
        load();
      }
    },
    [id, load]
  );
  useOrderSocket(onStatus);

  if (loading) return <Spinner label="Tracing your order" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!order) return null;

  const canCancel = CANCELLABLE_STATUSES.includes(order.status);
  const successfulPayment = payments.find((p) => p.status === "success");

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 md:px-8">
      <p className="text-xs uppercase tracking-[0.22em] text-muted">Order</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-serif text-4xl">#{String(order._id).slice(-8)}</h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-2 text-sm text-muted">{formatDateTime(order.createdAt)}</p>

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="font-serif text-2xl">Pieces</h2>
          <ul className="mt-4 divide-y divide-border">
            {order.items.map((item) => (
              <li key={String(item.productId)} className="flex justify-between py-3 text-sm">
                <span>
                  {item.pname} × {item.quantity}
                </span>
                <span>{formatCurrency(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex justify-between font-medium">
            <span>Total</span>
            <span>{formatCurrency(order.totalAmount)}</span>
          </p>
        </section>
        <section>
          <h2 className="mb-4 font-serif text-2xl">Journey</h2>
          <OrderTimeline order={order} />
        </section>
      </div>

      <section className="mt-12">
        <h2 className="font-serif text-2xl">Payments</h2>
        {!payments.length ? <p className="mt-3 text-sm text-muted">No payment records yet.</p> : null}
        <ul className="mt-4 space-y-3">
          {payments.map((p) => (
            <li key={p._id} className="border border-border p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {p.method} · {p.provider} · {formatCurrency(p.amount, p.currency)}
                </span>
                <StatusBadge status={p.status} />
              </div>
              {p.refundRequest?.status && p.refundRequest.status !== "none" ? (
                <p className="mt-2 text-xs text-muted">
                  Refund {p.refundRequest.status}
                  {p.refundRequest.reason ? ` — ${p.refundRequest.reason}` : ""}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        {canCancel ? (
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await cancelOrder(order._id);
                toast.success("Order cancelled.");
                load();
              } catch (err) {
                toast.error(err.message);
              }
            }}
          >
            Cancel order
          </Button>
        ) : null}
        {successfulPayment &&
        (!successfulPayment.refundRequest || ["none", "rejected"].includes(successfulPayment.refundRequest.status)) ? (
          <Button variant="ghost" onClick={() => setRefundOpen(true)}>
            Request refund
          </Button>
        ) : null}
      </div>

      <Modal
        open={refundOpen}
        onClose={() => setRefundOpen(false)}
        title="Request a refund"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRefundOpen(false)}>
              Close
            </Button>
            <Button
              onClick={async () => {
                try {
                  await requestRefund(successfulPayment._id, reason);
                  toast.success("Refund request submitted for admin review.");
                  setRefundOpen(false);
                  setReason("");
                  load();
                } catch (err) {
                  toast.error(err.message);
                }
              }}
            >
              Submit
            </Button>
          </>
        }
      >
        <Field
          label="Reason"
          as="textarea"
          rows={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}
