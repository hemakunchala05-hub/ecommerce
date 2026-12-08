const {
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
} = require("../services/payment.service");

const initiatePaymentController = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader.split(" ")[1];
    const { orderId, method } = req.body;

    if (!orderId || !method) {
      return res.status(400).json({
        success: false,
        message: "Order ID and payment method are required",
      });
    }

    const payment = await initiatePayment(orderId, req.user.id, token, method);

    return res.status(201).json({
      success: true,
      message: "Payment initiated successfully",
      data: payment,
    });
  } catch (error) {
    console.error("Initiate payment error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to initiate payment",
    });
  }
};

const verifyPaymentController = async (req, res) => {
  try {
    const payment = await verifyPayment(req.params.id, req.user.id);

    return res.status(200).json({
      success: true,
      message: `Payment status is ${payment.status}`,
      data: payment,
    });
  } catch (error) {
    console.error("Verify payment error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to verify payment",
    });
  }
};

const requestRefundController = async (req, res) => {
  try {
    const { reason } = req.body;

    const payment = await requestRefund(
      req.params.id,
      req.user.id,
      reason
    );

    return res.status(201).json({
      success: true,
      message: "Refund request submitted for admin approval",
      data: payment,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });
  }
};

const getRefundRequestsController = async (req, res) => {
  try {
    const requests = await getRefundRequests(req.query?.status);

    return res.status(200).json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });
  }
};

const approveRefundController = async (req, res) => {
  try {
    const { adminNote } = req.body || {};

    const payment = await approveRefund(
      req.params.id,
      req.user.id,
      adminNote || ""
    );

    return res.status(200).json({
      success: true,
      message: payment.simulated
        ? "Refund approved and simulated in sandbox mode"
        : "Refund approved and processed",
      data: payment,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });
  }
};

const rejectRefundController = async (req, res) => {
  try {
    const { adminNote } = req.body || {};

    const payment = await rejectRefund(
      req.params.id,
      req.user.id,
      adminNote
    );

    return res.status(200).json({
      success: true,
      message: "Refund request rejected",
      data: payment,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });
  }
};

const reconcilePaymentController = async (req, res) => {
  try {
    const payment = await reconcilePayment(req.params.id);
    return res.status(200).json({
      success: true,
      message: "Payment reconciliation completed",
      data: payment,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to reconcile payment",
    });
  }
};

const stripeWebhookController = async (req, res) => {
  try {
    const signature = req.headers["stripe-signature"];
    const result = await processStripeWebhook(req.rawBody, signature);

    return res.status(200).json({
      received: true,
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Stripe webhook error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Stripe webhook processing failed",
    });
  }
};

const sandboxWebhookController = async (req, res) => {
  try {
    const signature = req.headers["x-webhook-signature"];
    const payment = await processSandboxWebhook(req.rawBody || req.body, signature);

    return res.status(200).json({
      received: true,
      success: true,
      data: payment,
    });
  } catch (error) {
    console.error("Sandbox webhook error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Sandbox webhook processing failed",
    });
  }
};

const webhookController = async (req, res) => {
  if (req.headers["stripe-signature"]) {
    return stripeWebhookController(req, res);
  }
  if (process.env.NODE_ENV !== "production" && req.headers["x-webhook-signature"]) {
    return sandboxWebhookController(req, res);
  }
  return res.status(401).json({
    success: false,
    message: "Missing valid webhook signature",
  });
};

const getUserPaymentsController = async (req, res) => {
  try {
    const payments = await getUserPayments(req.user.id);
    return res.status(200).json({
      success: true,
      count: payments.length,
      data: payments,
    });
  } catch (error) {
    console.error("Get user payments error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve payments",
    });
  }
};

const getPaymentsByOrderController = async (req, res) => {
  try {
    const payments = await getPaymentsByOrderId(req.params.orderId, req.user.id);
    return res.status(200).json({
      success: true,
      count: payments.length,
      data: payments,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to retrieve order payments",
    });
  }
};

const getPaymentByIdController = async (req, res) => {
  try {
    const payment = await getPaymentById(req.params.id, req.user.id);
    return res.status(200).json({
      success: true,
      data: payment,
    });
  } catch (error) {
    console.error("Get payment error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to retrieve payment",
    });
  }
};

module.exports = {
  initiatePaymentController,
  verifyPaymentController,
  requestRefundController,
  getRefundRequestsController,
  approveRefundController,
  rejectRefundController,
  reconcilePaymentController,
  stripeWebhookController,
  sandboxWebhookController,
  webhookController,
  getUserPaymentsController,
  getPaymentsByOrderController,
  getPaymentByIdController,
};
