
const express = require("express");
const cors = require("cors");

const userRoutes = require("./routes");
const productRoutes = require("./routes/product.routes");
const cartRoutes = require("./routes/cart.routes");
const orderRoutes = require("./routes/order.routes");
const paymentRoutes = require("./routes/payment.routes");
const notificationRoutes = require("./routes/notification.routes");

const configuredOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const exactOrigins = new Set(configuredOrigins.filter((origin) => !origin.includes("*")));
const wildcardOriginPatterns = configuredOrigins
  .filter((origin) => origin.includes("*"))
  .map((origin) =>
    new RegExp(`^${origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("\\*", ".*")}$`)
  );

const isAllowedOrigin = (origin) =>
  !origin ||
  exactOrigins.has(origin) ||
  wildcardOriginPatterns.some((pattern) => pattern.test(origin));

const app = express();

app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-idempotency-key",
      "x-webhook-signature",
      "stripe-signature",
    ],
    exposedHeaders: ["x-idempotency-key"],
  })
);

// Middleware
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Routes
app.use("/users", userRoutes);
app.use("/products", productRoutes);
app.use("/cart", cartRoutes);
app.use("/orders", orderRoutes);
app.use("/payments", paymentRoutes);
app.use("/notifications", notificationRoutes);
// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "API Gateway is running",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Error handler
app.use((err, req, res, next) => {
  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({
    success: false,
    message: status === 400 ? err.message || "Bad Request" : "Internal Server Error",
  });
});

module.exports = app;
