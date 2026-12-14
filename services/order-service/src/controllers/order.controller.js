const {
  createOrder,
  cancelOrder,
  updateOrderStatus,
  getUserOrders,
  getOrderById,
  getAllOrdersAdmin,
  getOrderAnalytics,
  hasUserPurchasedProduct,
} = require("../services/order.service");

const createOrderController = async (req, res) => {
  try {
    const token = req.headers.authorization.split(" ")[1];
    const idempotencyKey =
      req.headers["x-idempotency-key"] || req.body?.idempotencyKey || null;

    const order = await createOrder(req.user.id, token, idempotencyKey);

    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      data: order,
    });
  } catch (error) {
    console.error("Create order error:", error.message);

    return res.status(error.response?.status || error.statusCode || 500).json({
      success: false,
      message:
        error.response?.data?.message ||
        error.message ||
        "Failed to create order",
    });
  }
};

const cancelOrderController = async (req, res) => {
  try {
    const order = await cancelOrder(req.params.id, req.user.id, req.body?.reason);

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully",
      data: order,
    });
  } catch (error) {
    console.error("Cancel order error:", error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to cancel order",
    });
  }
};

const updateOrderStatusController = async (req, res) => {
  try {
    const { status, paymentId, paymentStatus, note } = req.body;
    if (!status) {
      return res.status(400).json({
        success: false,
        message: "Status is required",
      });
    }

    const order = await updateOrderStatus(req.params.id, status, {
      paymentId,
      paymentStatus,
      note,
    });

    return res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      data: order,
    });
  } catch (error) {
    console.error("Update order status error:", error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to update order status",
    });
  }
};

const getUserOrdersController = async (req, res) => {
  try {
    const orders = await getUserOrders(req.user.id);

    return res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    console.error("Get user orders error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve orders",
    });
  }
};

const getOrderByIdController = async (req, res) => {
  try {
    const order = await getOrderById(req.params.id, req.user.id);

    return res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error("Get order error:", error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to retrieve order",
    });
  }
};

const getAllOrdersAdminController = async (req, res) => {
  try {
    const result = await getAllOrdersAdmin(req.query);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve orders",
    });
  }
};

const getOrderAnalyticsController = async (req, res) => {
  try {
    const data = await getOrderAnalytics();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to compute order analytics",
    });
  }
};

const checkPurchaseController = async (req, res) => {
  try {
    const { userId, productId } = req.query;
    const purchased = await hasUserPurchasedProduct(userId, productId);
    return res.status(200).json({ success: true, purchased });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createOrderController,
  cancelOrderController,
  updateOrderStatusController,
  getUserOrdersController,
  getOrderByIdController,
  getAllOrdersAdminController,
  getOrderAnalyticsController,
  checkPurchaseController,
};
