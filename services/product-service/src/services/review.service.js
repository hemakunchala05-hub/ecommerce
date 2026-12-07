const mongoose = require("mongoose");
const Product = require("../models/product.model");
const Review = require("../models/review.model");
const inventoryService = require("./inventory.service");
const recommendationService = require("./recommendation.service");

const ORDER_SERVICE_URL =
  process.env.ORDER_SERVICE_URL || "http://localhost:5005";

const createError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const verifyUserPurchase = async (userId, productId) => {
  const url = `${ORDER_SERVICE_URL}/orders/internal/check-purchase?userId=${encodeURIComponent(
    userId
  )}&productId=${encodeURIComponent(productId)}`;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET || "",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      throw createError("Unable to verify purchase eligibility", 503);
    }

    const body = await res.json();
    return Boolean(body.purchased);
  } catch (err) {
    if (err.statusCode) throw err;
    throw createError("Order Service unavailable for purchase verification", 503);
  }
};

const recomputeProductRating = async (productId) => {
  const stats = await Review.aggregate([
    { $match: { productId: new mongoose.Types.ObjectId(productId) } },
    {
      $group: {
        _id: "$productId",
        avgRating: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]);

  const avg = stats[0] ? Number(stats[0].avgRating.toFixed(2)) : 0;
  const count = stats[0] ? stats[0].count : 0;

  await Product.updateOne(
    { _id: productId },
    { $set: { rating: avg, reviewCount: count } }
  );

  return { rating: avg, reviewCount: count };
};

const createReview = async ({ productId, userId, userEmail, rating, comment }) => {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw createError("Invalid product ID", 400);
  }

  const numRating = Number(rating);
  if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
    throw createError("Rating must be a number between 1 and 5", 400);
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw createError("Product not found", 404);
  }

  const purchased = await verifyUserPurchase(userId, productId);
  if (!purchased) {
    throw createError("Only verified purchasers can review this product", 403);
  }

  const existing = await Review.findOne({ productId, userId: String(userId) });
  if (existing) {
    throw createError("You have already reviewed this product", 409);
  }

  const review = await Review.create({
    productId,
    userId: String(userId),
    userEmail: userEmail || "",
    rating: numRating,
    comment: comment ? String(comment).trim() : "",
    verifiedPurchase: true,
  });

  const ratingStats = await recomputeProductRating(productId);

  return { review, ...ratingStats };
};

const getProductReviews = async (productId, page = 1, limit = 20) => {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw createError("Invalid product ID", 400);
  }

  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const safePage = Math.max(1, Number(page) || 1);

  const [reviews, total] = await Promise.all([
    Review.find({ productId })
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    Review.countDocuments({ productId }),
  ]);

  return { reviews, total, page: safePage, limit: safeLimit };
};

const getProductAnalyticsOverview = async () => {
  const [inventorySummary, lowStock, outOfStock, popularProducts, trendingProducts] =
    await Promise.all([
      inventoryService.getInventorySummary(),
      inventoryService.getLowStockProducts(),
      inventoryService.getOutOfStockProducts(),
      Product.find({})
        .sort({ soldStock: -1, purchaseCount: -1, rating: -1 })
        .limit(10)
        .select("pname type brand price stock soldStock rating reviewCount")
        .lean(),
      recommendationService.getTrendingProducts(10),
    ]);

  return {
    inventory: {
      totalProducts: inventorySummary.totalProducts,
      totalStock: inventorySummary.totalStock,
      totalAvailable: inventorySummary.totalAvailable,
      totalReserved: inventorySummary.totalReserved,
      totalSold: inventorySummary.totalSold,
      lowStockCount: inventorySummary.lowStockCount,
      outOfStockCount: inventorySummary.outOfStockCount,
    },
    popularProducts,
    trendingProducts,
    lowStockProducts: lowStock,
    outOfStockProducts: outOfStock,
  };
};

module.exports = {
  createReview,
  getProductReviews,
  getProductAnalyticsOverview,
};
