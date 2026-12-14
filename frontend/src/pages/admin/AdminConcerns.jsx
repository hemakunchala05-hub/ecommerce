import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { getAdminOrders } from "../../api/orders";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { formatCurrency, formatDateTime } from "../../utils/format";

function extractReason(order) {
  if (order?.cancellationReason) return order.cancellationReason;
  const entry = (order?.statusHistory || []).find((h) => h.status === "cancelled");
  return entry?.note || "No reason provided";
}

export default function AdminConcerns() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getAdminOrders({ status: "cancelled", page: 1, limit: 50 })
      .then((data) => setOrders(data.orders || []))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 className="font-serif text-4xl">Customer Concerns</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">
        Cancelled orders and customer-submitted cancellation reasons recorded by the Order Service.
      </p>

      {loading ? (
        <Spinner />
      ) : (
        <ul className="mt-8 space-y-4">
          {orders.map((o) => (
            <li key={o._id} className="border border-border bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Link to={`/admin/orders/${o._id}`} state={{ order: o }} className="font-serif text-2xl hover:text-rose">
                    Order #{String(o._id).slice(-8)}
                  </Link>
                  <p className="mt-1 text-xs text-muted">
                    Customer {String(o.userId)} · {formatDateTime(o.updatedAt || o.createdAt)} ·{" "}
                    {formatCurrency(o.totalAmount)}
                  </p>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <p className="mt-4 border-l-2 border-rose/50 pl-3 text-sm text-charcoal">
                {extractReason(o)}
              </p>
            </li>
          ))}
          {!orders.length ? (
            <li className="text-sm text-muted">No cancelled orders or customer concerns recorded yet.</li>
          ) : null}
        </ul>
      )}
    </div>
  );
}
