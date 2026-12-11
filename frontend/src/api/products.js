import { api, unwrap } from "./client";

export function listProducts() {
  return unwrap(api.get("/products"));
}

export function getProductsByType(type) {
  return unwrap(api.get("/products/type", { params: { type } }));
}

export function getProduct(id) {
  return unwrap(api.get(`/products/${id}`));
}

export function searchProducts(params) {
  return unwrap(api.get("/products/search", { params }));
}

export function autocompleteSearch(q, limit = 8) {
  return unwrap(api.get("/products/search/autocomplete", { params: { q, limit } }));
}

export function popularSearches(limit = 8) {
  return unwrap(api.get("/products/search/popular", { params: { limit } }));
}

export function searchHistory(limit = 8) {
  return unwrap(api.get("/products/search/history", { params: { limit } }));
}

export function getTrending(limit = 8) {
  return unwrap(api.get("/products/recommendations/trending", { params: { limit } }));
}

export function getPersonalized(limit = 8) {
  return unwrap(api.get("/products/recommendations/personalized", { params: { limit } }));
}

export function getSimilar(id, limit = 8) {
  return unwrap(api.get(`/products/${id}/similar`, { params: { limit } }));
}

export function getFrequentlyBoughtTogether(id, limit = 4) {
  return unwrap(api.get(`/products/${id}/frequently-bought-together`, { params: { limit } }));
}

export function trackProductView(id) {
  return unwrap(api.post(`/products/${id}/view`));
}

export function getProductReviews(id, params) {
  return unwrap(api.get(`/products/${id}/reviews`, { params }));
}

export function createReview(id, payload) {
  return unwrap(api.post(`/products/${id}/reviews`, payload));
}

export function createProduct(payload) {
  return unwrap(api.post("/products", payload));
}

export function updateProduct(id, payload) {
  return unwrap(api.put(`/products/${id}`, payload));
}

export function deleteProduct(id) {
  return unwrap(api.delete(`/products/${id}`));
}

export function getInventorySummary() {
  return unwrap(api.get("/products/inventory/summary"));
}

export function getReservedInventory() {
  return unwrap(api.get("/products/inventory/reserved"));
}

export function getLowStock() {
  return unwrap(api.get("/products/inventory/low-stock"));
}

export function getOutOfStock() {
  return unwrap(api.get("/products/inventory/out-of-stock"));
}

export function getInventoryMovements(params) {
  return unwrap(api.get("/products/inventory/movements", { params }));
}

export function getReservations(params) {
  return unwrap(api.get("/products/inventory/reservations", { params }));
}

export function expireReservations() {
  return unwrap(api.post("/products/inventory/expire-reservations"));
}

export function getProductAnalytics() {
  return unwrap(api.get("/products/analytics/overview"));
}

export function addStock(id, payload) {
  return unwrap(api.post(`/products/${id}/stock/add`, payload));
}

export function updateStock(id, payload) {
  return unwrap(api.put(`/products/${id}/stock`, payload));
}
