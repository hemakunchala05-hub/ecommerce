const mongoose = require("mongoose");

const orderCooccurrenceSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
    },
    productIds: {
      type: [mongoose.Schema.Types.ObjectId],
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("OrderCooccurrence", orderCooccurrenceSchema);
