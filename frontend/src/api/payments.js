import { api, unwrap } from "./client";

export function initiatePayment(orderId, method) {
  return unwrap(api.post("/payments", { orderId, method }));
}

export function getMyPayments() {
  return unwrap(api.get("/payments"));
}

export function getPaymentsByOrder(orderId) {
  return unwrap(api.get(`/payments/order/${orderId}`));
}

export function getPayment(id) {
  return unwrap(api.get(`/payments/${id}`));
}

export function verifyPayment(id) {
  return unwrap(api.post(`/payments/${id}/verify`));
}

export function requestRefund(id, reason) {
  return unwrap(api.post(`/payments/${id}/refund/request`, { reason }));
}

export function getRefundRequests(status) {
  return unwrap(api.get("/payments/admin/refunds", { params: status ? { status } : {} }));
}

export function approveRefund(id, adminNote) {
  return unwrap(api.patch(`/payments/${id}/refund/approve`, { adminNote }));
}

export function rejectRefund(id, adminNote) {
  return unwrap(api.patch(`/payments/${id}/refund/reject`, { adminNote }));
}

export function reconcilePayment(id) {
  return unwrap(api.post(`/payments/admin/${id}/reconcile`));
}
