import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getRefundRequests } from "../../api/payments";
import ErrorState from "../../components/common/ErrorState";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { formatCurrency } from "../../utils/format";

const BUCKETS = ["requested", "approved", "rejected", "completed"];

export default function AdminPayments() {
  const [buckets, setBuckets] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const entries = await Promise.all(
        BUCKETS.map(async (status) => {
          const data = await getRefundRequests(status);
          return [status, data.data || []];
        })
      );
      setBuckets(Object.fromEntries(entries));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Spinner label="Opening the ledger" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const requested = buckets.requested || [];

  return (
    <div>
      <h1 className="font-serif text-4xl">Payments</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        The payment service does not expose an admin catalog of every payment. Studio tools are
        refund review, refund decisions, and per-payment reconciliation — all confirmed by the API.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {BUCKETS.map((status) => (
          <div key={status} className="border border-border bg-surface p-5">
            <p className="text-[11px] uppercase tracking-[0.2em] text-muted">{status}</p>
            <p className="mt-2 font-serif text-3xl">{(buckets[status] || []).length}</p>
          </div>
        ))}
      </div>

      <section className="mt-10">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-serif text-2xl">Awaiting review</h2>
          <Link to="/admin/refunds" className="text-xs uppercase tracking-[0.16em] text-rose">
            Open refunds
          </Link>
        </div>
        <ul className="mt-4 divide-y divide-border">
          {requested.slice(0, 8).map((p) => (
            <li key={p._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <span>{formatCurrency(p.amount, p.currency)}</span>
              <StatusBadge status={p.refundRequest?.status || p.status} />
              <span className="text-xs text-muted">{String(p._id).slice(-8)}</span>
            </li>
          ))}
          {!requested.length ? <li className="py-4 text-sm text-muted">No open refund requests.</li> : null}
        </ul>
      </section>
    </div>
  );
}
