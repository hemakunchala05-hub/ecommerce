const express = require("express");
const axios = require("axios");

const router = express.Router();

const CART_SERVICE_URL =
  process.env.CART_SERVICE_URL || "http://localhost:5002";

const forwardCart = (method, pathBuilder, timeout = 10000) => async (req, res) => {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }

    const config = {
      method,
      url: `${CART_SERVICE_URL}${pathBuilder(req)}`,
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
          ? "Cart service timed out"
          : "Cart service is unavailable",
    });
  }
};

router.get("/", forwardCart("get", () => "/cart"));
router.post("/items", forwardCart("post", () => "/cart/items"));
router.put("/items", forwardCart("put", () => "/cart/items"));
router.delete("/items/:productId", forwardCart("delete", (req) => `/cart/items/${req.params.productId}`));
router.delete("/", forwardCart("delete", () => "/cart"));

module.exports = router;
