import { useEffect, useState } from "react";
import { getNotification, getNotifications } from "../../api/notifications";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { formatDateTime, formatStatus } from "../../utils/format";

export default function NotificationsPage() {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getNotifications();
      setItems(data.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const open = async (id) => {
    try {
      const data = await getNotification(id);
      setSelected(data.data);
    } catch (err) {
      setSelected({ subject: "Unable to open", message: err.message });
    }
  };

  if (loading) return <Spinner label="Gathering notes" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!items.length) {
    return (
      <EmptyState
        title="The desk is quiet"
        body="Order and payment notices appear here after the notification service records them. Email delivery is separate from this list."
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 md:px-8">
      <h1 className="font-serif text-5xl">Notifications</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">
        Status reflects whether the notification was persisted and whether email send succeeded. A saved notice can still
        show failed email delivery.
      </p>
      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1fr]">
        <ul className="divide-y divide-border">
          {items.map((n) => (
            <li key={n._id}>
              <button
                type="button"
                className="w-full py-4 text-left"
                onClick={() => open(n._id)}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-serif text-xl">{n.subject}</p>
                  <StatusBadge status={n.status} />
                </div>
                <p className="text-xs text-muted">
                  {formatStatus(n.type)} · {formatDateTime(n.createdAt)}
                </p>
              </button>
            </li>
          ))}
        </ul>
        <aside className="h-fit border border-border bg-surface p-6">
          {selected ? (
            <>
              <h2 className="font-serif text-2xl">{selected.subject}</h2>
              <p className="mt-2 text-xs text-muted">
                Email {selected.status}
                {selected.sentAt ? ` · sent ${formatDateTime(selected.sentAt)}` : ""}
              </p>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-7">{selected.message}</p>
            </>
          ) : (
            <p className="text-sm text-muted">Select a notice to read it.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
