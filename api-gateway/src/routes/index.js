const express = require("express");
const axios = require("axios");

const router = express.Router();

const USER_SERVICE_URL =
  process.env.USER_SERVICE_URL || "http://localhost:5001";

const forwardUser = (method, pathBuilder, timeout = 10000) => async (req, res) => {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }

    const config = {
      method,
      url: `${USER_SERVICE_URL}${pathBuilder(req)}`,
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
          ? "User service timed out"
          : "User service is unavailable",
    });
  }
};

router.post("/register", forwardUser("post", () => "/register"));
router.post("/login", forwardUser("post", () => "/login"));
router.post("/verify-email", forwardUser("post", () => "/verify-email"));
router.post("/resend-verification", forwardUser("post", () => "/resend-verification"));
router.get("/profile", forwardUser("get", () => "/profile"));
router.put("/profile", forwardUser("put", () => "/profile"));
router.get("/wishlist", forwardUser("get", () => "/wishlist"));
router.post("/wishlist", forwardUser("post", () => "/wishlist"));
router.delete("/wishlist/:productId", forwardUser("delete", (req) => `/wishlist/${req.params.productId}`));

module.exports = router;
