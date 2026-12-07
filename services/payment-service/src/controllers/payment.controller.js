const {
  initiatePayment,
  verifyPayment,
  processWebhook,
  refundPayment,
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
    const { status, transactionId } = req.body;
    if (!status) {
      return res.status(400).json({
        success: false,
        message: "Payment status ('success' or 'failed') is required",
      });
    }

    const payment = await verifyPayment(req.params.id, req.user.id, {
      status,
      transactionId,
    });

    return res.status(200).json({
      success: true,
      message: `Payment marked as ${status}`,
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

const refundPaymentController = async (req, res) => {
  try {
    const { reason } = req.body;
    const payment = await refundPayment(req.params.id, req.user.id, reason);

    return res.status(200).json({
      success: true,
      message: "Payment refunded successfully",
      data: payment,
    });
  } catch (error) {
    console.error("Refund payment error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to process refund",
    });
  }
};

const webhookController = async (req, res) => {
  try {
    const signature = req.headers["x-webhook-signature"];
    const payment = await processWebhook(req.body, signature);

    return res.status(200).json({
      received: true,
      success: true,
      data: payment,
    });
  } catch (error) {
    console.error("Webhook processing error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Webhook processing failed",
    });
  }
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
  refundPaymentController,
  webhookController,
  getUserPaymentsController,
  getPaymentsByOrderController,
  getPaymentByIdController,
};
