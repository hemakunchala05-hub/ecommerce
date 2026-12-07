const express = require("express");
const router = express.Router();

const authenticateUser = require("../middlewares/auth.middleware");

const {
  initiatePaymentController,
  verifyPaymentController,
  refundPaymentController,
  webhookController,
  getUserPaymentsController,
  getPaymentsByOrderController,
  getPaymentByIdController,
} = require("../controllers/payment.controller");

// Webhook endpoint (verified via HMAC signature in service)
router.post("/webhook", webhookController);

// Customer payment endpoints
router.post("/", authenticateUser, initiatePaymentController);
router.get("/", authenticateUser, getUserPaymentsController);
router.get("/order/:orderId", authenticateUser, getPaymentsByOrderController);
router.get("/:id", authenticateUser, getPaymentByIdController);
router.post("/:id/verify", authenticateUser, verifyPaymentController);
router.post("/:id/refund", authenticateUser, refundPaymentController);

module.exports = router;
