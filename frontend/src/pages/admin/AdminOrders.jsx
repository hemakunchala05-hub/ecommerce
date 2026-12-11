import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAdminOrders } from "../../api/orders";
import ErrorState from "../../components/common/ErrorState";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { ORDER_STATUSES } from "../../constants";
import { formatCurrency, formatDate } from "../../utils/format";

export default function AdminOrders() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ orders: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAdminOrders({ status: status || undefined, page, limit: 20 });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, page]);

  if (error) return <ErrorState message={error} onRetry={load} />;

  const pages = Math.max(1, Math.ceil((result.total || 0) / (result.limit || 20)));

  return (
    <div>
      <h1 className="font-serif text-4xl">Orders</h1>
      <select
        className="mt-6 border border-border bg-surface px-3 py-2 text-sm"
        value={status}
        onChange={(e) => {
          setPage(1);
          setStatus(e.target.value);
        }}
        aria-label="Filter by status"
      >
        <option value="">All statuses</option>
        {ORDER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {loading ? (
        <Spinner />
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-[0.16em] text-muted">
              <tr>
                <th className="py-2">Order</th>
                <th>Date</th>
                <th>Status</th>
                <th>Payment</th>
                <th>Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(result.orders || []).map((order) => (
                <tr key={order._id} className="border-t border-border">
                  <td className="py-3 font-serif">#{String(order._id).slice(-8)}</td>
                  <td>{formatDate(order.createdAt)}</td>
                  <td>
                    <StatusBadge status={order.status} />
                  </td>
                  <td>{order.paymentStatus}</td>
                  <td>{formatCurrency(order.totalAmount)}</td>
                  <td>
                    <Link to={`/admin/orders/${order._id}`} state={{ order }} className="text-xs uppercase tracking-[0.14em] text-rose">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <div className="mt-6 flex gap-3">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span className="text-sm text-muted">
            {page} / {pages}
          </span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
