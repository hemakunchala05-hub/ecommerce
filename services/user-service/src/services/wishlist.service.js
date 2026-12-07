const axios = require("axios");
const mongoose = require("mongoose");
const Wishlist = require("../models/wishlist.model");

const PRODUCT_SERVICE_URL =
  process.env.PRODUCT_SERVICE_URL || "http://localhost:5004";

const createError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getWishlist = async (userId) => {
  let wishlist = await Wishlist.findOne({ userId });
  if (!wishlist) {
    wishlist = await Wishlist.create({ userId, items: [] });
  }
  return wishlist;
};

const addToWishlist = async (userId, productId) => {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw createError("Invalid product ID", 400);
  }

  // Validate product existence in Product Service
  try {
    await axios.get(`${PRODUCT_SERVICE_URL}/products/${productId}`, {
      timeout: 5000,
    });
  } catch (err) {
    if (err.response?.status === 404) {
      throw createError("Product not found", 404);
    }
    throw createError("Unable to validate product", err.response?.status || 503);
  }

  let wishlist = await Wishlist.findOne({ userId });
  if (!wishlist) {
    wishlist = await Wishlist.create({ userId, items: [] });
  }

  const alreadyExists = wishlist.items.some(
    (item) => String(item.productId) === String(productId)
  );

  if (alreadyExists) {
    throw createError("Product already in wishlist", 409);
  }

  wishlist.items.push({ productId });
  await wishlist.save();
  return wishlist;
};

const removeFromWishlist = async (userId, productId) => {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw createError("Invalid product ID", 400);
  }

  const wishlist = await Wishlist.findOne({ userId });
  if (!wishlist) {
    throw createError("Wishlist not found", 404);
  }

  const prevLen = wishlist.items.length;
  wishlist.items = wishlist.items.filter(
    (item) => String(item.productId) !== String(productId)
  );

  if (wishlist.items.length === prevLen) {
    throw createError("Product not found in wishlist", 404);
  }

  await wishlist.save();
  return wishlist;
};

module.exports = {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
};
