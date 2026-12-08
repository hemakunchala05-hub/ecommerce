
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const paymentRoutes = require("./routes/payment.routes");

const app = express();

// Middleware
app.use(cors());
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(morgan("dev"));

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Payment Service is running",
  });
});

// Routes
app.use("/payments", paymentRoutes);

app.use((err, req, res, next) => {
  console.error("[PAYMENT-SERVICE ERROR]", err.stack || err.message);
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

module.exports = app;
