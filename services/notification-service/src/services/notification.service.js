// Phase 6: Write your Email/SMS sending service (e.g. Nodemailer, Twilio, SendGrid) here

const nodemailer = require("nodemailer");
const Notification = require("../models/notification.model");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createTransporter = () => {
  const isDummyUser =
    !process.env.EMAIL_USER ||
    process.env.EMAIL_USER === "mock_user" ||
    process.env.EMAIL_USER.includes("example.com");

  if (isDummyUser || !process.env.EMAIL_PASS) {
    return null; // Development / test simulation mode
  }

  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

// Create a notification and send its email
const sendNotification = async ({
  userId,
  recipient,
  type,
  subject,
  message,
}) => {
  const notification = await Notification.create({
    userId,
    recipient: recipient.toLowerCase().trim(),
    type,
    subject,
    message,
    status: "pending",
  });

  const transporter = createTransporter();

  if (!transporter) {
    // Simulated email delivery in development mode
    console.log(
      `[SIMULATED-EMAIL] To: ${recipient} | Subject: "${subject}" | Message: "${message}"`
    );
    notification.status = "sent";
    notification.sentAt = new Date();
    await notification.save();
    return notification;
  }

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: recipient,
      subject,
      text: message,
    });

    notification.status = "sent";
    notification.sentAt = new Date();
    await notification.save();

    return notification;
  } catch (error) {
    console.warn(
      "[NOTIFICATION-SERVICE] Email delivery failed; in-app notification preserved:",
      error.responseCode || error.code || "SMTP_ERROR",
      error.message
    );
    notification.status = "failed";
    await notification.save();

    return notification;
  }
};

// Handle internal microservice event
const handleInternalEvent = async (eventData) => {
  const { userId, type, orderId, paymentId, amount, status, message, recipient } = eventData;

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

  const targetRecipient = recipient || `customer-${userId}@example.com`;

  return sendNotification({
    userId,
    recipient: targetRecipient,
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
  const notification = await Notification.findOne({
    _id: notificationId,
    userId,
  });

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
