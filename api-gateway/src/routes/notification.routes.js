const express = require("express");
const axios = require("axios");

const router = express.Router();

const NOTIFICATION_SERVICE_URL =
  process.env.NOTIFICATION_SERVICE_URL || "http://localhost:5007";

const forwardNotification = (method, pathBuilder, timeout = 10000) => async (req, res) => {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }

    const config = {
      method,
      url: `${NOTIFICATION_SERVICE_URL}${pathBuilder(req)}`,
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
          ? "Notification Service timed out"
          : "Notification Service is unavailable",
    });
  }
};

// Send a notification
router.post("/", forwardNotification("post", () => "/notifications"));

// Get notification history
router.get("/", forwardNotification("get", () => "/notifications"));

// Get a specific notification
router.get("/:id", forwardNotification("get", (req) => `/notifications/${req.params.id}`));

module.exports = router;
