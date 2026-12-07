const express = require("express");
const axios = require("axios");

const router = express.Router();

const CART_SERVICE_URL =
  process.env.CART_SERVICE_URL || "http://localhost:5002";

// Get user's cart
router.get("/", async (req, res) => {
  try {
    const response = await axios.get(
      `${CART_SERVICE_URL}/cart`,
      {
        headers: {
          Authorization: req.headers.authorization,
        },
        timeout: 10000,
      }
    );

    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }

    return res.status(503).json({
      success: false,
      message: "Cart service is unavailable",
    });
  }
});

// Add item to cart
router.post("/items", async (req, res) => {
  try {
    const response = await axios.post(
      `${CART_SERVICE_URL}/cart/items`,
      req.body,
      {
        headers: {
          Authorization: req.headers.authorization,
        },
        timeout: 10000,
      }
    );

    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }

    return res.status(503).json({
      success: false,
      message: "Cart service is unavailable",
    });
  }
});

// Update cart item quantity
router.put("/items", async (req, res) => {
  try {
    const response = await axios.put(
      `${CART_SERVICE_URL}/cart/items`,
      req.body,
      {
        headers: {
          Authorization: req.headers.authorization,
        },
        timeout: 10000,
      }
    );

    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }

    return res.status(503).json({
      success: false,
      message: "Cart service is unavailable",
    });
  }
});

// Remove item from cart
router.delete("/items/:productId", async (req, res) => {
  try {
    const response = await axios.delete(
      `${CART_SERVICE_URL}/cart/items/${req.params.productId}`,
      {
        headers: {
          Authorization: req.headers.authorization,
        },
        timeout: 10000,
      }
    );

    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }

    return res.status(503).json({
      success: false,
      message: "Cart service is unavailable",
    });
  }
});

// Clear user's cart
router.delete("/", async (req, res) => {
  try {
    const response = await axios.delete(
      `${CART_SERVICE_URL}/cart`,
      {
        headers: {
          Authorization: req.headers.authorization,
        },
        timeout: 10000,
      }
    );

    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }

    return res.status(503).json({
      success: false,
      message: "Cart service is unavailable",
    });
  }
});

module.exports = router;