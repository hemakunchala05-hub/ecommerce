const reviewService = require("../services/review.service");

const createReview = async (req, res) => {
  try {
    const result = await reviewService.createReview({
      productId: req.params.id,
      userId: req.user.id,
      userEmail: req.user.email,
      rating: req.body.rating,
      comment: req.body.comment,
    });
    return res.status(201).json({
      success: true,
      message: "Review submitted successfully",
      data: result,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to submit review",
    });
  }
};

const getProductReviews = async (req, res) => {
  try {
    const data = await reviewService.getProductReviews(
      req.params.id,
      req.query.page,
      req.query.limit
    );
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to retrieve reviews",
    });
  }
};

const getAnalyticsOverview = async (req, res) => {
  try {
    const data = await reviewService.getProductAnalyticsOverview();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve analytics overview",
    });
  }
};

module.exports = {
  createReview,
  getProductReviews,
  getAnalyticsOverview,
};
