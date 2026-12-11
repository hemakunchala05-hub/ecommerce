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
  const { cart, loading, error, fetchCart, updateItem, removeItem, clear } = useCartStore();

  useEffect(() => {
    fetchCart().catch(() => {});
  }, [fetchCart]);

  const items = cart?.items || [];
  const total = cartSubtotal(cart);

  if (loading && !cart) return <Spinner label="Gathering your cart" />;
  if (error && !cart) return <ErrorState message={error} onRetry={fetchCart} />;
  if (!items.length) {
    return (
      <EmptyState
        title="Your cart is a blank page"
        body="The collection is waiting. Choose something that belongs in dusk."
        actionLabel="Enter the shop"
        to="/shop"
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 md:px-8">
      <h1 className="font-serif text-5xl">Cart</h1>
      <ul className="mt-10 divide-y divide-border">
        {items.map((item) => {
          const max = item.product ? Math.max(1, getAvailableStock(item.product)) : item.quantity;
          return (
            <li key={String(item.productId)} className="flex gap-5 py-6">
              <div className="h-32 w-24 shrink-0">
                <ProductImage product={item.product} className="h-full" />
              </div>
              <div className="min-w-0 flex-1">
                <Link to={item.product ? `/products/${item.product._id}` : "/shop"} className="font-serif text-2xl">
                  {item.product ? getProductName(item.product) : "Unavailable piece"}
                </Link>
                {item.unavailable ? (
                  <p className="text-sm text-rose">This product is no longer in the catalog.</p>
                ) : (
                  <p className="text-sm text-muted">{formatCurrency(item.price)} each</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <QuantitySelector
                    value={item.quantity}
                    max={max}
                    onChange={async (qty) => {
                      try {
                        await updateItem(item.productId, qty);
                      } catch (err) {
                        toast.error(err.message);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="text-xs uppercase tracking-[0.16em] text-rose"
                    onClick={async () => {
                      try {
                        await removeItem(item.productId);
                      } catch (err) {
                        toast.error(err.message);
                      }
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
              <p className="text-sm">{formatCurrency(item.price * item.quantity)}</p>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <button
          type="button"
          className="text-xs uppercase tracking-[0.16em] text-muted"
          onClick={async () => {
            try {
              await clear();
            } catch (err) {
              toast.error(err.message);
            }
          }}
        >
          Clear cart
        </button>
        <div className="text-right">
          <p className="text-sm text-muted">Prices revalidated by the cart service</p>
          <p className="font-serif text-3xl">{formatCurrency(total)}</p>
          <div className="mt-4 flex gap-3">
            <Button as={Link} to="/shop" variant="outline">
              Continue shopping
            </Button>
            <Button as={Link} to="/checkout">
              Checkout
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
