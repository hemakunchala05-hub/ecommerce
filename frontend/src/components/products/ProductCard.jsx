import { Heart, ShoppingBag } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuthStore } from "../../store/authStore";
import { useCartStore } from "../../store/cartStore";
import { useWishlistStore } from "../../store/wishlistStore";
import { formatCurrency } from "../../utils/format";
import {
  getAvailableStock,
  getCollectionLabel,
  getEditorialBadge,
  getProductName,
  isInStock,
} from "../../utils/product";
import ProductImage from "./ProductImage";

export default function ProductCard({ product, index = 0 }) {
  const id = product?._id;
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const addItem = useCartStore((s) => s.addItem);
  const has = useWishlistStore((s) => s.has(id));
  const toggle = useWishlistStore((s) => s.toggle);
  const [adding, setAdding] = useState(false);
  const inStock = isInStock(product);
  const badge = getEditorialBadge(product);
  const collection = getCollectionLabel(product);

  const onWish = async (e) => {
    e.preventDefault();
    if (!user) {
      toast("Sign in to save pieces to your wishlist.");
      navigate("/login", { state: { from: `/products/${id}` } });
      return;
    }
    try {
      await toggle(id);
      toast.success(has ? "Removed from wishlist" : "Saved to wishlist");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const onQuickAdd = async (e) => {
    e.preventDefault();
    if (!user) {
      toast("Sign in to add pieces to your shopping bag.");
      navigate("/login", { state: { from: `/products/${id}` } });
      return;
    }
    if (!inStock || adding) return;
    setAdding(true);
    try {
      await addItem(id, 1);
      toast.success(`${getProductName(product)} added to your bag`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAdding(false);
    }
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ delay: Math.min(index * 0.04, 0.24), duration: 0.45 }}
    >
      <Link to={`/products/${id}`} className="group block">
        <div className="relative">
          <ProductImage product={product} className="aspect-[3/4]" zoom />
          <button
            type="button"
            onClick={onWish}
            aria-label={has ? "Remove from wishlist" : "Add to wishlist"}
            className="absolute right-3 top-3 rounded-full bg-surface/90 p-2 text-charcoal shadow-soft transition hover:text-rose"
          >
            <Heart className={`h-4 w-4 ${has ? "fill-rose text-rose" : ""}`} />
          </button>

          {!inStock ? (
            <span className="absolute left-3 top-3 bg-charcoal/85 px-2.5 py-1 text-[10px] uppercase tracking-[0.2em] text-ivory">
              Sold out
            </span>
          ) : badge ? (
            <span className="absolute left-3 top-3 bg-surface/92 px-2.5 py-1 text-[10px] uppercase tracking-[0.2em] text-charcoal">
              {badge}
            </span>
          ) : null}

          {inStock ? (
            <button
              type="button"
              onClick={onQuickAdd}
              disabled={adding}
              aria-label={`Quick add ${getProductName(product)} to bag`}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 bg-surface/95 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-charcoal shadow-soft opacity-100 transition hover:bg-charcoal hover:text-ivory md:opacity-0 md:group-hover:opacity-100"
            >
              <ShoppingBag className="h-3 w-3" />
              {adding ? "Adding…" : "Quick add"}
            </button>
          ) : null}
        </div>
        <div className="mt-4 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted">{collection}</p>
          <h3 className="font-serif text-xl leading-tight">{getProductName(product)}</h3>
          <div className="flex items-center justify-between pt-1">
            <p className="text-sm">{formatCurrency(product.price)}</p>
            <p className="text-[11px] uppercase tracking-[0.16em] text-sage">
              {inStock ? `${getAvailableStock(product)} available` : "Waitlist"}
            </p>
          </div>
        </div>
      </Link>
    </motion.article>
  );
}
