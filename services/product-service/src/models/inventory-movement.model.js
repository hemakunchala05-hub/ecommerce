const mongoose = require("mongoose");

const inventoryMovementSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["initial", "restock", "adjustment", "reserve", "release", "commit", "expire"],
      required: true,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
    },
    previousAvailable: {
      type: Number,
      required: true,
    },
    newAvailable: {
      type: Number,
      required: true,
    },
    previousReserved: {
      type: Number,
      default: 0,
    },
    newReserved: {
      type: Number,
      default: 0,
    },
    orderId: {
      type: String,
      default: null,
      index: true,
    },
    userId: {
      type: String,
      default: null,
    },
    reason: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("InventoryMovement", inventoryMovementSchema);
