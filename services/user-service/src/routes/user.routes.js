// Phase 1: Define your User routes h// Phase 1: Define your User routes here


const express = require("express");


const {
    registerUser,
    loginUser,
    verifyEmail,
    resendVerification,
    getProfile,
    updateProfile
} = require("../controllers/user.controller");

const wishlistController = require("../controllers/wishlist.controller");
const authMiddleware = require("../middlewares/auth.middleware");
const authenticateUser = require("../middlewares/auth.middleware");

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/verify-email", verifyEmail);
router.post("/resend-verification", resendVerification);
router.get("/profile", authMiddleware, getProfile);
router.put("/profile", authenticateUser, updateProfile);

router.get("/wishlist", authenticateUser, wishlistController.getWishlist);
router.post("/wishlist", authenticateUser, wishlistController.addToWishlist);
router.delete("/wishlist/:productId", authenticateUser, wishlistController.removeFromWishlist);

module.exports = router;