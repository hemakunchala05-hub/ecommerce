const mongoose = require("mongoose");

const userActivitySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
      index: true,
    },
    action: {
      type: String,
      enum: ["view", "search", "cart_add", "purchase"],
      required: true,
      index: true,
    },
    category: {
      type: String,
      default: null,
    },
    brand: {
      type: String,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
    query: {
      type: String,
      default: null,
    },
    weight: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

userActivitySchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("UserActivity", userActivitySchema);
