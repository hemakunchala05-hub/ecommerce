import { create } from "zustand";
import * as cartApi from "../api/cart";
import { getProduct } from "../api/products";
import { cartCount } from "../utils/product";

async function enrichCart(cart) {
  const items = cart?.items || [];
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
  return { ...cart, items: enriched };
}

export const useCartStore = create((set, get) => ({
  cart: null,
  loading: false,
  error: null,
  drawerOpen: false,

  count: () => cartCount(get().cart),

  openDrawer: () => set({ drawerOpen: true }),
  closeDrawer: () => set({ drawerOpen: false }),
  toggleDrawer: () => set({ drawerOpen: !get().drawerOpen }),

  reset: () => set({ cart: null, error: null, drawerOpen: false }),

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
    const data = await cartApi.addCartItem(productId, quantity);
    const cart = await enrichCart(data.cart);
    set({ cart, drawerOpen: true });
    return cart;
  },

  updateItem: async (productId, quantity) => {
    const data = await cartApi.updateCartItem(productId, quantity);
    const cart = await enrichCart(data.cart);
    set({ cart });
    return cart;
  },

  removeItem: async (productId) => {
    const data = await cartApi.removeCartItem(productId);
    const cart = await enrichCart(data.cart);
    set({ cart });
    return cart;
  },

  clear: async () => {
    const data = await cartApi.clearCart();
    const cart = await enrichCart(data.cart);
    set({ cart });
    return cart;
  },
}));
