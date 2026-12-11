import { api, unwrap } from "./client";

export function getCart() {
  return unwrap(api.get("/cart"));
}

export function addCartItem(productId, quantity) {
  return unwrap(api.post("/cart/items", { productId, quantity }));
}

export function updateCartItem(productId, quantity) {
  return unwrap(api.put("/cart/items", { productId, quantity }));
}

export function removeCartItem(productId) {
  return unwrap(api.delete(`/cart/items/${productId}`));
}

export function clearCart() {
  return unwrap(api.delete("/cart"));
}
