
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const notificationRoutes = require("./routes/notification.routes");
const authenticateInternalService = require("./middlewares/internal-auth.middleware");
const { handleInternalEventController } = require("./controllers/notification.controller");
const errorHandler = require("./middlewares/error.middleware");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Notification Service is running",
  });
});

// Internal events route (not exposed via API Gateway /notifications proxy)
app.post("/internal/events", authenticateInternalService, handleInternalEventController);

// Routes
app.use("/notifications", notificationRoutes);

app.use(errorHandler);

module.exports = app;

