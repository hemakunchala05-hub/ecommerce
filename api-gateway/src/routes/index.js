const express = require("express");
const axios = require("axios");

const router = express.Router();

const USER_SERVICE_URL =
  process.env.USER_SERVICE_URL || "http://localhost:5001";

// ===============================
// USER SERVICE - REGISTER
// ===============================

router.post("/register", async (req, res) => {
    console.log("🔥 Gateway /users/register HIT");
    console.log("📦 Gateway body:", req.body);
    console.log("🔗 User service URL:", USER_SERVICE_URL);

    try {
        console.log("🚀 Gateway → User Service");

        const response = await axios.post(
            `${USER_SERVICE_URL}/register`,
            req.body,
            { timeout: 10000 }
        );

        console.log("✅ User Service responded:", response.status);
        console.log("📨 Response:", response.data);

        return res
            .status(response.status)
            .json(response.data);

    } catch (error) {
        console.log(
            "❌ Register error:",
            error.response?.data || error.message
        );

        if (error.response) {
            return res
                .status(error.response.status)
                .json(error.response.data);
        }

        return res.status(503).json({
            success: false,
            message: "User service is unavailable"
        });
    }
});


// ===============================
// USER SERVICE - LOGIN
// ===============================

router.post("/login", async (req, res) => {
    console.log("🔥 Gateway /users/login HIT");
    console.log("📦 Gateway body:", req.body);
    console.log("🔗 User service URL:", USER_SERVICE_URL);

    try {
        console.log("🚀 Gateway → User Service");

        const response = await axios.post(
            `${USER_SERVICE_URL}/login`,
            req.body,
            { timeout: 10000 }
        );

        console.log("✅ User Service responded:", response.status);
        console.log("📨 Response:", response.data);

        return res
            .status(response.status)
            .json(response.data);

    } catch (error) {
        console.log(
            "❌ Login error:",
            error.response?.data || error.message
        );

        if (error.response) {
            return res
                .status(error.response.status)
                .json(error.response.data);
        }

        return res.status(503).json({
            success: false,
            message: "User service is unavailable"
        });
    }
});

// Get User Profile
router.get("/profile", async (req, res) => {
  try {
    const response = await axios.get(
      `${USER_SERVICE_URL}/profile`,
      {
        headers: {
          Authorization: req.headers.authorization
        },
        timeout: 10000
      }
    );

    res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res
        .status(error.response.status)
        .json(error.response.data);
    }

    res.status(503).json({
      success: false,
      message: "User service is unavailable"
    });
  }
});

// Update User Profile
router.put("/profile", async (req, res) => {
  try {
    const response = await axios.put(
      `${USER_SERVICE_URL}/profile`,
      req.body,
      {
        headers: {
          Authorization: req.headers.authorization
        },
        timeout: 10000
      }
    );

    res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res
        .status(error.response.status)
        .json(error.response.data);
    }

    res.status(503).json({
      success: false,
      message: "User service is unavailable"
    });
  }
});

// Wishlist endpoints
router.get("/wishlist", async (req, res) => {
  try {
    const response = await axios.get(`${USER_SERVICE_URL}/wishlist`, {
      headers: { Authorization: req.headers.authorization },
      timeout: 10000,
    });
    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) return res.status(error.response.status).json(error.response.data);
    return res.status(503).json({ success: false, message: "User service is unavailable" });
  }
});

router.post("/wishlist", async (req, res) => {
  try {
    const response = await axios.post(`${USER_SERVICE_URL}/wishlist`, req.body, {
      headers: { Authorization: req.headers.authorization },
      timeout: 10000,
    });
    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) return res.status(error.response.status).json(error.response.data);
    return res.status(503).json({ success: false, message: "User service is unavailable" });
  }
});

router.delete("/wishlist/:productId", async (req, res) => {
  try {
    const response = await axios.delete(
      `${USER_SERVICE_URL}/wishlist/${req.params.productId}`,
      {
        headers: { Authorization: req.headers.authorization },
        timeout: 10000,
      }
    );
    return res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) return res.status(error.response.status).json(error.response.data);
    return res.status(503).json({ success: false, message: "User service is unavailable" });
  }
});

module.exports = router;