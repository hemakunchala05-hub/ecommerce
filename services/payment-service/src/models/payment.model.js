const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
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
    currency: {
      type: String,
      default: "usd",
      lowercase: true,
      trim: true,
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
    mode: {
      type: String,
      enum: ["sandbox", "stripe_test", "stripe_live", "cod"],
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

    refundRequest: {
      status: {
        type: String,
        enum: ["none", "requested", "approved", "rejected", "completed"],
        default: "none",
        index: true,
      },
      reason: {
        type: String,
        default: null,
      },
      requestedAt: {
        type: Date,
        default: null,
      },
      reviewedAt: {
        type: Date,
        default: null,
      },
      reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },
      adminNote: {
        type: String,
        default: null,
      },
    },

    refundProcessing: {
      type: Boolean,
      default: false,
    },

    reconciliation: {
      orderSynced: {
        type: Boolean,
        default: false,
      },
      inventorySynced: {
        type: Boolean,
        default: false,
      },
      lastSyncError: {
        type: String,
        default: null,
      },
      lastSyncAttemptAt: {
        type: Date,
        default: null,
      },
    },

    webhookEventIds: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

paymentSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["pending", "success"] } },
  }
);

const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

module.exports = Payment;
