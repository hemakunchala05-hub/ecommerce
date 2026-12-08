const express = require("express");
const axios = require("axios");

const router = express.Router();

const PAYMENT_SERVICE_URL =
  process.env.PAYMENT_SERVICE_URL || "http://localhost:5006";

const forwardPayment = (method, pathBuilder, timeout = 15000, { rawBody = false } = {}) => async (req, res) => {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }
    if (req.headers["x-webhook-signature"]) {
      headers["x-webhook-signature"] = req.headers["x-webhook-signature"];
    }
    if (req.headers["stripe-signature"]) {
      headers["stripe-signature"] = req.headers["stripe-signature"];
    }

    const config = {
      method,
      url: `${PAYMENT_SERVICE_URL}${pathBuilder(req)}`,
      params: req.query,
      headers,
      timeout,
    };

    if (["post", "put", "patch"].includes(method)) {
      if (rawBody && req.rawBody) {
        headers["content-type"] = req.headers["content-type"] || "application/json";
        config.data = req.rawBody;
      } else {
        config.data = req.body;
      }
    }

    const response = await axios(config);
    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    const status = error.code === "ECONNABORTED" ? 504 : 503;
    return res.status(status).json({
      success: false,
      message:
        status === 504
          ? "Payment Service timed out"
          : "Payment Service is unavailable",
    });
  }
};

router.post("/webhook/stripe", forwardPayment("post", () => "/payments/webhook/stripe", 15000, { rawBody: true }));
router.post("/webhook/sandbox", forwardPayment("post", () => "/payments/webhook/sandbox", 15000, { rawBody: true }));
router.post("/webhook", forwardPayment("post", () => "/payments/webhook", 15000, { rawBody: true }));

router.get("/admin/refunds", forwardPayment("get", () => "/payments/admin/refunds"));
router.post("/admin/:id/reconcile", forwardPayment("post", (req) => `/payments/admin/${req.params.id}/reconcile`));

router.post("/", forwardPayment("post", () => "/payments"));
router.get("/", forwardPayment("get", () => "/payments"));
router.get("/order/:orderId", forwardPayment("get", (req) => `/payments/order/${req.params.orderId}`));
router.get("/:id", forwardPayment("get", (req) => `/payments/${req.params.id}`));
router.post("/:id/verify", forwardPayment("post", (req) => `/payments/${req.params.id}/verify`));

router.post("/:id/refund/request", forwardPayment("post", (req) => `/payments/${req.params.id}/refund/request`));
router.patch("/:id/refund/approve", forwardPayment("patch", (req) => `/payments/${req.params.id}/refund/approve`));
router.patch("/:id/refund/reject", forwardPayment("patch", (req) => `/payments/${req.params.id}/refund/reject`));

module.exports = router;
