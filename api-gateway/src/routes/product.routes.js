const express = require("express");
const axios = require("axios");

const router = express.Router();

const PRODUCT_SERVICE_URL =
  process.env.PRODUCT_SERVICE_URL || "http://localhost:5004";

const forwardProductRequest = (method, pathBuilder, timeout = 15000) => async (req, res) => {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }

    const config = {
      method,
      url: `${PRODUCT_SERVICE_URL}${pathBuilder(req)}`,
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
          ? "Product service timed out"
          : "Product service is unavailable",
    });
  }
};

// Search & Autocomplete (must stay above /:id)
router.get("/search", forwardProductRequest("get", () => "/products/search", 30000));
router.get("/search/autocomplete", forwardProductRequest("get", () => "/products/search/autocomplete"));
router.get("/search/popular", forwardProductRequest("get", () => "/products/search/popular"));
router.get("/search/history", forwardProductRequest("get", () => "/products/search/history"));

// Recommendations (must stay above /:id)
router.get("/recommendations/trending", forwardProductRequest("get", () => "/products/recommendations/trending"));
router.get("/recommendations/personalized", forwardProductRequest("get", () => "/products/recommendations/personalized"));

// Admin Inventory Management (must stay above /:id)
router.get("/inventory/summary", forwardProductRequest("get", () => "/products/inventory/summary"));
router.get("/inventory/reserved", forwardProductRequest("get", () => "/products/inventory/reserved"));
router.get("/inventory/low-stock", forwardProductRequest("get", () => "/products/inventory/low-stock"));
router.get("/inventory/out-of-stock", forwardProductRequest("get", () => "/products/inventory/out-of-stock"));
router.get("/inventory/movements", forwardProductRequest("get", () => "/products/inventory/movements"));
router.get("/inventory/reservations", forwardProductRequest("get", () => "/products/inventory/reservations"));
router.post("/inventory/expire-reservations", forwardProductRequest("post", () => "/products/inventory/expire-reservations"));
router.get("/analytics/overview", forwardProductRequest("get", () => "/products/analytics/overview"));

// Catalog, Product Recommendations & Admin Stock Actions
router.get("/", forwardProductRequest("get", () => "/products"));
router.get("/type", forwardProductRequest("get", () => "/products/type"));
router.get("/:id/similar", forwardProductRequest("get", (req) => `/products/${req.params.id}/similar`));
router.get("/:id/frequently-bought-together", forwardProductRequest("get", (req) => `/products/${req.params.id}/frequently-bought-together`));
router.post("/:id/view", forwardProductRequest("post", (req) => `/products/${req.params.id}/view`));
router.get("/:id/reviews", forwardProductRequest("get", (req) => `/products/${req.params.id}/reviews`));
router.post("/:id/reviews", forwardProductRequest("post", (req) => `/products/${req.params.id}/reviews`));
router.post("/:id/stock/add", forwardProductRequest("post", (req) => `/products/${req.params.id}/stock/add`));
router.put("/:id/stock", forwardProductRequest("put", (req) => `/products/${req.params.id}/stock`));
router.get("/:id", forwardProductRequest("get", (req) => `/products/${req.params.id}`));
router.post("/", forwardProductRequest("post", () => "/products", 30000));
router.put("/:id", forwardProductRequest("put", (req) => `/products/${req.params.id}`, 30000));
router.delete("/:id", forwardProductRequest("delete", (req) => `/products/${req.params.id}`));

module.exports = router;
