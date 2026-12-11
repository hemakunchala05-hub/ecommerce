import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getMyOrders } from "../../api/orders";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { formatCurrency, formatDate } from "../../utils/format";

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getMyOrders();
      setOrders(data.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Spinner label="Opening your orders" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!orders.length) {
    return (
      <EmptyState
        title="No parcels yet"
        body="When you place an order, it will appear here with live status."
        actionLabel="Shop"
        to="/shop"
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 md:px-8">
      <h1 className="font-serif text-5xl">Orders</h1>
      <ul className="mt-10 divide-y divide-border">
        {orders.map((order) => (
          <li key={order._id} className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div>
              <p className="font-serif text-xl">#{String(order._id).slice(-8)}</p>
              <p className="text-sm text-muted">{formatDate(order.createdAt)}</p>
            </div>
            <StatusBadge status={order.status} />
            <p>{formatCurrency(order.totalAmount)}</p>
            <Link to={`/orders/${order._id}`} className="text-xs uppercase tracking-[0.16em] text-rose">
              View
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
