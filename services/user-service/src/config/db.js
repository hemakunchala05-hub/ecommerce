const mongoose = require("mongoose");

const connectDB = async () => {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/ecommerce_user_db";
  try {
    const conn = await mongoose.connect(uri);

    console.log(
      `User Service MongoDB connected: ${conn.connection.host}`
    );
  } catch (error) {
    console.error(
      "User Service MongoDB connection failed:",
      error.message
    );
    if (error.message && (error.message.includes("alert number 80") || error.message.includes("ECONNREFUSED"))) {
      console.error(
        "NOTE: If connecting to MongoDB Atlas, ensure your current public IP is whitelisted in Atlas Network Access."
      );
    }

    throw error;
  }
};

module.exports = connectDB;