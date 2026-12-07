const mongoose = require("mongoose");

const connectDB = async () => {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/ecommerce_cart_db";
  try {
    const conn = await mongoose.connect(uri);

    console.log(`Cart Service database connected: ${conn.connection.host}`);
  } catch (error) {
    console.error("Database connection failed:", error.message);
    if (error.message && (error.message.includes("alert number 80") || error.message.includes("ECONNREFUSED"))) {
      console.error(
        "NOTE: If connecting to MongoDB Atlas, ensure your current public IP is whitelisted in Atlas Network Access."
      );
    }
    process.exit(1);
  }
};

module.exports = connectDB;