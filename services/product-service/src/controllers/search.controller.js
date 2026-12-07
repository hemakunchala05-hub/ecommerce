const jwt = require("jsonwebtoken");
const searchService = require("../services/search.service");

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

const searchProducts = async (req, res) => {
  try {
    const userId = extractOptionalUserId(req);
    const data = await searchService.hybridSearch(req.query, userId);
    return res.status(200).json({
      success: true,
      ...data,
    });
  } catch (error) {
    console.error("Search products error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Search failed",
    });
  }
};

const autocomplete = async (req, res) => {
  try {
    const data = await searchService.getAutocompleteSuggestions(
      req.query.q,
      req.query.limit
    );
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Autocomplete failed",
    });
  }
};

const popularSearches = async (req, res) => {
  try {
    const data = await searchService.getPopularSearches(req.query.limit);
    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch popular searches",
    });
  }
};

const searchHistory = async (req, res) => {
  try {
    const data = await searchService.getUserSearchHistory(
      req.user.id,
      req.query.limit
    );
    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch search history",
    });
  }
};

module.exports = {
  searchProducts,
  autocomplete,
  popularSearches,
  searchHistory,
};
