import { create } from "zustand";
import * as cartApi from "../api/cart";
import { getProduct } from "../api/products";
import { cartCount } from "../utils/product";

const toId = (val) => String(val?._id || val || "").trim();

async function enrichCart(cart) {
  const items = cart?.items || [];
  const enriched = await Promise.all(
    items.map(async (item) => {
      const pid = toId(item.productId);
      try {
        const res = await getProduct(pid);
        return { ...item, productId: pid, product: res.data, unavailable: false };
      } catch {
        return { ...item, productId: pid, product: null, unavailable: true };
      }
    })
  );
  return { ...cart, items: enriched };
}

export const useCartStore = create((set, get) => ({
  cart: null,
  loading: false,
  error: null,
  drawerOpen: false,
  busyIds: {},

  count: () => cartCount(get().cart),

  openDrawer: () => set({ drawerOpen: true }),
  closeDrawer: () => set({ drawerOpen: false }),
  toggleDrawer: () => set({ drawerOpen: !get().drawerOpen }),

  reset: () => set({ cart: null, error: null, drawerOpen: false, busyIds: {} }),

  fetchCart: async () => {
    set({ loading: true, error: null });
    try {
      const data = await cartApi.getCart();
      const cart = await enrichCart(data.cart);
      set({ cart, loading: false });
      return cart;
    } catch (error) {
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  addItem: async (productId, quantity = 1) => {
    const pid = toId(productId);
    if (get().busyIds[pid]) return get().cart;
    set((s) => ({ busyIds: { ...s.busyIds, [pid]: true } }));
    try {
      const data = await cartApi.addCartItem(pid, quantity);
      const cart = await enrichCart(data.cart);
      set({ cart, drawerOpen: true });
      return cart;
    } finally {
      set((s) => {
        const next = { ...s.busyIds };
        delete next[pid];
        return { busyIds: next };
      });
    }
  },

  updateItem: async (productId, quantity) => {
    const pid = toId(productId);
    if (get().busyIds[pid]) return get().cart;
    set((s) => ({ busyIds: { ...s.busyIds, [pid]: true } }));
    try {
      const data = await cartApi.updateCartItem(pid, quantity);
      const cart = await enrichCart(data.cart);
      set({ cart });
      return cart;
    } finally {
      set((s) => {
        const next = { ...s.busyIds };
        delete next[pid];
        return { busyIds: next };
      });
    }
  },

  removeItem: async (productId) => {
    const pid = toId(productId);
    if (!pid || get().busyIds[pid]) return get().cart;
    set((s) => ({ busyIds: { ...s.busyIds, [pid]: true } }));
    try {
      const data = await cartApi.removeCartItem(pid);
      const cart = await enrichCart(data.cart);
      set({ cart });
      return cart;
    } finally {
      set((s) => {
        const next = { ...s.busyIds };
        delete next[pid];
        return { busyIds: next };
      });
    }
  },

  clear: async () => {
    if (get().loading) return get().cart;
    set({ loading: true });
    try {
      const data = await cartApi.clearCart();
      const cart = await enrichCart(data.cart);
      set({ cart, loading: false });
      return cart;
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },
}));
