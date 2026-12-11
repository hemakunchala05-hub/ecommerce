import { api, unwrap } from "./client";

export function getWishlist() {
  return unwrap(api.get("/users/wishlist"));
}

export function addToWishlist(productId) {
  return unwrap(api.post("/users/wishlist", { productId }));
}

export function removeFromWishlist(productId) {
  return unwrap(api.delete(`/users/wishlist/${productId}`));
}
