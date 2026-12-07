const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/ecommerce_notification_db');
    console.log(`[NOTIFICATION-SERVICE] MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`[NOTIFICATION-SERVICE] DB Connection Error: ${error.message}`);
    if (error.message && (error.message.includes("alert number 80") || error.message.includes("ECONNREFUSED"))) {
      console.error(
        "NOTE: If connecting to MongoDB Atlas, ensure your current public IP is whitelisted in Atlas Network Access."
      );
    }
    process.exit(1);
  }
};

module.exports = connectDB;
