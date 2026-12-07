const crypto = require("crypto");
const express = require("express");
const router = express.Router();

const authenticateUser = require("../middlewares/auth.middleware");
const authenticateInternalService = require("../middlewares/internal-auth.middleware");

const {
  createOrderController,
  cancelOrderController,
  updateOrderStatusController,
  getUserOrdersController,
  getOrderByIdController,
  getAllOrdersAdminController,
  getOrderAnalyticsController,
  checkPurchaseController,
} = require("../controllers/order.controller");

const authenticateAdmin = (req, res, next) => {
  return authenticateUser(req, res, () => {
    if (req.user && req.user.role === "admin") {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: "Access denied. Admin privileges required.",
    });
  });
};

const authenticateInternalOrAdmin = (req, res, next) => {
  const internalSecret = req.headers["x-internal-service-secret"];
  const expected = process.env.INTERNAL_SERVICE_SECRET;
  if (internalSecret && expected) {
    const a = Buffer.from(internalSecret);
    const b = Buffer.from(expected);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return next();
    }
  }
  return authenticateUser(req, res, () => {
    if (req.user && req.user.role === "admin") {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: "Access denied. Admin or internal service credentials required.",
    });
  });
};

// Internal routes (placed above /:id)
router.get("/internal/check-purchase", authenticateInternalService, checkPurchaseController);

// Admin routes (placed above /:id)
router.get("/admin/all", authenticateAdmin, getAllOrdersAdminController);
router.get("/admin/analytics", authenticateAdmin, getOrderAnalyticsController);

// Customer routes
router.post("/", authenticateUser, createOrderController);
router.get("/", authenticateUser, getUserOrdersController);
router.get("/:id", authenticateUser, getOrderByIdController);
router.put("/:id/cancel", authenticateUser, cancelOrderController);

// Internal or Admin status transition
router.patch("/:id/status", authenticateInternalOrAdmin, updateOrderStatusController);

module.exports = router;
