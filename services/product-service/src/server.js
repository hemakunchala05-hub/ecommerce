
require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { expireStaleReservations } = require("./services/inventory.service");

const PORT = process.env.PORT || 5004;
const EXPIRATION_INTERVAL_MS = Number(process.env.RESERVATION_SWEEP_MS || 30000);

const startServer = async () => {
  try {
    await connectDB();

    const interval = setInterval(() => {
      expireStaleReservations().catch((err) => {
        console.error("Reservation expiration sweep error:", err.message);
      });
    }, EXPIRATION_INTERVAL_MS);
    interval.unref();

    app.listen(PORT, () => {
      console.log(`Product Service running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start Product Service:", error.message);
    process.exit(1);
  }
};

startServer();

