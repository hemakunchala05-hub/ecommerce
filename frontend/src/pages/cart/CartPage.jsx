import { useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import QuantitySelector from "../../components/common/QuantitySelector";
import Spinner from "../../components/common/Spinner";
import ProductImage from "../../components/products/ProductImage";
import { useCartStore } from "../../store/cartStore";
import { formatCurrency } from "../../utils/format";
import { cartSubtotal, getAvailableStock, getProductName } from "../../utils/product";

export default function CartPage() {
  const { cart, loading, error, busyIds, fetchCart, updateItem, removeItem, clear } =
    useCartStore();

  useEffect(() => {
    fetchCart().catch(() => {});
  }, [fetchCart]);

  const items = cart?.items || [];
  const total = cartSubtotal(cart);
  const hasInvalidItems = items.some(
    (item) => item.unavailable || (item.product && getAvailableStock(item.product) < item.quantity)
  );

  if (loading && !cart) return <Spinner label="Gathering your bag" />;
  if (error && !cart) return <ErrorState message={error} onRetry={fetchCart} />;
  if (!items.length) {
    return (
      <EmptyState
        title="Your shopping bag is empty"
        body="Explore our sculptural necklaces, hoops, rings, and pearls."
        actionLabel="Enter the shop"
        to="/shop"
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 md:px-8">
      <p className="text-xs uppercase tracking-[0.28em] text-gold">Selection</p>
      <h1 className="mt-1 font-serif text-5xl">Shopping bag</h1>

      {hasInvalidItems ? (
        <div className="mt-6 border border-rose/40 bg-blush/15 p-4 text-sm text-charcoal">
          One or more pieces in your bag are unavailable or exceed live stock. Please adjust or remove them before checkout.
        </div>
      ) : null}

      <ul className="mt-8 divide-y divide-border">
        {items.map((item) => {
          const pid = String(item.productId);
          const isBusy = Boolean(busyIds[pid]);
          const available = item.product ? getAvailableStock(item.product) : 0;
          const max = item.product ? Math.max(1, available) : item.quantity;
          const exceedsStock = item.product && available < item.quantity;
          return (
            <li key={pid} className="flex gap-5 py-6">
              <div className="h-32 w-24 shrink-0">
                <ProductImage product={item.product} className="h-full" />
              </div>
              <div className="min-w-0 flex-1">
                <Link to={item.product ? `/products/${pid}` : "/shop"} className="font-serif text-2xl hover:text-rose">
                  {item.product ? getProductName(item.product) : "Unavailable piece"}
                </Link>
                {item.unavailable ? (
                  <p className="mt-1 text-sm text-rose">This piece is no longer in the catalog.</p>
                ) : exceedsStock ? (
                  <p className="mt-1 text-sm text-rose">Only {available} remaining in stock.</p>
                ) : (
                  <p className="mt-1 text-sm text-muted">{formatCurrency(item.price)} each</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <QuantitySelector
                    value={item.quantity}
                    max={max}
                    disabled={isBusy || item.unavailable}
                    onChange={async (qty) => {
                      try {
                        await updateItem(pid, qty);
                      } catch (err) {
                        toast.error(err.message);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    className="text-xs uppercase tracking-[0.16em] text-rose hover:text-charcoal disabled:opacity-40"
                    onClick={async () => {
                      try {
                        await removeItem(pid);
                        toast.success("Item removed from bag");
                      } catch (err) {
                        toast.error(err.message);
                      }
                    }}
                  >
                    {isBusy ? "Removing…" : "Remove"}
                  </button>
                </div>
              </div>
              <p className="text-sm font-medium">{formatCurrency(item.price * item.quantity)}</p>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <button
          type="button"
          className="text-xs uppercase tracking-[0.16em] text-muted hover:text-rose"
          onClick={async () => {
            try {
              await clear();
              toast.success("Shopping bag cleared");
            } catch (err) {
              toast.error(err.message);
            }
          }}
        >
          Clear bag
        </button>
        <div className="text-right">
          <p className="text-xs text-muted">Prices &amp; stock revalidated by Cart Service</p>
          <p className="mt-1 font-serif text-3xl">{formatCurrency(total)}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <Button as={Link} to="/shop" variant="outline">
              Continue shopping
            </Button>
            <Button as={Link} to="/checkout" disabled={hasInvalidItems}>
              Proceed to checkout
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
