const wishlistService = require("../services/wishlist.service");

const getWishlist = async (req, res) => {
  try {
    const wishlist = await wishlistService.getWishlist(req.user.id);
    return res.status(200).json({ success: true, data: wishlist });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to fetch wishlist",
    });
  }
};

const addToWishlist = async (req, res) => {
  try {
    const { productId } = req.body;
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "productId is required",
      });
    }
    const wishlist = await wishlistService.addToWishlist(req.user.id, productId);
    return res.status(201).json({
      success: true,
      message: "Added to wishlist",
      data: wishlist,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to add to wishlist",
    });
  }
};

const removeFromWishlist = async (req, res) => {
  try {
    const wishlist = await wishlistService.removeFromWishlist(
      req.user.id,
      req.params.productId
    );
    return res.status(200).json({
      success: true,
      message: "Removed from wishlist",
      data: wishlist,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to remove from wishlist",
    });
  }
};

module.exports = {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
};
