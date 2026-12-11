import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { toast } from "sonner";
import { getAdminOrders, updateOrderStatus } from "../../api/orders";
import Button from "../../components/common/Button";
import ErrorState from "../../components/common/ErrorState";
import Field from "../../components/common/Field";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import OrderTimeline from "../../components/orders/OrderTimeline";
import { VALID_TRANSITIONS } from "../../constants";
import { formatCurrency } from "../../utils/format";

export default function AdminOrderDetails() {
  const { id } = useParams();
  const location = useLocation();
  const [order, setOrder] = useState(location.state?.order || null);
  const [loading, setLoading] = useState(!location.state?.order);
  const [error, setError] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [note, setNote] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      let found = null;
      for (let page = 1; page <= 10 && !found; page += 1) {
        const data = await getAdminOrders({ page, limit: 100 });
        found = (data.orders || []).find((o) => String(o._id) === String(id));
        if ((data.orders || []).length < 100) break;
      }
      if (!found) throw new Error("Order not found in admin listings.");
      setOrder(found);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!order || String(order._id) !== String(id)) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!order) return null;

  const allowed = VALID_TRANSITIONS[order.status] || [];

  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-4xl">Order {String(order._id).slice(-8)}</h1>
      <div className="mt-2">
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-2 text-sm text-muted">Customer {String(order.userId)}</p>
      <ul className="mt-8 divide-y divide-border">
        {order.items.map((item) => (
          <li key={String(item.productId)} className="flex justify-between py-3 text-sm">
            <span>
              {item.pname} × {item.quantity}
            </span>
            <span>{formatCurrency(item.price * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 font-medium">{formatCurrency(order.totalAmount)}</p>
      <div className="mt-8">
        <OrderTimeline order={order} />
      </div>
      {allowed.length ? (
        <form
          className="mt-8 space-y-3 border border-border p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await updateOrderStatus(order._id, { status: nextStatus, note });
              setOrder(res.data);
              toast.success("Status updated");
              setNote("");
            } catch (err) {
              toast.error(err.message);
            }
          }}
        >
          <Field label="Next status" as="select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} required>
            <option value="">Select</option>
            {allowed.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Field>
          <Field label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button type="submit" disabled={!nextStatus}>
            Update status
          </Button>
        </form>
      ) : (
        <p className="mt-6 text-sm text-muted">No further transitions are allowed from this status.</p>
      )}
    </div>
  );
}
