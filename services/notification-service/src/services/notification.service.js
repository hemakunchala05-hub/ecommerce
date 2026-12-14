const Notification = require("../models/notification.model");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Persist an in-app notification for the signed-in customer.
const sendNotification = async ({
  userId,
  type,
  subject,
  message,
}) => {
  const notification = await Notification.create({
    userId,
    recipient: String(userId),
    channel: "in_app",
    type,
    subject,
    message,
    status: "sent",
    sentAt: new Date(),
  });
  return notification;
};

// Handle internal microservice event
const handleInternalEvent = async (eventData) => {
  const {
    userId,
    type,
    orderId,
    amount,
    status,
    message,
  } = eventData;

  let subject = "Store Notification";
  let body = message;

  if (type === "order_confirmation") {
    subject = `Order Confirmation #${orderId}`;
    body = body || `Thank you for your order! Order #${orderId} with ${eventData.itemCount || "multiple"} items (Total: $${amount}) has been received and is being processed.`;
  } else if (type === "payment_update") {
    subject = `Payment ${status ? status.toUpperCase() : "Update"} for Order #${orderId}`;
    body = body || `Your payment of $${amount} for order #${orderId} has been marked as ${status}.`;
  } else if (type === "order_status_update") {
    subject = `Order #${orderId} Update: ${status}`;
    body = body || `Your order #${orderId} status has changed to ${status}.`;
  }

  return sendNotification({
    userId,
    type,
    subject,
    message: body,
  });
};

// Retrieve notification history for a user
const getUserNotifications = async (userId) => {
  return Notification.find({ userId }).sort({ createdAt: -1 });
};

// Retrieve one notification belonging to a user
const getNotificationById = async (notificationId, userId) => {
  const notification = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      userId,
    },
    { $set: { readAt: new Date() } },
    { new: true }
  );

  if (!notification) {
    throw createError("Notification not found", 404);
  }

  return notification;
};

module.exports = {
  sendNotification,
  handleInternalEvent,
  getUserNotifications,
  getNotificationById,
};
