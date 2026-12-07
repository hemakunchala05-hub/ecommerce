const axios = require("axios");
const mongoose = require("mongoose");
const Payment = require("../models/payment.model");
const providerAdapter = require("./payment-provider.adapter");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const ORDER_SERVICE_URL =
  process.env.ORDER_SERVICE_URL || "http://localhost:5005";
const PRODUCT_SERVICE_URL =
  process.env.PRODUCT_SERVICE_URL || "http://localhost:5004";
const NOTIFICATION_SERVICE_URL =
  process.env.NOTIFICATION_SERVICE_URL || "http://localhost:5007";

const getInternalHeaders = () => ({
  "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET,
});

const updateOrderStatusSafe = async (orderId, payload) => {
  try {
    await axios.patch(
      `${ORDER_SERVICE_URL}/orders/${orderId}/status`,
      payload,
      { headers: getInternalHeaders(), timeout: 10000 }
    );
  } catch (err) {
    console.warn(`Order status update (${payload.status}) warning:`, err.message);
  }
};

const dispatchNotificationSafe = async (payload) => {
  try {
    await axios.post(
      `${NOTIFICATION_SERVICE_URL}/internal/events`,
      payload,
      { headers: getInternalHeaders(), timeout: 5000 }
    );
  } catch (err) {
    console.warn("Notification dispatch warning:", err.message);
  }
};

// Initiate a payment for an order
const initiatePayment = async (orderId, userId, token, method) => {
  if (!["card", "upi", "netbanking", "cod"].includes(method)) {
    throw createError("Invalid payment method", 400);
  }

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw createError("Invalid order ID", 400);
  }

  let response;
  try {
    response = await axios.get(`${ORDER_SERVICE_URL}/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    });
  } catch (error) {
    if (error.response?.status) {
      throw createError(
        error.response.data?.message || "Unable to retrieve order",
        error.response.status
      );
    }
    throw createError("Order Service is unavailable", 503);
  }

  const order = response.data.data;
  if (!order || String(order.userId) !== String(userId)) {
    throw createError("Order not found", 404);
  }

  if (["cancelled", "refunded", "delivered"].includes(order.status)) {
    throw createError(`Cannot pay for an order with status '${order.status}'`, 400);
  }

  const existingPayment = await Payment.findOne({
    orderId: order._id,
    userId,
    status: { $in: ["pending", "success"] },
  });

  if (existingPayment) {
    throw createError(
      "A pending or successful payment already exists for this order",
      409
    );
  }

  const payment = new Payment({
    orderId: order._id,
    userId,
    amount: order.totalAmount,
    method,
    status: "pending",
  });

  const session = await providerAdapter.createProviderSession({
    paymentId: payment._id,
    orderId: order._id,
    amount: payment.amount,
    method,
  });

  payment.provider = session.provider;
  payment.providerPaymentId = session.providerPaymentId;
  await payment.save();

  if (method === "cod") {
    await updateOrderStatusSafe(order._id, {
      status: "confirmed",
      paymentId: String(payment._id),
      paymentStatus: "pending",
      note: "Cash on Delivery confirmed",
    });

    try {
      await axios.post(
        `${PRODUCT_SERVICE_URL}/internal/inventory/commit`,
        { orderId: String(order._id), userId: String(userId) },
        { headers: getInternalHeaders(), timeout: 10000 }
      );
    } catch (err) {
      console.warn("Inventory commit for COD warning:", err.message);
    }

    await dispatchNotificationSafe({
      userId: String(userId),
      type: "payment_update",
      paymentId: String(payment._id),
      orderId: String(order._id),
      amount: payment.amount,
      status: "pending",
      method: "cod",
      message: "Order placed successfully with Cash on Delivery.",
    });
  } else {
    await updateOrderStatusSafe(order._id, {
      status: "payment_processing",
      paymentId: String(payment._id),
      paymentStatus: "pending",
      note: `Payment initiated via ${method}`,
    });
  }

  return {
    ...payment.toObject(),
    ...(session.clientSecret ? { clientSecret: session.clientSecret } : {}),
  };
};

// Server-side payment verification (adapter / webhook)
const verifyPayment = async (
  paymentId,
  userId,
  { status, transactionId, eventId } = {}
) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  const query = { _id: paymentId };
  if (userId) {
    query.userId = userId;
  }

  const payment = await Payment.findOne(query);
  if (!payment) {
    throw createError("Payment not found", 404);
  }

  if (!["success", "failed"].includes(status)) {
    throw createError("Invalid verification status. Must be 'success' or 'failed'", 400);
  }

  // Webhook event deduplication
  if (eventId && payment.webhookEventIds.includes(String(eventId))) {
    return payment;
  }

  // Idempotent return if already in target state
  if (payment.status === status) {
    return payment;
  }

  if (payment.status === "refunded") {
    throw createError("Cannot modify a refunded payment", 400);
  }

  if (payment.status === "success" && status === "failed") {
    throw createError("Cannot mark an already succeeded payment as failed", 409);
  }

  if (status === "success") {
    // Prevent reusing someone else's transactionId
    const txId = transactionId || `txn_${payment._id}_${Date.now()}`;
    const dupTx = await Payment.findOne({ transactionId: txId, _id: { $ne: payment._id } });
    if (dupTx) {
      throw createError("Duplicate transactionId", 409);
    }

    payment.status = "success";
    payment.transactionId = txId;
    if (eventId) payment.webhookEventIds.push(String(eventId));
    await payment.save();

    await updateOrderStatusSafe(payment.orderId, {
      status: "confirmed",
      paymentId: String(payment._id),
      paymentStatus: "success",
      note: `Payment verified (${txId})`,
    });

    try {
      await axios.post(
        `${PRODUCT_SERVICE_URL}/internal/inventory/commit`,
        { orderId: String(payment.orderId), userId: String(payment.userId) },
        { headers: getInternalHeaders(), timeout: 10000 }
      );
    } catch (err) {
      console.error("Inventory commit failed on payment success:", err.message);
    }

    await dispatchNotificationSafe({
      userId: String(payment.userId),
      type: "payment_update",
      paymentId: String(payment._id),
      orderId: String(payment.orderId),
      amount: payment.amount,
      status: "success",
      transactionId: payment.transactionId,
      message: `Payment of $${payment.amount} succeeded for order #${payment.orderId}`,
    });

    return payment;
  }

  // Failed payment path
  payment.status = "failed";
  if (eventId) payment.webhookEventIds.push(String(eventId));
  await payment.save();

  try {
    await axios.post(
      `${PRODUCT_SERVICE_URL}/internal/inventory/release`,
      { orderId: String(payment.orderId), userId: String(payment.userId) },
      { headers: getInternalHeaders(), timeout: 10000 }
    );
  } catch (err) {
    console.warn("Inventory release on failed payment warning:", err.message);
  }

  await updateOrderStatusSafe(payment.orderId, {
    status: "payment_failed",
    paymentId: String(payment._id),
    paymentStatus: "failed",
    note: "Payment verification failed; inventory released",
  });

  await dispatchNotificationSafe({
    userId: String(payment.userId),
    type: "payment_update",
    paymentId: String(payment._id),
    orderId: String(payment.orderId),
    amount: payment.amount,
    status: "failed",
    message: `Payment of $${payment.amount} failed for order #${payment.orderId}`,
  });

  return payment;
};

// Handle webhook with signature verification & idempotency
const processWebhook = async (payload, signature) => {
  const { paymentId, status, transactionId, eventId } = payload || {};

  if (!paymentId || !status) {
    throw createError("paymentId and status are required in webhook payload", 400);
  }

  const isSignatureValid = providerAdapter.verifyWebhookSignature(payload, signature);
  if (!isSignatureValid) {
    throw createError("Invalid webhook signature", 401);
  }

  return verifyPayment(paymentId, null, { status, transactionId, eventId });
};

// Refund a payment
const refundPayment = async (paymentId, userId, reason) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  const query = { _id: paymentId };
  if (userId) {
    query.userId = userId;
  }

  const payment = await Payment.findOne(query);
  if (!payment) {
    throw createError("Payment not found", 404);
  }

  if (payment.status === "refunded") {
    return payment; // Idempotent duplicate refund guard
  }

  if (payment.status !== "success") {
    throw createError("Only successful payments can be refunded", 400);
  }

  await updateOrderStatusSafe(payment.orderId, {
    status: "refund_pending",
    paymentId: String(payment._id),
    paymentStatus: "refund_pending",
    note: `Refund initiated: ${reason || "Customer request"}`,
  });

  const providerRefund = await providerAdapter.processRefundWithProvider({ payment });

  payment.status = "refunded";
  payment.refundId = providerRefund.refundId;
  payment.refundReason = reason || "User request";
  await payment.save();

  await updateOrderStatusSafe(payment.orderId, {
    status: "refunded",
    paymentId: String(payment._id),
    paymentStatus: "refunded",
    note: `Refund completed (${providerRefund.refundId})`,
  });

  await dispatchNotificationSafe({
    userId: String(payment.userId),
    type: "payment_update",
    paymentId: String(payment._id),
    orderId: String(payment.orderId),
    amount: payment.amount,
    status: "refunded",
    message: `Refund of $${payment.amount} processed for order #${payment.orderId}. Reason: ${payment.refundReason}`,
  });

  return payment;
};

const getUserPayments = async (userId) => {
  return Payment.find({ userId }).sort({ createdAt: -1 });
};

const getPaymentsByOrderId = async (orderId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw createError("Invalid order ID", 400);
  }
  return Payment.find({ orderId, userId }).sort({ createdAt: -1 });
};

const getPaymentById = async (paymentId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }
  const payment = await Payment.findOne({ _id: paymentId, userId });
  if (!payment) {
    throw createError("Payment not found", 404);
  }
  return payment;
};

module.exports = {
  initiatePayment,
  verifyPayment,
  processWebhook,
  refundPayment,
  getUserPayments,
  getPaymentsByOrderId,
  getPaymentById,
};
