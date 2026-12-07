const jwt = require("jsonwebtoken");
const recommendationService = require("../services/recommendation.service");

const extractOptionalUserId = (req) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded.userId || decoded.id || decoded._id || null;
  } catch {
    return null;
  }
};

const getSimilar = async (req, res) => {
  try {
    const data = await recommendationService.getSimilarProducts(
      req.params.id,
      req.query.limit
    );
    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to fetch similar products",
    });
  }
};

const getFrequentlyBoughtTogether = async (req, res) => {
  try {
    const result = await recommendationService.getFrequentlyBoughtTogether(
      req.params.id,
      req.query.limit
    );
    return res.status(200).json({
      success: true,
      source: result.source,
      count: result.recommendations.length,
      data: result.recommendations,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to fetch frequently bought together products",
    });
  }
};

const getTrending = async (req, res) => {
  try {
    const data = await recommendationService.getTrendingProducts(req.query.limit);
    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch trending products",
    });
  }
};

const getPersonalized = async (req, res) => {
  try {
    const userId = req.user?.id || extractOptionalUserId(req);
    const result = await recommendationService.getPersonalizedRecommendations(
      userId,
      req.query.limit
    );
    return res.status(200).json({
      success: true,
      strategy: result.strategy,
      fallbackUsed: result.fallbackUsed,
      count: result.recommendations.length,
      data: result.recommendations,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch personalized recommendations",
    });
  }
};

const trackProductView = async (req, res) => {
  try {
    const userId = req.user?.id || extractOptionalUserId(req) || "anonymous";
    const activity = await recommendationService.trackActivity({
      userId,
      productId: req.params.id,
      action: "view",
    });
    return res.status(201).json({ success: true, data: activity });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to record product view",
    });
  }
};

const handleInternalActivity = async (req, res) => {
  try {
    const activity = await recommendationService.trackActivity(req.body);
    return res.status(201).json({ success: true, data: activity });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to track activity",
    });
  }
};

const handleInternalOrderCompleted = async (req, res) => {
  try {
    const result = await recommendationService.recordOrderCooccurrence(req.body);
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to record order co-occurrence",
    });
  }
};

module.exports = {
  getSimilar,
  getFrequentlyBoughtTogether,
  getTrending,
  getPersonalized,
  trackProductView,
  handleInternalActivity,
  handleInternalOrderCompleted,
};
