const express = require("express");
const axios = require("axios");

const router = express.Router();

const ORDER_SERVICE_URL =
  process.env.ORDER_SERVICE_URL || "http://localhost:5005";

const forwardOrder = (method, pathBuilder, timeout = 15000) => async (req, res) => {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }
    if (req.headers["x-idempotency-key"]) {
      headers["x-idempotency-key"] = req.headers["x-idempotency-key"];
    }

    const config = {
      method,
      url: `${ORDER_SERVICE_URL}${pathBuilder(req)}`,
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
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    const status = error.code === "ECONNABORTED" ? 504 : 503;
    return res.status(status).json({
      success: false,
      message:
        status === 504
          ? "Order Service timed out"
          : "Order Service is unavailable",
    });
  }
};

router.get("/admin/all", forwardOrder("get", () => "/orders/admin/all"));
router.get("/admin/analytics", forwardOrder("get", () => "/orders/admin/analytics"));
router.post("/", forwardOrder("post", () => "/orders"));
router.get("/", forwardOrder("get", () => "/orders"));
router.get("/:id", forwardOrder("get", (req) => `/orders/${req.params.id}`));
router.put("/:id/cancel", forwardOrder("put", (req) => `/orders/${req.params.id}/cancel`));
router.patch("/:id/status", forwardOrder("patch", (req) => `/orders/${req.params.id}/status`));

module.exports = router;
