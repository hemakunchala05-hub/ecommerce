import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  addStock,
  expireReservations,
  getInventoryMovements,
  getInventorySummary,
  getLowStock,
  getOutOfStock,
  getReservations,
  listProducts,
  updateStock,
} from "../../api/products";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import Modal from "../../components/common/Modal";
import Spinner from "../../components/common/Spinner";
import { formatDateTime } from "../../utils/format";
import { getProductName } from "../../utils/product";

export default function AdminInventory() {
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [filter, setFilter] = useState("");
  const [low, setLow] = useState([]);
  const [out, setOut] = useState([]);
  const [movements, setMovements] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState(null);
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState("Restock");
  const [mode, setMode] = useState("add");

  const load = async () => {
    setLoading(true);
    try {
      const [s, all, l, o, m, r] = await Promise.all([
        getInventorySummary(),
        listProducts(),
        getLowStock(),
        getOutOfStock(),
        getInventoryMovements({ page: 1, limit: 12 }),
        getReservations({ page: 1, limit: 8 }),
      ]);
      setSummary(s.data);
      setProducts(all.data || []);
      setLow(l.data || []);
      setOut(o.data || []);
      setMovements(m.movements || m.data || []);
      setReservations(r.reservations || r.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-serif text-4xl">Inventory</h1>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            try {
              await expireReservations();
              toast.success("Stale reservations expired");
              load();
            } catch (err) {
              toast.error(err.message);
            }
          }}
        >
          Expire stale holds
        </Button>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        <Stat label="Available" value={summary?.totalAvailable} />
        <Stat label="Reserved" value={summary?.totalReserved} />
        <Stat label="Sold" value={summary?.totalSold} />
        <Stat label="Out of stock" value={summary?.outOfStockCount} />
      </div>

      <section className="mt-10">
        <h2 className="font-serif text-2xl">Attention</h2>
        <ul className="mt-4 space-y-2 text-sm">
          {[...out.map((p) => ({ ...p, flag: "out" })), ...low.map((p) => ({ ...p, flag: "low" }))].map((p) => (
            <li key={`${p.flag}-${p._id}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-2">
              <span>
                {getProductName(p)} · {p.stock} units
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setTarget(p);
                    setMode("add");
                    setQty(5);
                  }}
                >
                  Add stock
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setTarget(p);
                    setMode("set");
                    setQty(p.stock);
                  }}
                >
                  Set stock
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-serif text-2xl">All Catalogue Stock ({products.length})</h2>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter pieces…"
            className="border border-border bg-surface px-3 py-2 text-sm"
          />
        </div>
        <ul className="mt-4 max-h-96 space-y-2 overflow-y-auto text-sm">
          {products
            .filter((p) => !filter.trim() || getProductName(p).toLowerCase().includes(filter.toLowerCase()))
            .map((p) => (
              <li key={p._id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-2">
                <span>
                  {getProductName(p)} <span className="text-muted">({p.type})</span> · {p.stock} available
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTarget(p);
                      setMode("add");
                      setQty(5);
                    }}
                  >
                    Add stock
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setTarget(p);
                      setMode("set");
                      setQty(p.stock);
                    }}
                  >
                    Set stock
                  </Button>
                </div>
              </li>
            ))}
        </ul>
      </section>

      <section className="mt-10 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="font-serif text-2xl">Movements</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {movements.map((m) => (
              <li key={m._id}>
                {m.type || m.reason} · {m.quantity} · {formatDateTime(m.createdAt)}
              </li>
            ))}
            {!movements.length ? <li className="text-muted">No movement history.</li> : null}
          </ul>
        </div>
        <div>
          <h2 className="font-serif text-2xl">Reservations</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {reservations.map((r) => (
              <li key={r._id}>
                Order {String(r.orderId).slice(-6)} · {r.status} · {formatDateTime(r.createdAt)}
              </li>
            ))}
            {!reservations.length ? <li className="text-muted">No active reservation records.</li> : null}
          </ul>
        </div>
      </section>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={mode === "add" ? "Add stock" : "Set available stock"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                try {
                  const quantity = Number(qty);
                  if (mode === "add") await addStock(target._id, { quantity, reason });
                  else await updateStock(target._id, { stock: quantity, reason });
                  toast.success("Inventory updated");
                  setTarget(null);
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
        <Field label="Quantity" type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} />
        <Field label="Reason" className="mt-3" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="border border-border bg-surface p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-muted">{label}</p>
      <p className="font-serif text-2xl">{value ?? "—"}</p>
    </div>
  );
}
