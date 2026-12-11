import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getInventorySummary, getLowStock, getProductAnalytics, listProducts } from "../../api/products";
import { getAdminOrders, getOrderAnalytics } from "../../api/orders";
import { getRefundRequests } from "../../api/payments";
import ErrorState from "../../components/common/ErrorState";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { formatCurrency, formatDate } from "../../utils/format";

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [summary, analytics, orders, recent, refunds, catalog, low] = await Promise.allSettled([
        getInventorySummary(),
        getProductAnalytics(),
        getOrderAnalytics(),
        getAdminOrders({ page: 1, limit: 6 }),
        getRefundRequests("requested"),
        listProducts(),
        getLowStock(),
      ]);
      setData({
        summary: summary.status === "fulfilled" ? summary.value.data : null,
        analytics: analytics.status === "fulfilled" ? analytics.value.data : null,
        orders: orders.status === "fulfilled" ? orders.value.data : null,
        recent: recent.status === "fulfilled" ? recent.value.orders || [] : [],
        refunds: refunds.status === "fulfilled" ? refunds.value.data || [] : [],
        products: catalog.status === "fulfilled" ? catalog.value.data || [] : [],
        low: low.status === "fulfilled" ? low.value.data || [] : [],
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Spinner label="Opening the studio" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const inv = data.summary || data.analytics?.inventory || {};
  const paid = data.orders;
  const statusRows = paid?.statusDistribution
    ? Object.entries(paid.statusDistribution).map(([id, row]) => ({ _id: id, count: row.count, amount: row.amount }))
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-gold">Studio</p>
          <h1 className="font-serif text-4xl">Overview</h1>
        </div>
        <Link to="/admin/products/new" className="text-xs uppercase tracking-[0.16em] text-rose">
          New product
        </Link>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="Products" value={inv.totalProducts ?? data.products.length} />
        <Card label="Available stock" value={inv.totalAvailable ?? "—"} />
        <Card label="Low stock" value={inv.lowStockCount ?? data.low.length} />
        <Card
          label="Paid order revenue"
          value={paid?.totalRevenue != null ? formatCurrency(paid.totalRevenue) : "—"}
        />
      </div>

      {statusRows.length ? (
        <section className="mt-10">
          <h2 className="font-serif text-2xl">Orders by status</h2>
          <ul className="mt-4 space-y-2">
            {statusRows.map((row) => (
              <li key={row._id} className="flex items-center gap-3 text-sm">
                <span className="w-40 capitalize text-muted">{row._id}</span>
                <span className="h-2 flex-1 bg-cream">
                  <span
                    className="block h-2 bg-gold"
                    style={{
                      width: `${Math.min(100, (row.count / Math.max(1, statusRows.reduce((s, r) => s + r.count, 0))) * 100)}%`,
                    }}
                  />
                </span>
                <span>{row.count}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="font-serif text-2xl">Recent orders</h2>
          <ul className="mt-4 divide-y divide-border">
            {data.recent.map((order) => (
              <li key={order._id} className="flex items-center justify-between py-3 text-sm">
                <Link to={`/admin/orders/${order._id}`} className="font-serif text-lg">
                  #{String(order._id).slice(-8)}
                </Link>
                <StatusBadge status={order.status} />
                <span>{formatDate(order.createdAt)}</span>
              </li>
            ))}
            {!data.recent.length ? <li className="py-4 text-sm text-muted">No orders yet.</li> : null}
          </ul>
        </section>
        <section>
          <h2 className="font-serif text-2xl">Low stock</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {data.low.slice(0, 8).map((p) => (
              <li key={p._id} className="flex justify-between">
                <span>{p.pname}</span>
                <span className="text-rose">{p.stock}</span>
              </li>
            ))}
            {!data.low.length ? <li className="text-muted">Inventory is healthy.</li> : null}
          </ul>
          <p className="mt-4 text-xs text-muted">{data.refunds.length} refund request(s) awaiting review.</p>
        </section>
      </div>
    </div>
  );
}

function Card({ label, value }) {
  return (
    <div className="border border-border bg-surface p-5">
      <p className="text-[11px] uppercase tracking-[0.2em] text-muted">{label}</p>
      <p className="mt-2 font-serif text-3xl">{value}</p>
    </div>
  );
}
