import { useEffect } from "react";
import { toast } from "sonner";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Spinner from "../../components/common/Spinner";
import ProductCard from "../../components/products/ProductCard";
import { useCartStore } from "../../store/cartStore";
import { useWishlistStore } from "../../store/wishlistStore";

export default function WishlistPage() {
  const { wishlist, loading, fetchWishlist, remove } = useWishlistStore();
  const addItem = useCartStore((s) => s.addItem);
  const items = wishlist?.items || [];

  useEffect(() => {
    fetchWishlist().catch(() => {});
  }, [fetchWishlist]);

  if (loading && !wishlist) return <Spinner label="Opening saved pieces" />;
  if (!items.length) {
    return (
      <EmptyState
        title="Nothing saved yet"
        body="Tap the heart on a piece to keep it here."
        actionLabel="Browse"
        to="/shop"
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
      <h1 className="font-serif text-5xl">Wishlist</h1>
      <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item, i) => (
          <div key={String(item.productId)}>
            {item.product ? <ProductCard product={item.product} index={i} /> : <p className="text-sm text-muted">Unavailable</p>}
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                disabled={!item.product}
                onClick={async () => {
                  try {
                    await addItem(item.productId, 1);
                    toast.success("Moved to cart");
                  } catch (err) {
                    toast.error(err.message);
                  }
                }}
              >
                Move to cart
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  try {
                    await remove(item.productId);
                  } catch (err) {
                    toast.error(err.message);
                  }
                }}
              >
                Remove
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
