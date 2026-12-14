const axios = require("axios");
const mongoose = require("mongoose");
const Order = require("../models/order.model");
const { emitOrderUpdate } = require("../utils/socket");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const USER_SERVICE_URL = process.env.USER_SERVICE_URL || "http://localhost:5001";
const CART_SERVICE_URL = process.env.CART_SERVICE_URL || "http://localhost:5002";
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || "http://localhost:5004";
const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL || "http://localhost:5006";
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:5007";

const VALID_TRANSITIONS = {
  pending: ["payment_processing", "confirmed", "payment_failed", "cancelled"],
  payment_processing: ["confirmed", "payment_failed", "cancelled"],
  payment_failed: ["payment_processing", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled", "refund_pending", "refunded"],
  processing: ["shipped", "cancelled", "refund_pending", "refunded"],
  shipped: ["delivered", "refund_pending"],
  delivered: ["refund_pending", "refunded"],
  refund_pending: ["refunded"],
  cancelled: [],
  refunded: []
};

const CANCELLABLE_STATUSES = ["pending", "payment_processing", "payment_failed", "confirmed", "processing"];

const recordOrderCooccurrenceAsync = (order) => {
  if (!process.env.INTERNAL_SERVICE_SECRET) return;
  axios
    .post(
      `${PRODUCT_SERVICE_URL}/internal/recommendations/order-completed`,
      {
        orderId: String(order._id),
        userId: String(order.userId),
        items: order.items.map((i) => ({ productId: i.productId })),
      },
      {
        headers: { "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET },
        timeout: 5000,
      }
    )
    .catch((err) => {
      console.warn("Order co-occurrence sync warning:", err.message);
    });
};

const sendOrderNotificationAsync = (userId, type, payload) => {
  if (!process.env.INTERNAL_SERVICE_SECRET) return;
  axios
    .post(
      `${NOTIFICATION_SERVICE_URL}/internal/events`,
      {
        userId: String(userId),
        type,
        ...payload,
      },
      {
        headers: { "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET },
        timeout: 5000,
      }
    )
    .catch((err) => {
      console.warn("Order notification warning:", err.message);
    });
};

// Create an order from the user's cart
const createOrder = async (userId, token, idempotencyKey = null) => {
  if (idempotencyKey) {
    const existingOrder = await Order.findOne({ userId, idempotencyKey });
    if (existingOrder) {
      return existingOrder;
    }
  }

  const orderId = new mongoose.Types.ObjectId();
  let reservationAttempted = false;
  let orderSaved = false;

  try {
    // 1. Fetch the user's cart
    const cartResponse = await axios.get(`${CART_SERVICE_URL}/cart`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    });

    const cart = cartResponse.data.cart;
    if (!cart || !Array.isArray(cart.items) || cart.items.length === 0) {
      throw createError("Your cart is empty", 400);
    }

    // 2. Fetch product details and validate stock & live prices
    const orderItems = [];
    let totalAmount = 0;

    for (const item of cart.items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw createError("Invalid product quantity", 400);
      }

      const productResponse = await axios.get(
        `${PRODUCT_SERVICE_URL}/products/${item.productId}`,
        { timeout: 10000 }
      );

      const product =
        productResponse.data?.data ||
        productResponse.data?.product ||
        productResponse.data;

      if (!product) {
        throw createError(`Product ${item.productId} was not found`, 404);
      }

      if (item.quantity > product.stock) {
        throw createError(
          `Insufficient stock for ${product.pname || item.productId}`,
          409
        );
      }

      const unitPrice = product.discount
        ? Number((product.price * (1 - product.discount / 100)).toFixed(2))
        : product.price;

      orderItems.push({
        productId: product._id,
        pname: product.pname,
        quantity: item.quantity,
        price: unitPrice,
      });

      totalAmount += unitPrice * item.quantity;
    }

    totalAmount = Number(totalAmount.toFixed(2));

    // 3. Reserve stock atomically in Product Service
    reservationAttempted = true;
    await axios.post(
      `${PRODUCT_SERVICE_URL}/internal/inventory/reserve`,
      {
        orderId: String(orderId),
        userId: String(userId),
        items: orderItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      },
      {
        headers: {
          "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET,
        },
        timeout: 10000,
      }
    );

    // 4. Create order with the same ID as reservation
    const order = await Order.create({
      _id: orderId,
      userId,
      items: orderItems,
      totalAmount,
      status: "pending",
      statusHistory: [
        {
          status: "pending",
          note: "Order created and inventory reserved",
          updatedAt: new Date(),
        },
      ],
      idempotencyKey: idempotencyKey || undefined,
    });

    orderSaved = true;

    // 5. Clear cart only after successful order creation
    try {
      await axios.delete(`${CART_SERVICE_URL}/cart`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      });
    } catch (cartError) {
      console.error("Order created, but cart clearing failed:", cartError.message);
    }

    // 6. Emit real-time Socket.IO event after DB persistence
    emitOrderUpdate(userId, "order:created", {
      orderId: String(order._id),
      status: order.status,
      totalAmount: order.totalAmount,
      updatedAt: order.updatedAt,
    });

    // 7. Notify notification service (with customer's real email when available)
    let recipientEmail;
    try {
      const profileRes = await axios.get(`${USER_SERVICE_URL}/profile`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 3000,
      });
      recipientEmail = profileRes.data?.user?.email;
    } catch {
      /* fallback to notification service default */
    }

    sendOrderNotificationAsync(userId, "order_confirmation", {
      orderId: String(order._id),
      totalAmount: order.totalAmount,
      itemCount: order.items.length,
      ...(recipientEmail ? { recipient: recipientEmail } : {}),
    });

    return order;
  } catch (error) {
    if (reservationAttempted && !orderSaved) {
      try {
        await axios.post(
          `${PRODUCT_SERVICE_URL}/internal/inventory/release`,
          {
            orderId: String(orderId),
            userId: String(userId),
          },
          {
            headers: {
              "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET,
            },
            timeout: 10000,
          }
        );
      } catch (rollbackError) {
        if (rollbackError.response?.status !== 404) {
          console.error(
            "Stock rollback failed. Manual reconciliation may be required:",
            rollbackError.message
          );
          throw createError(
            "Checkout failed and stock rollback needs reconciliation",
            500
          );
        }
      }
    }

    if (error.statusCode) {
      throw error;
    }

    if (error.response) {
      throw createError(
        error.response.data?.message || "A dependent service failed",
        error.response.status || 503
      );
    }

    throw createError(error.message || "Failed to create order", 503);
  }
};

// Cancel an order and release reserved stock
const cancelOrder = async (orderId, userId, reason = "") => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw createError("Invalid order ID", 400);
  }

  const query = { _id: orderId };
  if (userId) {
    query.userId = userId;
  }

  const order = await Order.findOne(query);
  if (!order) {
    throw createError("Order not found", 404);
  }

  if (order.status === "cancelled") {
    return order; // Idempotent
  }

  if (!CANCELLABLE_STATUSES.includes(order.status)) {
    throw createError(`Cannot cancel an order with status '${order.status}'`, 400);
  }

  // Attempt to release un-committed inventory reservation
  try {
    await axios.post(
      `${PRODUCT_SERVICE_URL}/internal/inventory/release`,
      {
        orderId: String(order._id),
        userId: String(order.userId),
      },
      {
        headers: {
          "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET,
        },
        timeout: 10000,
      }
    );
  } catch (releaseErr) {
    if (releaseErr.response?.status !== 404 && releaseErr.response?.status !== 409) {
      console.warn("Stock release on cancel warning:", releaseErr.message);
    }
  }

  const cleanReason = typeof reason === "string" ? reason.trim() : "";
  order.status = "cancelled";
  if (cleanReason) {
    order.cancellationReason = cleanReason;
  }
  order.statusHistory.push({
    status: "cancelled",
    note: cleanReason ? `Cancelled by user: ${cleanReason}` : "Order cancelled by user",
    updatedAt: new Date(),
  });
  await order.save();

  emitOrderUpdate(order.userId, "order:status_updated", {
    orderId: String(order._id),
    status: order.status,
    updatedAt: order.updatedAt,
  });

  sendOrderNotificationAsync(order.userId, "order_status_update", {
    orderId: String(order._id),
    status: "cancelled",
    message: `Your order #${order._id} has been cancelled.`,
  });

  return order;
};

// Update order status with strict state-machine validation
const updateOrderStatus = async (orderId, rawStatus, metadata = {}) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw createError("Invalid order ID", 400);
  }

  const status = String(rawStatus || "").trim().toLowerCase();
  if (!Order.ORDER_STATUSES.includes(status)) {
    throw createError(`Invalid status '${rawStatus}'`, 400);
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw createError("Order not found", 404);
  }

  if (order.status === status) {
    return order; // Idempotent
  }

  const allowedNext = VALID_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(status)) {
    throw createError(
      `Invalid status transition from '${order.status}' to '${status}'`,
      400
    );
  }

  order.status = status;
  if (metadata.paymentId) order.paymentId = String(metadata.paymentId);
  if (metadata.paymentStatus) order.paymentStatus = String(metadata.paymentStatus);

  order.statusHistory.push({
    status,
    note: metadata.note || `Order status updated to ${status}`,
    updatedAt: new Date(),
  });

  await order.save();

  // Persist first, emit Socket.IO update second!
  emitOrderUpdate(order.userId, "order:status_updated", {
    orderId: String(order._id),
    status: order.status,
    paymentStatus: order.paymentStatus,
    updatedAt: order.updatedAt,
  });

  if (status === "confirmed") {
    recordOrderCooccurrenceAsync(order);
  }

  if (["confirmed", "shipped", "delivered", "cancelled", "refunded", "payment_failed"].includes(status)) {
    sendOrderNotificationAsync(order.userId, "order_status_update", {
      orderId: String(order._id),
      status,
      message: `Your order #${order._id} is now ${status.replace(/_/g, " ")}.`,
    });
  }

  return order;
};




// Get all orders belonging to the logged-in user
const getUserOrders = async (userId) => {
  return Order.find({ userId }).sort({ createdAt: -1 });
};

// Get one order, only if it belongs to the user
const getOrderById = async (orderId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw createError("Invalid order ID", 400);
  }

  const order = await Order.findOne({
    _id: orderId,
    userId,
  });

  if (!order) {
    throw createError("Order not found", 404);
  }

  return order;
};

// Admin: list all orders with optional status filter
const getAllOrdersAdmin = async ({ status, page = 1, limit = 25 } = {}) => {
  const filter = {};
  if (status) {
    filter.status = String(status).toLowerCase();
  }
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const safePage = Math.max(1, Number(page) || 1);

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    Order.countDocuments(filter),
  ]);

  return { orders, total, page: safePage, limit: safeLimit };
};

// Admin: aggregate sales & order analytics from real DB records
const getOrderAnalytics = async () => {
  const [statusBreakdown, revenueAgg, dailySales] = await Promise.all([
    Order.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } },
    ]),
    Order.aggregate([
      {
        $match: {
          status: { $in: ["confirmed", "processing", "shipped", "delivered"] },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$totalAmount" },
          paidOrders: { $sum: 1 },
          averageOrderValue: { $avg: "$totalAmount" },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          status: { $in: ["confirmed", "processing", "shipped", "delivered"] },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          orders: { $sum: 1 },
          revenue: { $sum: "$totalAmount" },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 30 },
    ]),
  ]);

  const totalOrders = statusBreakdown.reduce((acc, row) => acc + row.count, 0);
  const rev = revenueAgg[0] || { totalRevenue: 0, paidOrders: 0, averageOrderValue: 0 };

  return {
    totalOrders,
    paidOrders: rev.paidOrders,
    totalRevenue: Number((rev.totalRevenue || 0).toFixed(2)),
    averageOrderValue: Number((rev.averageOrderValue || 0).toFixed(2)),
    statusDistribution: statusBreakdown.reduce((map, row) => {
      map[row._id] = { count: row.count, amount: Number(row.amount.toFixed(2)) };
      return map;
    }, {}),
    salesTrends: dailySales,
  };
};

// Internal: verify whether a user has a confirmed/delivered purchase containing productId
const hasUserPurchasedProduct = async (userId, productId) => {
  if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(productId)) {
    return false;
  }
  const match = await Order.exists({
    userId,
    "items.productId": productId,
    status: { $in: ["confirmed", "processing", "shipped", "delivered"] },
  });
  return Boolean(match);
};

module.exports = {
  createOrder,
  cancelOrder,
  updateOrderStatus,
  getUserOrders,
  getOrderById,
  getAllOrdersAdmin,
  getOrderAnalytics,
  hasUserPurchasedProduct,
  VALID_TRANSITIONS,
};
