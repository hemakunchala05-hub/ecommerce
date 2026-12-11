import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { deleteProduct, listProducts } from "../../api/products";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import Modal from "../../components/common/Modal";
import Spinner from "../../components/common/Spinner";
import { formatCurrency } from "../../utils/format";
import { getProductName } from "../../utils/product";

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listProducts();
      setProducts(data.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return products;
    return products.filter((p) =>
      [p.pname, p.brand, p.type, p.description].join(" ").toLowerCase().includes(term)
    );
  }, [products, q]);

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-serif text-4xl">Products</h1>
        <Button as={Link} to="/admin/products/new" size="sm">
          Create
        </Button>
      </div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search catalog"
        className="mt-6 w-full max-w-md border border-border bg-surface px-3 py-2 text-sm"
        aria-label="Search products"
      />
      {!filtered.length ? (
        <EmptyState title="No products" body="Create the first listing." actionLabel="New product" to="/admin/products/new" />
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-[0.16em] text-muted">
              <tr>
                <th className="py-2">Name</th>
                <th>Type</th>
                <th>Brand</th>
                <th>Price</th>
                <th>Stock</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p._id} className="border-t border-border">
                  <td className="py-3 font-medium">{getProductName(p)}</td>
                  <td>{p.type}</td>
                  <td>{p.brand}</td>
                  <td>{formatCurrency(p.price)}</td>
                  <td>{p.stock}</td>
                  <td className="space-x-3 text-right">
                    <Link to={`/admin/products/${p._id}/edit`} className="text-xs uppercase tracking-[0.14em] text-gold">
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="text-xs uppercase tracking-[0.14em] text-rose"
                      onClick={() => setPending(p)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        title="Delete this listing?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Keep
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await deleteProduct(pending._id);
                  toast.success("Product deleted");
                  setPending(null);
                  load();
                } catch (err) {
                  toast.error(err.message);
                }
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{pending ? getProductName(pending) : ""} will be removed from the catalog.</p>
      </Modal>
    </div>
  );
}
