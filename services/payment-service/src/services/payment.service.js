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

const updateOrderStatusStrict = async (orderId, payload) => {
  try {
    const response = await axios.patch(
      `${ORDER_SERVICE_URL}/orders/${orderId}/status`,
      payload,
      {
        headers: getInternalHeaders(),
        timeout: 10000,
      }
    );
    return response.data;
  } catch (error) {
    throw createError(
      error.response?.data?.message || "Failed to update order status",
      error.response?.status || 503
    );
  }
};

const updateOrderStatusTracked = async (orderId, payload) => {
  try {
    await updateOrderStatusStrict(orderId, payload);
    return { ok: true, error: null };
  } catch (err) {
    console.error(`Order status sync (${payload.status}) failed for order ${orderId}:`, err.message);
    return { ok: false, error: err.message };
  }
};

const commitInventoryTracked = async (orderId, userId) => {
  try {
    await axios.post(
      `${PRODUCT_SERVICE_URL}/internal/inventory/commit`,
      { orderId: String(orderId), userId: String(userId) },
      { headers: getInternalHeaders(), timeout: 10000 }
    );
    return { ok: true, error: null };
  } catch (err) {
    console.error(`Inventory commit failed for order ${orderId}:`, err.message);
    return { ok: false, error: err.response?.data?.message || err.message };
  }
};

const releaseInventoryTracked = async (orderId, userId) => {
  try {
    await axios.post(
      `${PRODUCT_SERVICE_URL}/internal/inventory/release`,
      { orderId: String(orderId), userId: String(userId) },
      { headers: getInternalHeaders(), timeout: 10000 }
    );
    return { ok: true, error: null };
  } catch (err) {
    console.error(`Inventory release failed for order ${orderId}:`, err.message);
    return { ok: false, error: err.response?.data?.message || err.message };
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

const syncPaymentSideEffects = async (payment, targetStatus) => {
  if (targetStatus === "success") {
    const orderRes = await updateOrderStatusTracked(payment.orderId, {
      status: "confirmed",
      paymentId: String(payment._id),
      paymentStatus: "success",
      note: `Payment verified (${payment.transactionId || payment.providerPaymentId})`,
    });

    const invRes = await commitInventoryTracked(payment.orderId, payment.userId);

    const errors = [orderRes.error, invRes.error].filter(Boolean);
    payment.reconciliation = {
      orderSynced: orderRes.ok,
      inventorySynced: invRes.ok,
      lastSyncError: errors.length > 0 ? errors.join("; ") : null,
      lastSyncAttemptAt: new Date(),
    };
    await payment.save();

    if (!invRes.ok) {
      const err = createError(
        `Payment recorded, but inventory commit failed: ${invRes.error}`,
        502
      );
      err.payment = payment;
      throw err;
    }

    return { orderRes, invRes };
  }

  // Failed payment path
  const invRes = await releaseInventoryTracked(payment.orderId, payment.userId);

  const orderRes = await updateOrderStatusTracked(payment.orderId, {
    status: "payment_failed",
    paymentId: String(payment._id),
    paymentStatus: "failed",
    note: "Payment verification failed; inventory released",
  });

  const errors = [invRes.error, orderRes.error].filter(Boolean);
  payment.reconciliation = {
    orderSynced: orderRes.ok,
    inventorySynced: invRes.ok,
    lastSyncError: errors.length > 0 ? errors.join("; ") : null,
    lastSyncAttemptAt: new Date(),
  };
  await payment.save();

  if (!invRes.ok) {
    const err = createError(
      `Payment failure recorded, but inventory release failed: ${invRes.error}`,
      502
    );
    err.payment = payment;
    throw err;
  }

  return { orderRes, invRes };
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
    status: { $in: ["pending", "success"] },
  });

  if (existingPayment) {
    throw createError(
      "A pending or successful payment already exists for this order",
      409
    );
  }

  if (!["pending", "payment_failed"].includes(order.status)) {
    throw createError(`Cannot pay for an order with status '${order.status}'`, 400);
  }

  const currency = providerAdapter.getConfiguredCurrency();
  const paymentId = new mongoose.Types.ObjectId();

  const session = await providerAdapter.createProviderSession({
    paymentId,
    orderId: order._id,
    amount: order.totalAmount,
    method,
    currency,
  });

  const payment = new Payment({
    _id: paymentId,
    orderId: order._id,
    userId,
    amount: order.totalAmount,
    currency: session.currency || currency,
    method,
    status: "pending",
    provider: session.provider,
    mode: session.mode,
    providerPaymentId: session.providerPaymentId,
  });

  try {
    await payment.save();
  } catch (err) {
    if (err.code === 11000) {
      throw createError(
        "A pending or successful payment already exists for this order",
        409
      );
    }
    throw err;
  }

  if (method === "cod") {
    const orderRes = await updateOrderStatusTracked(order._id, {
      status: "confirmed",
      paymentId: String(payment._id),
      paymentStatus: "pending",
      note: "Cash on Delivery confirmed",
    });

    const invRes = await commitInventoryTracked(order._id, userId);

    const errors = [orderRes.error, invRes.error].filter(Boolean);
    payment.reconciliation = {
      orderSynced: orderRes.ok,
      inventorySynced: invRes.ok,
      lastSyncError: errors.length > 0 ? errors.join("; ") : null,
      lastSyncAttemptAt: new Date(),
    };
    await payment.save();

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
    const orderRes = await updateOrderStatusTracked(order._id, {
      status: "payment_processing",
      paymentId: String(payment._id),
      paymentStatus: "pending",
      note: `Payment initiated via ${method}`,
    });
    if (!orderRes.ok) {
      payment.reconciliation = {
        orderSynced: false,
        inventorySynced: false,
        lastSyncError: orderRes.error,
        lastSyncAttemptAt: new Date(),
      };
      await payment.save();
    }
  }

  return {
    ...payment.toObject(),
    ...(session.clientSecret ? { clientSecret: session.clientSecret } : {}),
  };
};

// Internal trusted outcome applicator (only called after provider verification / signed webhook)
const applyPaymentOutcome = async (
  payment,
  { status, transactionId, eventId } = {}
) => {
  if (!["success", "failed"].includes(status)) {
    throw createError("Invalid verification status. Must be 'success' or 'failed'", 400);
  }

  if (eventId && payment.webhookEventIds.includes(String(eventId))) {
    if (
      (payment.status === "success" || payment.status === "failed") &&
      (!payment.reconciliation?.orderSynced || !payment.reconciliation?.inventorySynced)
    ) {
      await syncPaymentSideEffects(payment, payment.status);
    }
    return payment;
  }

  if (payment.status === status) {
    if (!payment.reconciliation?.orderSynced || !payment.reconciliation?.inventorySynced) {
      await syncPaymentSideEffects(payment, status);
    }
    return payment;
  }

  if (payment.status === "refunded") {
    throw createError("Cannot modify a refunded payment", 400);
  }

  if (payment.status === "success" && status === "failed") {
    throw createError("Cannot mark an already succeeded payment as failed", 409);
  }

  if (status === "success") {
    if (!transactionId) {
      throw createError("Provider transaction ID is required for successful payment", 400);
    }

    const dupTx = await Payment.findOne({
      transactionId: String(transactionId),
      _id: { $ne: payment._id },
    });
    if (dupTx) {
      throw createError("Duplicate transactionId", 409);
    }

    const updateQuery = {
      _id: payment._id,
      status: "pending",
      ...(eventId ? { webhookEventIds: { $ne: String(eventId) } } : {}),
    };

    const updateDoc = {
      $set: {
        status: "success",
        transactionId: String(transactionId),
      },
      ...(eventId ? { $addToSet: { webhookEventIds: String(eventId) } } : {}),
    };

    const claimed = await Payment.findOneAndUpdate(updateQuery, updateDoc, {
      new: true,
    });

    if (!claimed) {
      const latest = await Payment.findById(payment._id);
      if (latest && latest.status === "success") {
        if (!latest.reconciliation?.orderSynced || !latest.reconciliation?.inventorySynced) {
          await syncPaymentSideEffects(latest, "success");
        }
        return latest;
      }
      throw createError("Payment state changed concurrently", 409);
    }

    await syncPaymentSideEffects(claimed, "success");

    await dispatchNotificationSafe({
      userId: String(claimed.userId),
      type: "payment_update",
      paymentId: String(claimed._id),
      orderId: String(claimed.orderId),
      amount: claimed.amount,
      status: "success",
      transactionId: claimed.transactionId,
      message: `Payment of ${claimed.amount} ${claimed.currency?.toUpperCase() || "USD"} succeeded for order #${claimed.orderId}`,
    });

    return claimed;
  }

  // Failed payment path
  const failQuery = {
    _id: payment._id,
    status: "pending",
    ...(eventId ? { webhookEventIds: { $ne: String(eventId) } } : {}),
  };

  const failDoc = {
    $set: { status: "failed" },
    ...(eventId ? { $addToSet: { webhookEventIds: String(eventId) } } : {}),
  };

  const claimed = await Payment.findOneAndUpdate(failQuery, failDoc, {
    new: true,
  });

  if (!claimed) {
    const latest = await Payment.findById(payment._id);
    if (latest && latest.status === "failed") {
      if (!latest.reconciliation?.orderSynced || !latest.reconciliation?.inventorySynced) {
        await syncPaymentSideEffects(latest, "failed");
      }
      return latest;
    }
    throw createError("Payment state changed concurrently", 409);
  }

  await syncPaymentSideEffects(claimed, "failed");

  await dispatchNotificationSafe({
    userId: String(claimed.userId),
    type: "payment_update",
    paymentId: String(claimed._id),
    orderId: String(claimed.orderId),
    amount: claimed.amount,
    status: "failed",
    message: `Payment of ${claimed.amount} ${claimed.currency?.toUpperCase() || "USD"} failed for order #${claimed.orderId}`,
  });

  return claimed;
};

// Customer-facing server-side verification (never accepts client-supplied status)
const verifyPayment = async (paymentId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  const payment = await Payment.findOne({ _id: paymentId, userId });
  if (!payment) {
    throw createError("Payment not found", 404);
  }

  if (payment.status === "success" || payment.status === "refunded") {
    if (
      payment.status === "success" &&
      (!payment.reconciliation?.orderSynced || !payment.reconciliation?.inventorySynced)
    ) {
      await syncPaymentSideEffects(payment, "success");
    }
    return payment;
  }

  if (payment.provider !== "stripe") {
    throw createError(
      "Direct client verification is only supported for Stripe payments; sandbox payments must be verified via signed webhook",
      400
    );
  }

  const providerStatus = await providerAdapter.retrieveProviderStatus(payment);
  if (!providerStatus) {
    throw createError("Unable to verify payment with Stripe", 503);
  }

  if (providerStatus.status === "succeeded") {
    return applyPaymentOutcome(payment, {
      status: "success",
      transactionId: providerStatus.transactionId,
    });
  }

  if (providerStatus.status === "canceled") {
    return applyPaymentOutcome(payment, {
      status: "failed",
    });
  }

  return payment;
};

// Official Stripe webhook handler (rawBody + stripe-signature)
const processStripeWebhook = async (rawBody, signature) => {
  const event = providerAdapter.constructStripeWebhookEvent(rawBody, signature);

  let targetStatus = null;
  if (event.type === "payment_intent.succeeded") {
    targetStatus = "success";
  } else if (
    event.type === "payment_intent.payment_failed" ||
    event.type === "payment_intent.canceled"
  ) {
    targetStatus = "failed";
  } else {
    return { ignored: true, eventType: event.type };
  }

  const intent = event.data?.object;
  if (!intent || !intent.id) {
    throw createError("Invalid Stripe webhook event payload", 400);
  }

  const payment = await Payment.findOne({ providerPaymentId: intent.id });
  if (!payment) {
    throw createError("Payment record not found for PaymentIntent", 404);
  }

  if (payment.provider !== "stripe") {
    throw createError("Payment provider mismatch for Stripe webhook", 400);
  }

  providerAdapter.validateStripeIntentAgainstPayment(intent, payment);

  return applyPaymentOutcome(payment, {
    status: targetStatus,
    transactionId: intent.latest_charge ? String(intent.latest_charge) : intent.id,
    eventId: event.id,
  });
};

// Controlled sandbox webhook handler (development/test only, never for Stripe payments)
const processSandboxWebhook = async (rawBodyOrPayload, signature) => {
  if (process.env.NODE_ENV === "production") {
    throw createError("Sandbox webhooks are disabled in production", 403);
  }

  const isSignatureValid = providerAdapter.verifyWebhookSignature(
    rawBodyOrPayload,
    signature
  );
  if (!isSignatureValid) {
    throw createError("Invalid webhook signature", 401);
  }

  let payload = rawBodyOrPayload;
  if (Buffer.isBuffer(rawBodyOrPayload) || typeof rawBodyOrPayload === "string") {
    try {
      payload = JSON.parse(rawBodyOrPayload.toString("utf8"));
    } catch {
      throw createError("Invalid JSON webhook payload", 400);
    }
  }

  const { paymentId, status, transactionId, eventId } = payload || {};

  if (!paymentId || !status) {
    throw createError("paymentId and status are required in webhook payload", 400);
  }

  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw createError("Payment not found", 404);
  }

  if (payment.provider !== "sandbox") {
    throw createError(
      `Sandbox webhook cannot process provider '${payment.provider}'`,
      400
    );
  }

  return applyPaymentOutcome(payment, {
    status,
    transactionId: transactionId || payment.providerPaymentId,
    eventId,
  });
};

const requestRefund = async (paymentId, userId, reason) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  if (!reason || typeof reason !== "string" || !reason.trim()) {
    throw createError("Refund reason is required", 400);
  }

  const payment = await Payment.findOne({
    _id: paymentId,
    userId,
  });

  if (!payment) {
    throw createError("Payment not found", 404);
  }

  if (payment.status !== "success") {
    throw createError("Only successful payments can be refunded", 400);
  }

  const currentRequest = payment.refundRequest?.status || "none";

  if (["requested", "approved", "completed"].includes(currentRequest)) {
    throw createError("A refund request already exists", 409);
  }

  payment.refundRequest = {
    status: "requested",
    reason: reason.trim(),
    requestedAt: new Date(),
    reviewedAt: null,
    reviewedBy: null,
    adminNote: null,
  };

  await payment.save();

  await dispatchNotificationSafe({
    userId: String(payment.userId),
    type: "payment_update",
    paymentId: String(payment._id),
    orderId: String(payment.orderId),
    amount: payment.amount,
    status: "refund_requested",
    message: "Your refund request has been submitted for admin approval.",
  });

  return payment;
};

const getRefundRequests = async (status = "requested") => {
  const allowedStatuses = ["requested", "approved", "rejected", "completed"];
  const filterStatus = allowedStatuses.includes(status) ? status : "requested";
  return Payment.find({
    "refundRequest.status": filterStatus,
  }).sort({ "refundRequest.requestedAt": 1 });
};

const syncRefundOrderStatus = async (payment, refundId) => {
  try {
    await updateOrderStatusStrict(payment.orderId, {
      status: "refund_pending",
      paymentId: String(payment._id),
      paymentStatus: "refund_pending",
      note: "Refund approved by admin",
    });
  } catch (err) {
    // Order may already be in refund_pending or refunded; proceed to final refunded sync
    if (!String(err.message).includes("Invalid status transition")) {
      throw err;
    }
  }

  await updateOrderStatusStrict(payment.orderId, {
    status: "refunded",
    paymentId: String(payment._id),
    paymentStatus: "refunded",
    note: `Refund completed (${refundId})`,
  });
};

const approveRefund = async (paymentId, adminId, adminNote = "") => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  if (!mongoose.Types.ObjectId.isValid(adminId)) {
    throw createError("Invalid admin ID", 400);
  }

  const existing = await Payment.findById(paymentId);
  if (!existing) {
    throw createError("Payment not found", 404);
  }

  if (existing.status === "refunded" && existing.refundId) {
    await syncRefundOrderStatus(existing, existing.refundId);
    return existing;
  }

  if (existing.status !== "success") {
    throw createError("Only successful payments can be refunded", 400);
  }

  const claimed = await Payment.findOneAndUpdate(
    {
      _id: paymentId,
      status: "success",
      "refundRequest.status": { $in: ["requested", "approved"] },
      refundProcessing: { $ne: true },
    },
    {
      $set: {
        refundProcessing: true,
        "refundRequest.status": "approved",
        "refundRequest.reviewedAt": new Date(),
        "refundRequest.reviewedBy": adminId,
        "refundRequest.adminNote": adminNote ? String(adminNote).trim() : "",
      },
    },
    { new: true }
  );

  if (!claimed) {
    const latest = await Payment.findById(paymentId);
    if (latest?.status === "refunded" && latest.refundId) {
      await syncRefundOrderStatus(latest, latest.refundId);
      return latest;
    }
    if (latest?.refundProcessing) {
      throw createError("Refund is already being processed", 409);
    }
    throw createError("No pending refund request found", 400);
  }

  try {
    const providerRefund = await providerAdapter.processRefundWithProvider({
      payment: claimed,
    });

    if (providerRefund.status !== "succeeded") {
      throw createError("Provider has not confirmed the refund", 502);
    }

    claimed.status = "refunded";
    claimed.refundId = providerRefund.refundId;
    claimed.refundReason = claimed.refundRequest.reason;
    claimed.refundRequest.status = "completed";
    claimed.refundProcessing = false;
    await claimed.save();

    await syncRefundOrderStatus(claimed, providerRefund.refundId);

    const simulatedLabel = providerRefund.simulated ? " (sandbox simulated)" : "";
    await dispatchNotificationSafe({
      userId: String(claimed.userId),
      type: "payment_update",
      paymentId: String(claimed._id),
      orderId: String(claimed.orderId),
      amount: claimed.amount,
      status: "refunded",
      message: `Your refund has been processed successfully${simulatedLabel}. Refund ID: ${providerRefund.refundId}`,
    });

    return {
      ...claimed.toObject(),
      simulated: Boolean(providerRefund.simulated),
    };
  } catch (err) {
    await Payment.updateOne(
      { _id: claimed._id },
      { $set: { refundProcessing: false } }
    );
    throw err;
  }
};

const rejectRefund = async (paymentId, adminId, adminNote) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  if (!mongoose.Types.ObjectId.isValid(adminId)) {
    throw createError("Invalid admin ID", 400);
  }

  if (!adminNote || typeof adminNote !== "string" || !adminNote.trim()) {
    throw createError("Rejection reason is required", 400);
  }

  const existing = await Payment.findById(paymentId);
  if (!existing) {
    throw createError("Payment not found", 404);
  }

  if (existing.status !== "success") {
    throw createError("Only successful payments can be reviewed", 400);
  }

  const updated = await Payment.findOneAndUpdate(
    {
      _id: paymentId,
      status: "success",
      "refundRequest.status": "requested",
      refundProcessing: { $ne: true },
    },
    {
      $set: {
        "refundRequest.status": "rejected",
        "refundRequest.reviewedAt": new Date(),
        "refundRequest.reviewedBy": adminId,
        "refundRequest.adminNote": adminNote.trim(),
      },
    },
    { new: true }
  );

  if (!updated) {
    throw createError("No pending refund request found", 400);
  }

  await dispatchNotificationSafe({
    userId: String(updated.userId),
    type: "payment_update",
    paymentId: String(updated._id),
    orderId: String(updated.orderId),
    amount: updated.amount,
    status: "refund_rejected",
    message: `Your refund request was rejected. Reason: ${adminNote.trim()}`,
  });

  return updated;
};

const reconcilePayment = async (paymentId) => {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw createError("Invalid payment ID", 400);
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw createError("Payment not found", 404);
  }

  if (payment.status === "success" || payment.status === "failed") {
    await syncPaymentSideEffects(payment, payment.status);
  } else if (payment.status === "refunded" && payment.refundId) {
    await syncRefundOrderStatus(payment, payment.refundId);
  }

  return Payment.findById(paymentId);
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
  processStripeWebhook,
  processSandboxWebhook,
  requestRefund,
  getRefundRequests,
  approveRefund,
  rejectRefund,
  reconcilePayment,
  getUserPayments,
  getPaymentsByOrderId,
  getPaymentById,
};
