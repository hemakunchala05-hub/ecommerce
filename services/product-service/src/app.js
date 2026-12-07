

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const productRoutes = require("./routes/product.routes");
const inventoryRoutes = require("./routes/inventory.routes");
const authenticateInternalService = require("./middlewares/internal-auth.middleware");
const recommendationController = require("./controllers/recommendation.controller");
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(morgan("dev"));


// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Product Service is running",
  });
});

// Product routes
app.use("/products", productRoutes);
app.use("/internal/inventory", inventoryRoutes);
app.post("/internal/recommendations/activity", authenticateInternalService, recommendationController.handleInternalActivity);
app.post("/internal/recommendations/order-completed", authenticateInternalService, recommendationController.handleInternalOrderCompleted);

app.use((err, req, res, next) => {
  console.error("[PRODUCT-SERVICE ERROR]", err.stack || err.message);
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

module.exports = app;
