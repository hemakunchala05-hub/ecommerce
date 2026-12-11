import { create } from "zustand";
import * as wishlistApi from "../api/wishlist";
import { getProduct } from "../api/products";

async function enrichWishlist(wishlist) {
  const items = wishlist?.items || [];
  const enriched = await Promise.all(
    items.map(async (item) => {
      try {
        const res = await getProduct(item.productId);
        return { ...item, product: res.data };
      } catch {
        return { ...item, product: null, unavailable: true };
      }
    })
  );
  return { ...wishlist, items: enriched };
}

export const useWishlistStore = create((set, get) => ({
  wishlist: null,
  loading: false,

  ids: () => new Set((get().wishlist?.items || []).map((item) => String(item.productId))),
  has: (productId) => get().ids().has(String(productId)),
  reset: () => set({ wishlist: null }),

  fetchWishlist: async () => {
    set({ loading: true });
    try {
      const data = await wishlistApi.getWishlist();
      const wishlist = await enrichWishlist(data.data);
      set({ wishlist, loading: false });
      return wishlist;
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },

  add: async (productId) => {
    const data = await wishlistApi.addToWishlist(productId);
    const wishlist = await enrichWishlist(data.data);
    set({ wishlist });
    return wishlist;
  },

  remove: async (productId) => {
    const data = await wishlistApi.removeFromWishlist(productId);
    const wishlist = await enrichWishlist(data.data);
    set({ wishlist });
    return wishlist;
  },

  toggle: async (productId) => {
    if (get().has(productId)) {
      return get().remove(productId);
    }
    return get().add(productId);
  },
}));
