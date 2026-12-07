const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

let ioInstance = null;

/**
 * Attach Socket.IO to the HTTP server with mandatory JWT authentication
 * and user-isolated room subscriptions.
 */
const initSocket = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN || "*",
      methods: ["GET", "POST"],
    },
  });

  ioInstance.use((socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith("Bearer ")
          ? socket.handshake.headers.authorization.split(" ")[1]
          : null);

      if (!authToken) {
        return next(new Error("Authentication token required"));
      }

      const decoded = jwt.verify(authToken, process.env.JWT_SECRET);
      const userId = decoded.userId || decoded.id || decoded._id;

      if (!userId) {
        return next(new Error("Invalid token claims"));
      }

      socket.user = {
        id: String(userId),
        email: decoded.email,
        role: decoded.role || "user",
      };

      return next();
    } catch (err) {
      return next(new Error("Invalid or expired token"));
    }
  });

  ioInstance.on("connection", (socket) => {
    const userRoom = `user:${socket.user.id}`;
    socket.join(userRoom);

    if (socket.user.role === "admin") {
      socket.join("admin:orders");
    }

    socket.emit("connected", {
      userId: socket.user.id,
      room: userRoom,
    });
  });

  return ioInstance;
};

/**
 * Emit an order update ONLY to the authenticated owner's room (and admin monitors).
 */
const emitOrderUpdate = (userId, event, payload) => {
  if (!ioInstance || !userId) return false;
  try {
    ioInstance.to(`user:${String(userId)}`).emit(event, payload);
    ioInstance.to("admin:orders").emit(event, payload);
    return true;
  } catch (err) {
    console.warn("Socket emit error:", err.message);
    return false;
  }
};

const getIO = () => ioInstance;

module.exports = {
  initSocket,
  emitOrderUpdate,
  getIO,
};
