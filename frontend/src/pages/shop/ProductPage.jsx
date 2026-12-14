import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  createReview,
  getFrequentlyBoughtTogether,
  getProduct,
  getProductReviews,
  getSimilar,
  trackProductView,
} from "../../api/products";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import Field from "../../components/common/Field";
import QuantitySelector from "../../components/common/QuantitySelector";
import Spinner from "../../components/common/Spinner";
import ProductCard from "../../components/products/ProductCard";
import ProductImage from "../../components/products/ProductImage";
import { useAuthStore } from "../../store/authStore";
import { useCartStore } from "../../store/cartStore";
import { useWishlistStore } from "../../store/wishlistStore";
import { formatCurrency, formatDate } from "../../utils/format";
import { getAvailableStock, getMaterialSummary, getProductName, isInStock } from "../../utils/product";
import { getRecentlyViewed, recordRecentlyViewed } from "../../utils/recentlyViewed";

export default function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const addItem = useCartStore((s) => s.addItem);
  const wishHas = useWishlistStore((s) => s.has(id));
  const toggleWish = useWishlistStore((s) => s.toggle);

  const [product, setProduct] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [together, setTogether] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getProduct(id);
      setProduct(res.data);
      recordRecentlyViewed(res.data);
      const stock = getAvailableStock(res.data);
      setQty((q) => Math.min(Math.max(1, q), Math.max(1, stock || 1)));
      trackProductView(id).catch(() => {});
      const [sim, fbt, rev] = await Promise.allSettled([
        getSimilar(id, 4),
        getFrequentlyBoughtTogether(id, 4),
        getProductReviews(id, { page: 1, limit: 8 }),
      ]);
      setSimilar(sim.status === "fulfilled" ? sim.value.data || [] : []);
      setTogether(fbt.status === "fulfilled" ? fbt.value.data || [] : []);
      setReviews(rev.status === "fulfilled" ? rev.value.reviews || [] : []);
    } catch (err) {
      setError(err.message);
      setProduct(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <Spinner label="Unveiling the piece" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!product) return <EmptyState title="Piece not found" body="It may have left the collection." actionLabel="Shop" to="/shop" />;

  const stock = getAvailableStock(product);
  const available = isInStock(product);
  const maxQty = Math.max(1, stock);

  const add = async (goCheckout) => {
    if (!user) {
      toast("Sign in to add pieces to your shopping bag.");
      navigate("/login", { state: { from: `/products/${id}` } });
      return;
    }
    if (!available) return;
    setBusy(true);
    try {
      await addItem(id, qty);
      toast.success("Added to your selection");
      if (goCheckout) navigate("/checkout");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onReview = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      await createReview(id, { rating: Number(rating), comment });
      toast.success("Review received");
      setComment("");
      const rev = await getProductReviews(id, { page: 1, limit: 8 });
      setReviews(rev.reviews || []);
      const fresh = await getProduct(id);
      setProduct(fresh.data);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">
        <Link to="/shop">Shop</Link> / {product.type}
      </p>
      <div className="mt-6 grid gap-12 lg:grid-cols-2">
        <ProductImage product={product} className="aspect-[4/5]" zoom />
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-muted">{product.brand}</p>
          <h1 className="mt-2 font-serif text-5xl">{getProductName(product)}</h1>
          <p className="mt-4 text-xl">{formatCurrency(product.price)}</p>
          {product.discount ? (
            <p className="mt-1 text-sm text-sage">{product.discount}% atelier note on this listing</p>
          ) : null}
          <p className="mt-6 leading-8 text-muted">{product.description}</p>
          <div className="mt-6 flex flex-wrap gap-2 text-xs uppercase tracking-[0.16em] text-muted">
            <span className="border border-border px-3 py-1">{product.type}</span>
            {(product.tags || []).map((tag) => (
              <span key={tag} className="border border-border px-3 py-1">
                {tag}
              </span>
            ))}
          </div>
          <p className="mt-6 text-sm">
            {available ? `${stock} available` : "Currently unavailable — inventory is reserved or sold."}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <QuantitySelector value={qty} min={1} max={maxQty} onChange={setQty} disabled={!available} />
            <Button onClick={() => add(false)} loading={busy} disabled={!available}>
              Add to bag
            </Button>
            <Button variant="outline" onClick={() => add(true)} disabled={!available || busy}>
              Buy now
            </Button>
          </div>
          <button
            type="button"
            className="mt-4 text-xs uppercase tracking-[0.18em] text-rose"
            onClick={async () => {
              if (!user) {
                toast("Sign in to save pieces to your wishlist.");
                navigate("/login", { state: { from: `/products/${id}` } });
                return;
              }
              try {
                await toggleWish(id);
                toast.success(wishHas ? "Removed from wishlist" : "Saved to wishlist");
              } catch (err) {
                toast.error(err.message);
              }
            }}
          >
            {wishHas ? "Remove from wishlist" : "Save to wishlist"}
          </button>
        </div>
      </div>

      <section className="mt-16">
        <h2 className="font-serif text-3xl">Craft &amp; care</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {[
            {
              t: "Materials",
              d: getMaterialSummary(product) || "Finished for enduring wear with thoughtful proportions.",
            },
            {
              t: "Availability",
              d: "Stock is tracked live. Checkout locks your selected quantity so pieces are never oversold.",
            },
            {
              t: "Jewellery Care",
              d: "Remove before swimming or fragrance; wipe gently with a dry polishing cloth and store in a soft pouch.",
            },
          ].map((item) => (
            <div key={item.t} className="border border-border p-6">
              <p className="text-xs uppercase tracking-[0.2em] text-gold">{item.t}</p>
              <p className="mt-3 text-sm text-muted">{item.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <h2 className="font-serif text-3xl">Reviews</h2>
        <p className="mt-1 text-sm text-muted">
          {product.rating ? `${product.rating.toFixed?.(1) || product.rating} · ${product.reviewCount || 0} reviews` : "No reviews yet"}
        </p>
        <ul className="mt-6 space-y-4">
          {reviews.map((review) => (
            <li key={review._id} className="border-b border-border pb-4">
              <p className="text-sm">
                {review.rating}/5 · {review.userEmail || "Guest"}
              </p>
              <p className="text-sm text-muted">{review.comment}</p>
              <p className="text-xs text-muted">{formatDate(review.createdAt)}</p>
            </li>
          ))}
        </ul>
        {user ? (
          <form onSubmit={onReview} className="mt-8 max-w-lg space-y-3">
            <p className="text-sm text-muted">Reviews are accepted only after a verified purchase.</p>
            <Field label="Rating" as="select" value={rating} onChange={(e) => setRating(e.target.value)}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} stars
                </option>
              ))}
            </Field>
            <Field label="Note" as="textarea" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
            <Button type="submit" variant="outline" size="sm">
              Submit review
            </Button>
          </form>
        ) : (
          <p className="mt-6 text-sm text-muted">
            <Link to="/login" state={{ from: `/products/${id}` }} className="text-rose underline-offset-4 hover:underline">
              Sign in
            </Link>{" "}
            to write a review after a verified purchase.
          </p>
        )}
      </section>

      {together.length > 0 ? (
        <section className="mt-16">
          <h2 className="mb-8 font-serif text-3xl">Often gathered together</h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {together.map((p, i) => (
              <ProductCard key={p._id} product={p} index={i} />
            ))}
          </div>
        </section>
      ) : null}

      {similar.length > 0 ? (
        <section className="mt-16">
          <h2 className="mb-8 font-serif text-3xl">Kindred pieces</h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map((p, i) => (
              <ProductCard key={p._id} product={p} index={i} />
            ))}
          </div>
        </section>
      ) : null}

      {(() => {
        const recent = getRecentlyViewed().filter((p) => String(p._id) !== String(id)).slice(0, 4);
        if (!recent.length) return null;
        return (
          <section className="mt-16">
            <h2 className="mb-8 font-serif text-3xl">Recently viewed</h2>
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {recent.map((p, i) => (
                <ProductCard key={p._id} product={p} index={i} />
              ))}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
