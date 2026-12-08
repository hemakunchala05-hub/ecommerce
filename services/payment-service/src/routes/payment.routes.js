const express = require("express");
const router = express.Router();

const authenticateUser = require("../middlewares/auth.middleware");
const requireAdmin = require("../middlewares/admin.middleware");

const {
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
} = require("../controllers/payment.controller");

// Webhook endpoints (verified via provider signature in service)
router.post("/webhook/stripe", stripeWebhookController);
router.post("/webhook/sandbox", sandboxWebhookController);
router.post("/webhook", webhookController);

// Admin endpoints (placed above /:id)
router.get("/admin/refunds", authenticateUser, requireAdmin, getRefundRequestsController);
router.post("/admin/:id/reconcile", authenticateUser, requireAdmin, reconcilePaymentController);

// Customer payment endpoints
router.post("/", authenticateUser, initiatePaymentController);
router.get("/", authenticateUser, getUserPaymentsController);
router.get("/order/:orderId", authenticateUser, getPaymentsByOrderController);
router.get("/:id", authenticateUser, getPaymentByIdController);
router.post("/:id/verify", authenticateUser, verifyPaymentController);

// Customer: submit a refund request
router.post("/:id/refund/request", authenticateUser, requestRefundController);

// Admin: approve or reject a refund
router.patch("/:id/refund/approve", authenticateUser, requireAdmin, approveRefundController);
router.patch("/:id/refund/reject", authenticateUser, requireAdmin, rejectRefundController);

module.exports = router;
