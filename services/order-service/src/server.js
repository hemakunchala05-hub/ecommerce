require("dotenv").config();

const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");
const { initSocket } = require("./utils/socket");

const PORT = process.env.PORT || 5005;

const startServer = async () => {
  try {
    await connectDB();

    const server = http.createServer(app);
    initSocket(server);

    server.listen(PORT, () => {
      console.log(`Order Service (with Socket.IO) running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Order Service startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
