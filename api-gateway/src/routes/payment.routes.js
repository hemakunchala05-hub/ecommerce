const express = require("express");
const axios = require("axios");

const router = express.Router();

const PAYMENT_SERVICE_URL =
  process.env.PAYMENT_SERVICE_URL || "http://localhost:5006";

const forwardPayment = (method, pathBuilder, timeout = 15000) => async (req, res) => {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }
    if (req.headers["x-webhook-signature"]) {
      headers["x-webhook-signature"] = req.headers["x-webhook-signature"];
    }

    const config = {
      method,
      url: `${PAYMENT_SERVICE_URL}${pathBuilder(req)}`,
      params: req.query,
      headers,
      timeout,
    };

    if (["post", "put", "patch"].includes(method)) {
      config.data = req.body;
    }

    const response = await axios(config);
    return res.status(response.status).json(response.data);
  } catch (error) {
    return res.status(error.response?.status || 500).json(
      error.response?.data || {
        success: false,
        message: "Payment Service is unavailable",
      }
    );
  }
};

router.post("/webhook", forwardPayment("post", () => "/payments/webhook"));
router.post("/", forwardPayment("post", () => "/payments"));
router.get("/", forwardPayment("get", () => "/payments"));
router.get("/order/:orderId", forwardPayment("get", (req) => `/payments/order/${req.params.orderId}`));
router.get("/:id", forwardPayment("get", (req) => `/payments/${req.params.id}`));
router.post("/:id/verify", forwardPayment("post", (req) => `/payments/${req.params.id}/verify`));
router.post("/:id/refund", forwardPayment("post", (req) => `/payments/${req.params.id}/refund`));

module.exports = router;
