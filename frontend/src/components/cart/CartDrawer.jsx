import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useCartStore } from "../../store/cartStore";
import { formatCurrency } from "../../utils/format";
import { cartSubtotal, getAvailableStock, getProductName } from "../../utils/product";
import Button from "../common/Button";
import ProductImage from "../products/ProductImage";

export default function CartDrawer() {
  const { cart, drawerOpen, closeDrawer, updateItem, removeItem, loading, busyIds } =
    useCartStore();
  const items = cart?.items || [];
  const total = cartSubtotal(cart);
  const hasUnavailable = items.some((i) => i.unavailable || (i.product && getAvailableStock(i.product) < i.quantity));

  const handleRemove = async (productId, name) => {
    try {
      await removeItem(productId);
      toast.success(`${name} removed from bag`);
    } catch (err) {
      toast.error(err.message || "Unable to remove item");
    }
  };

  const handleQty = async (productId, nextQty) => {
    if (nextQty < 1) return;
    try {
      await updateItem(productId, nextQty);
    } catch (err) {
      toast.error(err.message || "Unable to update quantity");
    }
  };

  return (
    <AnimatePresence>
      {drawerOpen ? (
        <>
          <motion.button
            type="button"
            aria-label="Close shopping bag"
            className="fixed inset-0 z-40 bg-charcoal/35"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDrawer}
          />
          <motion.aside
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-surface shadow-soft"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            aria-label="Shopping bag"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2 className="font-serif text-2xl">Your shopping bag</h2>
              <button type="button" onClick={closeDrawer} aria-label="Close shopping bag">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {loading && !items.length ? <p className="text-sm text-muted">Gathering your pieces…</p> : null}
              {!items.length && !loading ? (
                <div className="pt-12 text-center">
                  <p className="font-serif text-2xl">Your bag is empty</p>
                  <p className="mt-2 text-sm text-muted">Explore fine necklaces, hoops, rings, and bangles.</p>
                  <Button as={Link} to="/shop" onClick={closeDrawer} variant="outline" className="mt-5">
                    Explore the collection
                  </Button>
                </div>
              ) : null}
              <ul className="space-y-5">
                {items.map((item) => {
                  const pid = String(item.productId);
                  const isBusy = Boolean(busyIds[pid]);
                  const name = item.product ? getProductName(item.product) : "Unavailable piece";
                  const maxStock = item.product ? Math.max(1, getAvailableStock(item.product)) : item.quantity;
                  return (
                    <li key={pid} className="flex gap-3 border-b border-border/60 pb-4 last:border-b-0">
                      <Link to={item.product ? `/products/${pid}` : "/shop"} onClick={closeDrawer} className="h-24 w-20 shrink-0">
                        <ProductImage product={item.product} className="h-full" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={item.product ? `/products/${pid}` : "/shop"}
                          onClick={closeDrawer}
                          className="font-serif text-lg leading-tight hover:text-rose"
                        >
                          {name}
                        </Link>
                        {item.unavailable ? (
                          <p className="mt-1 text-xs text-rose">No longer in catalog — remove to continue</p>
                        ) : (
                          <p className="mt-0.5 text-sm text-muted">{formatCurrency(item.price)}</p>
                        )}
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center border border-border">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${name}`}
                              disabled={isBusy || item.quantity <= 1 || item.unavailable}
                              onClick={() => handleQty(pid, item.quantity - 1)}
                              className="px-2 py-1 text-muted hover:text-charcoal disabled:opacity-40"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2.5 text-xs">{item.quantity}</span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${name}`}
                              disabled={isBusy || item.quantity >= maxStock || item.unavailable}
                              onClick={() => handleQty(pid, item.quantity + 1)}
                              className="px-2 py-1 text-muted hover:text-charcoal disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.16em] text-rose hover:text-charcoal disabled:opacity-40"
                            onClick={() => handleRemove(pid, name)}
                          >
                            <Trash2 className="h-3 w-3" />
                            {isBusy ? "Updating…" : "Remove"}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="border-t border-border p-5">
              <div className="mb-4 flex justify-between text-sm">
                <span>Subtotal</span>
                <span className="font-medium">{formatCurrency(total)}</span>
              </div>
              {hasUnavailable ? (
                <p className="mb-3 text-xs text-rose">
                  Remove or adjust unavailable items before checking out.
                </p>
              ) : null}
              <Button
                as={Link}
                to="/checkout"
                onClick={closeDrawer}
                className="w-full"
                disabled={!items.length || hasUnavailable}
              >
                Proceed to checkout
              </Button>
              <Button as={Link} to="/cart" onClick={closeDrawer} variant="ghost" className="mt-2 w-full">
                View full bag
              </Button>
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
