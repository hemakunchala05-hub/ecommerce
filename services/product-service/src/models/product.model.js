const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    pname: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    brand: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      index: true,
    },
    // Available stock (kept as 'stock' for backward compatibility across services)
    stock: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Stock must be a whole number",
      },
    },
    reservedStock: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Reserved stock must be a whole number",
      },
    },
    soldStock: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Sold stock must be a whole number",
      },
    },
    lowStockThreshold: {
      type: Number,
      default: 5,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Low stock threshold must be a whole number",
      },
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    imageUrl: {
      type: String,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Engagement metrics for trending & recommendations
    viewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    cartAddCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    purchaseCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Local semantic embedding vector (all-MiniLM-L6-v2, 384 dims)
    embedding: {
      type: [Number],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Maintain invariant: Total stock = Available + Reserved + Sold
productSchema.virtual("availableStock").get(function () {
  return this.stock;
});

productSchema.virtual("totalStock").get(function () {
  return (this.stock || 0) + (this.reservedStock || 0) + (this.soldStock || 0);
});

productSchema.index({
  pname: "text",
  brand: "text",
  type: "text",
  description: "text",
  tags: "text",
});

module.exports = mongoose.model("Product", productSchema);
