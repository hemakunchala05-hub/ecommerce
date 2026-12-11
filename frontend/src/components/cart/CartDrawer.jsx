import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Link } from "react-router-dom";
import { useCartStore } from "../../store/cartStore";
import { formatCurrency } from "../../utils/format";
import { cartSubtotal, getProductName } from "../../utils/product";
import Button from "../common/Button";
import ProductImage from "../products/ProductImage";

export default function CartDrawer() {
  const { cart, drawerOpen, closeDrawer, removeItem, loading } = useCartStore();
  const items = cart?.items || [];
  const total = cartSubtotal(cart);

  return (
    <AnimatePresence>
      {drawerOpen ? (
        <>
          <motion.button
            type="button"
            aria-label="Close cart"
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
            aria-label="Shopping cart"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2 className="font-serif text-2xl">Your selection</h2>
              <button type="button" onClick={closeDrawer} aria-label="Close cart">
                <X />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {loading && !items.length ? <p className="text-sm text-muted">Gathering your cart…</p> : null}
              {!items.length && !loading ? (
                <p className="pt-10 text-center text-muted">Your cart is waiting for something luminous.</p>
              ) : null}
              <ul className="space-y-5">
                {items.map((item) => (
                  <li key={String(item.productId)} className="flex gap-3">
                    <div className="h-24 w-20 shrink-0">
                      <ProductImage product={item.product} className="h-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-serif text-lg leading-tight">
                        {item.product ? getProductName(item.product) : "Unavailable piece"}
                      </p>
                      <p className="text-sm text-muted">
                        Qty {item.quantity} · {formatCurrency(item.price)}
                      </p>
                      <button
                        type="button"
                        className="mt-1 text-xs uppercase tracking-[0.16em] text-rose"
                        onClick={() => removeItem(item.productId)}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t border-border p-5">
              <div className="mb-4 flex justify-between text-sm">
                <span>Subtotal</span>
                <span>{formatCurrency(total)}</span>
              </div>
              <Button as={Link} to="/checkout" onClick={closeDrawer} className="w-full" disabled={!items.length}>
                Checkout
              </Button>
              <Button as={Link} to="/cart" onClick={closeDrawer} variant="ghost" className="mt-2 w-full">
                View cart
              </Button>
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
