const mongoose = require("mongoose");
const Product = require("../models/product.model");
const UserActivity = require("../models/user-activity.model");
const OrderCooccurrence = require("../models/order-cooccurrence.model");
const { cosineSimilarity } = require("../utils/embeddings");

const CACHE_TTL_MS = Number(process.env.RECOMMENDATION_CACHE_TTL_MS || 60000);
const cache = {
  trending: { data: null, expiresAt: 0 },
};

const invalidateRecommendationCache = () => {
  cache.trending = { data: null, expiresAt: 0 };
};

const ACTION_WEIGHTS = {
  view: 1,
  search: 1.5,
  cart_add: 3,
  purchase: 5,
};

const COMPLEMENTARY_CATEGORY_MAP = {
  necklaces: ["earrings", "bracelets", "rings"],
  earrings: ["necklaces", "bracelets", "rings"],
  rings: ["bracelets", "earrings", "necklaces"],
  bracelets: ["rings", "necklaces", "earrings"],
  laptops: ["accessories", "bags", "electronics", "audio"],
  electronics: ["accessories", "audio", "cables"],
  shoes: ["apparel", "socks", "sportswear", "accessories"],
  smartphones: ["accessories", "audio", "cases", "chargers"],
};

const createError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const validateId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid product ID", 400);
  }
};

const stripEmbedding = (doc) => {
  if (!doc) return doc;
  const { embedding, ...rest } = doc;
  return rest;
};

/**
 * 1. Similar Products: category, brand, price proximity, tag overlap, semantic similarity.
 */
const getSimilarProducts = async (productId, limit = 6) => {
  validateId(productId);
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 6));

  const target = await Product.findById(productId).select("+embedding").lean();
  if (!target) {
    throw createError("Product not found", 404);
  }

  const candidates = await Product.find({
    _id: { $ne: target._id },
    stock: { $gt: 0 },
    isActive: { $ne: false },
  })
    .select("+embedding")
    .lean();

  const targetTags = new Set((target.tags || []).map((t) => t.toLowerCase()));

  const scored = candidates.map((cand) => {
    const categoryScore =
      cand.type && target.type && cand.type.toLowerCase() === target.type.toLowerCase()
        ? 1
        : 0;

    const brandScore =
      cand.brand && target.brand && cand.brand.toLowerCase() === target.brand.toLowerCase()
        ? 1
        : 0;

    const maxPrice = Math.max(target.price || 1, cand.price || 1);
    const priceScore = 1 - Math.min(1, Math.abs((target.price || 0) - (cand.price || 0)) / maxPrice);

    const candTags = new Set((cand.tags || []).map((t) => t.toLowerCase()));
    let tagScore = 0;
    if (targetTags.size > 0 || candTags.size > 0) {
      let intersection = 0;
      for (const t of targetTags) {
        if (candTags.has(t)) intersection++;
      }
      const union = new Set([...targetTags, ...candTags]).size;
      tagScore = union > 0 ? intersection / union : 0;
    }

    const semanticScore = Math.max(
      0,
      cosineSimilarity(target.embedding, cand.embedding)
    );

    const similarityScore =
      0.30 * categoryScore +
      0.15 * brandScore +
      0.15 * priceScore +
      0.15 * tagScore +
      0.25 * semanticScore;

    return {
      ...stripEmbedding(cand),
      recommendationMeta: {
        type: "similar_products",
        score: Number(similarityScore.toFixed(4)),
      },
    };
  });

  scored.sort((a, b) => b.recommendationMeta.score - a.recommendationMeta.score);
  return scored.slice(0, safeLimit);
};

/**
 * 2. Frequently Bought Together: co-occurrence support, confidence, lift + explicit fallback.
 */
const getFrequentlyBoughtTogether = async (productId, limit = 5) => {
  validateId(productId);
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 5));

  const target = await Product.findById(productId).lean();
  if (!target) {
    throw createError("Product not found", 404);
  }

  const targetObjId = new mongoose.Types.ObjectId(productId);
  const totalOrders = await OrderCooccurrence.countDocuments();
  const ordersWithTarget = await OrderCooccurrence.find({
    productIds: targetObjId,
  }).lean();

  if (totalOrders > 0 && ordersWithTarget.length > 0) {
    const coCountMap = new Map();
    for (const order of ordersWithTarget) {
      for (const pid of order.productIds) {
        const key = String(pid);
        if (key !== String(productId)) {
          coCountMap.set(key, (coCountMap.get(key) || 0) + 1);
        }
      }
    }

    if (coCountMap.size > 0) {
      const coProductIds = Array.from(coCountMap.keys());
      const [coProducts, individualCounts] = await Promise.all([
        Product.find({ _id: { $in: coProductIds }, stock: { $gt: 0 }, isActive: { $ne: false } }).lean(),
        OrderCooccurrence.aggregate([
          { $unwind: "$productIds" },
          {
            $match: {
              productIds: {
                $in: coProductIds.map((id) => new mongoose.Types.ObjectId(id)),
              },
            },
          },
          { $group: { _id: "$productIds", count: { $sum: 1 } } },
        ]),
      ]);

      const countBMap = new Map(
        individualCounts.map((c) => [String(c._id), c.count])
      );
      const countA = ordersWithTarget.length;

      const ranked = coProducts.map((prod) => {
        const pid = String(prod._id);
        const countAB = coCountMap.get(pid) || 0;
        const countB = countBMap.get(pid) || countAB;
        const support = countAB / totalOrders;
        const confidence = countAB / countA;
        const probB = countB / totalOrders;
        const lift = probB > 0 ? confidence / probB : 1;

        return {
          ...stripEmbedding(prod),
          recommendationMeta: {
            type: "frequently_bought_together",
            source: "co-occurrence",
            coPurchaseCount: countAB,
            support: Number(support.toFixed(4)),
            confidence: Number(confidence.toFixed(4)),
            lift: Number(lift.toFixed(4)),
          },
        };
      });

      ranked.sort(
        (a, b) =>
          b.recommendationMeta.confidence - a.recommendationMeta.confidence ||
          b.recommendationMeta.lift - a.recommendationMeta.lift
      );

      return {
        source: "co-occurrence",
        recommendations: ranked.slice(0, safeLimit),
      };
    }
  }

  // Sensible fallback for small datasets: complementary categories / same brand, explicitly flagged
  const targetTypeLower = (target.type || "").toLowerCase();
  const complementaryTypes = COMPLEMENTARY_CATEGORY_MAP[targetTypeLower] || [];

  const fallbackFilter = {
    _id: { $ne: target._id },
    stock: { $gt: 0 },
  };

  if (complementaryTypes.length > 0) {
    fallbackFilter.$or = [
      { type: { $in: complementaryTypes.map((t) => new RegExp(`^${t}$`, "i")) } },
      { brand: target.brand, type: { $ne: target.type } },
    ];
  }

  let fallbackProducts = await Product.find(fallbackFilter)
    .sort({ purchaseCount: -1, rating: -1 })
    .limit(safeLimit)
    .lean();

  if (fallbackProducts.length === 0) {
    fallbackProducts = await Product.find({
      _id: { $ne: target._id },
      stock: { $gt: 0 },
    })
      .sort({ purchaseCount: -1, rating: -1 })
      .limit(safeLimit)
      .lean();
  }

  return {
    source: "category_fallback",
    recommendations: fallbackProducts.map((p) => ({
      ...stripEmbedding(p),
      recommendationMeta: {
        type: "frequently_bought_together",
        source: "category_fallback",
      },
    })),
  };
};

/**
 * 3. Trending Products: weighted scoring across recent purchases, cart additions, views, and recency.
 */
const getTrendingProducts = async (limit = 10) => {
  const safeLimit = Math.min(30, Math.max(1, Number(limit) || 10));

  if (cache.trending.data && Date.now() < cache.trending.expiresAt) {
    return cache.trending.data.slice(0, safeLimit);
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [products, recentActivities] = await Promise.all([
    Product.find({ stock: { $gt: 0 }, isActive: { $ne: false } }).lean(),
    UserActivity.find({
      createdAt: { $gte: sevenDaysAgo },
      productId: { $ne: null },
    }).lean(),
  ]);

  const now = Date.now();
  const recentScoreMap = new Map();

  for (const act of recentActivities) {
    const pid = String(act.productId);
    const ageHours = Math.max(0, (now - new Date(act.createdAt).getTime()) / 3600000);
    const decay = 1 / (1 + ageHours / 24);
    const baseWeight = act.weight || ACTION_WEIGHTS[act.action] || 1;
    recentScoreMap.set(pid, (recentScoreMap.get(pid) || 0) + baseWeight * decay);
  }

  const scored = products.map((p) => {
    const pid = String(p._id);
    const recentScore = recentScoreMap.get(pid) || 0;
    const engagementScore =
      (p.purchaseCount || 0) * 5 +
      (p.cartAddCount || 0) * 3 +
      (p.viewCount || 0) * 1;
    const ageDays = Math.max(0, (now - new Date(p.createdAt || now).getTime()) / 86400000);
    const freshnessBoost = Math.max(0, 5 - ageDays * 0.2);

    const trendScore = recentScore * 2 + engagementScore * 0.5 + freshnessBoost;

    return {
      ...stripEmbedding(p),
      recommendationMeta: {
        type: "trending_products",
        trendScore: Number(trendScore.toFixed(4)),
        recentActivityScore: Number(recentScore.toFixed(4)),
      },
    };
  });

  scored.sort((a, b) => b.recommendationMeta.trendScore - a.recommendationMeta.trendScore);

  cache.trending = {
    data: scored,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return scored.slice(0, safeLimit);
};

/**
 * 4. Personalized Recommendations: user profile from views, searches, cart adds, purchases + new-user fallback.
 */
const getPersonalizedRecommendations = async (userId, limit = 10) => {
  const safeLimit = Math.min(30, Math.max(1, Number(limit) || 10));

  if (!userId) {
    const trending = await getTrendingProducts(safeLimit);
    return {
      strategy: "new_user_trending_fallback",
      fallbackUsed: true,
      recommendations: trending,
    };
  }

  const activities = await UserActivity.find({ userId: String(userId) })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  if (activities.length === 0) {
    const trending = await getTrendingProducts(safeLimit);
    return {
      strategy: "new_user_trending_fallback",
      fallbackUsed: true,
      recommendations: trending,
    };
  }

  // Build weighted user profile across categories, brands, tags, and semantic centroid
  const catWeights = new Map();
  const brandWeights = new Map();
  const tagWeights = new Map();
  const purchasedIds = new Set();
  const interactedProductIds = [];

  for (const act of activities) {
    const w = act.weight || ACTION_WEIGHTS[act.action] || 1;
    if (act.category) {
      const k = act.category.toLowerCase();
      catWeights.set(k, (catWeights.get(k) || 0) + w);
    }
    if (act.brand) {
      const k = act.brand.toLowerCase();
      brandWeights.set(k, (brandWeights.get(k) || 0) + w);
    }
    if (Array.isArray(act.tags)) {
      for (const t of act.tags) {
        const k = t.toLowerCase();
        tagWeights.set(k, (tagWeights.get(k) || 0) + w);
      }
    }
    if (act.productId) {
      interactedProductIds.push({ id: String(act.productId), weight: w });
      if (act.action === "purchase") {
        purchasedIds.add(String(act.productId));
      }
    }
  }

  const allProducts = await Product.find({ stock: { $gt: 0 } })
    .select("+embedding")
    .lean();
  const productMap = new Map(allProducts.map((p) => [String(p._id), p]));

  // Compute weighted user semantic embedding centroid
  let centroid = null;
  let totalVecWeight = 0;
  for (const item of interactedProductIds) {
    const prod = productMap.get(item.id);
    if (prod && Array.isArray(prod.embedding) && prod.embedding.length > 0) {
      if (!centroid) {
        centroid = new Array(prod.embedding.length).fill(0);
      }
      for (let i = 0; i < prod.embedding.length; i++) {
        centroid[i] += prod.embedding[i] * item.weight;
      }
      totalVecWeight += item.weight;
    }
  }
  if (centroid && totalVecWeight > 0) {
    centroid = centroid.map((v) => v / totalVecWeight);
  }

  const maxCat = Math.max(1, ...catWeights.values());
  const maxBrand = Math.max(1, ...brandWeights.values());
  const maxTag = Math.max(1, ...tagWeights.values());

  const scored = allProducts.map((p) => {
    const pid = String(p._id);
    const catScore = p.type ? (catWeights.get(p.type.toLowerCase()) || 0) / maxCat : 0;
    const brandScore = p.brand ? (brandWeights.get(p.brand.toLowerCase()) || 0) / maxBrand : 0;

    let tagScore = 0;
    if (Array.isArray(p.tags) && p.tags.length > 0) {
      let sum = 0;
      for (const t of p.tags) {
        sum += (tagWeights.get(t.toLowerCase()) || 0) / maxTag;
      }
      tagScore = Math.min(1, sum / p.tags.length);
    }

    const semanticScore = centroid ? Math.max(0, cosineSimilarity(centroid, p.embedding)) : 0;
    const repeatPenalty = purchasedIds.has(pid) ? 0.5 : 1;

    const score =
      (0.35 * catScore + 0.2 * brandScore + 0.15 * tagScore + 0.3 * semanticScore) *
      repeatPenalty;

    return {
      ...stripEmbedding(p),
      recommendationMeta: {
        type: "personalized",
        score: Number(score.toFixed(4)),
        alreadyPurchased: purchasedIds.has(pid),
      },
    };
  });

  scored.sort((a, b) => b.recommendationMeta.score - a.recommendationMeta.score);

  return {
    strategy: "content_based_profile",
    fallbackUsed: false,
    recommendations: scored.slice(0, safeLimit),
  };
};

/**
 * Track user interaction (view, cart_add, purchase) for trending & personalization.
 */
const trackActivity = async ({ userId, productId, action, query }) => {
  if (!userId || !action || !ACTION_WEIGHTS[action]) {
    throw createError("Valid userId and action are required", 400);
  }

  let product = null;
  if (productId) {
    validateId(productId);
    product = await Product.findById(productId).lean();
    if (!product) {
      throw createError("Product not found", 404);
    }

    if (action === "view") {
      await Product.updateOne({ _id: productId }, { $inc: { viewCount: 1 } });
    } else if (action === "cart_add") {
      await Product.updateOne({ _id: productId }, { $inc: { cartAddCount: 1 } });
    }
  }

  const activity = await UserActivity.create({
    userId: String(userId),
    productId: product ? product._id : null,
    action,
    category: product?.type || null,
    brand: product?.brand || null,
    tags: product?.tags || [],
    query: query || null,
    weight: ACTION_WEIGHTS[action],
  });

  invalidateRecommendationCache();
  return activity;
};

/**
 * Record completed/confirmed order products for Frequently Bought Together & user purchase history.
 */
const recordOrderCooccurrence = async ({ orderId, userId, items }) => {
  if (!orderId || !userId || !Array.isArray(items) || items.length === 0) {
    throw createError("orderId, userId, and items are required", 400);
  }

  const uniqueProductIds = Array.from(
    new Set(items.map((i) => String(i.productId)).filter((id) => mongoose.isValidObjectId(id)))
  );

  if (uniqueProductIds.length === 0) {
    throw createError("No valid productIds in order", 400);
  }

  await OrderCooccurrence.updateOne(
    { orderId: String(orderId) },
    {
      $setOnInsert: {
        orderId: String(orderId),
        userId: String(userId),
        productIds: uniqueProductIds,
      },
    },
    { upsert: true }
  );

  // Record purchase activities for personalized recommendations
  const products = await Product.find({ _id: { $in: uniqueProductIds } }).lean();
  const entries = products.map((p) => ({
    userId: String(userId),
    productId: p._id,
    action: "purchase",
    category: p.type,
    brand: p.brand,
    tags: p.tags || [],
    weight: ACTION_WEIGHTS.purchase,
  }));

  if (entries.length > 0) {
    await UserActivity.insertMany(entries);
  }

  invalidateRecommendationCache();
  return { recorded: true, productCount: uniqueProductIds.length };
};

module.exports = {
  getSimilarProducts,
  getFrequentlyBoughtTogether,
  getTrendingProducts,
  getPersonalizedRecommendations,
  trackActivity,
  recordOrderCooccurrence,
  invalidateRecommendationCache,
};
