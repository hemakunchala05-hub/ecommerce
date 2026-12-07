const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    method: {
      type: String,
      enum: ["card", "upi", "netbanking", "cod"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "success", "failed", "refunded"],
      default: "pending",
      index: true,
    },
    provider: {
      type: String,
      enum: ["sandbox", "stripe", "razorpay", "cod"],
      default: "sandbox",
    },
    providerPaymentId: {
      type: String,
      default: null,
    },
    transactionId: {
      type: String,
      sparse: true,
      unique: true,
    },
    refundId: {
      type: String,
      default: null,
    },
    refundReason: {
      type: String,
      default: null,
    },
    webhookEventIds: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

const Payment = mongoose.model("Payment", paymentSchema);

module.exports = Payment;
