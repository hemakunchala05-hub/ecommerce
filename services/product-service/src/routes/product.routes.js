const express = require("express");
const router = express.Router();

const productController = require("../controllers/product.controller");
const inventoryController = require("../controllers/inventory.controller");
const searchController = require("../controllers/search.controller");
const recommendationController = require("../controllers/recommendation.controller");
const reviewController = require("../controllers/review.controller");
const authenticateUser = require("../middlewares/auth.middleware");
const authorizeAdmin = require("../middlewares/admin.middleware");

// Search & Autocomplete routes (placed before /:id)
router.get("/search", searchController.searchProducts);
router.get("/search/autocomplete", searchController.autocomplete);
router.get("/search/popular", searchController.popularSearches);
router.get("/search/history", authenticateUser, searchController.searchHistory);

// Recommendation routes (placed before /:id)
router.get("/recommendations/trending", recommendationController.getTrending);
router.get("/recommendations/personalized", recommendationController.getPersonalized);

// Admin Inventory Management routes (placed before /:id)
router.get("/inventory/summary", authenticateUser, authorizeAdmin, inventoryController.getSummary);
router.get("/inventory/reserved", authenticateUser, authorizeAdmin, inventoryController.getReserved);
router.get("/inventory/low-stock", authenticateUser, authorizeAdmin, inventoryController.getLowStock);
router.get("/inventory/out-of-stock", authenticateUser, authorizeAdmin, inventoryController.getOutOfStock);
router.get("/inventory/movements", authenticateUser, authorizeAdmin, inventoryController.getMovements);
router.get("/inventory/reservations", authenticateUser, authorizeAdmin, inventoryController.getReservations);
router.post("/inventory/expire-reservations", authenticateUser, authorizeAdmin, inventoryController.expireReservations);
router.get("/analytics/overview", authenticateUser, authorizeAdmin, reviewController.getAnalyticsOverview);

// Public routes
router.get("/", productController.getAllProducts);
router.get("/type", productController.getProductByType);
router.get("/:id/similar", recommendationController.getSimilar);
router.get("/:id/frequently-bought-together", recommendationController.getFrequentlyBoughtTogether);
router.post("/:id/view", recommendationController.trackProductView);
router.get("/:id/reviews", reviewController.getProductReviews);
router.post("/:id/reviews", authenticateUser, reviewController.createReview);
router.get("/:id", productController.getProductById);

// Admin-only routes
router.post("/:id/stock/add", authenticateUser, authorizeAdmin, inventoryController.addStock);
router.put("/:id/stock", authenticateUser, authorizeAdmin, inventoryController.updateStock);
router.post(
  "/",
  authenticateUser,
  authorizeAdmin,
  productController.createProduct
);

router.put(
  "/:id",
  authenticateUser,
  authorizeAdmin,
  productController.updateProduct
);

router.delete(
  "/:id",
  authenticateUser,
  authorizeAdmin,
  productController.deleteProduct
);

module.exports = router;
