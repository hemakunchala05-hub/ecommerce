import { api, unwrap } from "./client";

export function createOrder(idempotencyKey) {
  return unwrap(
    api.post(
      "/orders",
      { idempotencyKey },
      { headers: { "x-idempotency-key": idempotencyKey } }
    )
  );
}

export function getMyOrders() {
  return unwrap(api.get("/orders"));
}

export function getOrder(id) {
  return unwrap(api.get(`/orders/${id}`));
}

export function cancelOrder(id, reason) {
  return unwrap(api.put(`/orders/${id}/cancel`, reason ? { reason } : {}));
}

export function getAdminOrders(params) {
  return unwrap(api.get("/orders/admin/all", { params }));
}

export function getOrderAnalytics() {
  return unwrap(api.get("/orders/admin/analytics"));
}

export function updateOrderStatus(id, payload) {
  return unwrap(api.patch(`/orders/${id}/status`, payload));
}
