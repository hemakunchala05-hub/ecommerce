const mongoose = require("mongoose");
const Product = require("../models/product.model");
const StockReservation = require("../models/stock-reservation.model");
const InventoryMovement = require("../models/inventory-movement.model");

const DEFAULT_RESERVATION_TTL_MS = Number(
  process.env.RESERVATION_TTL_MS || 15 * 60 * 1000
);

const createError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const validateProductId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid product ID", 400);
  }
};

/**
 * Merge duplicate productIds in a single reservation request to avoid
 * partial self-contention and keep movements deterministic.
 */
const normalizeReservationItems = (items) => {
  const merged = new Map();

  for (const item of items) {
    validateProductId(item.productId);
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw createError("Quantity must be a positive integer", 400);
    }
    const key = String(item.productId);
    merged.set(key, (merged.get(key) || 0) + item.quantity);
  }

  return Array.from(merged.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
};

const recordMovements = async (entries) => {
  if (!entries || entries.length === 0) return;
  try {
    await InventoryMovement.insertMany(entries);
  } catch (err) {
    console.error("Failed to record inventory movements:", err.message);
  }
};

/**
 * Atomically reserve stock for an order with expiration TTL.
 */
const reserveStock = async (orderId, userId, items, ttlMs = DEFAULT_RESERVATION_TTL_MS) => {
  if (!orderId || !userId || !Array.isArray(items) || items.length === 0) {
    throw createError("Order ID, user ID, and items are required", 400);
  }

  const existing = await StockReservation.findOne({ orderId: String(orderId) });
  if (existing) {
    throw createError("Reservation already exists for this order", 409);
  }

  const normalizedItems = normalizeReservationItems(items);
  const reservedRecords = [];
  const expiresAt = new Date(Date.now() + Math.max(1000, Number(ttlMs) || DEFAULT_RESERVATION_TTL_MS));

  try {
    for (const item of normalizedItems) {
      const updated = await Product.findOneAndUpdate(
        {
          _id: item.productId,
          stock: { $gte: item.quantity },
        },
        {
          $inc: {
            stock: -item.quantity,
            reservedStock: item.quantity,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      );

      if (!updated) {
        const current = await Product.findById(item.productId).select("pname stock");
        if (!current) {
          throw createError(`Product ${item.productId} not found`, 404);
        }
        throw createError(
          `Insufficient stock for ${current.pname || item.productId}`,
          409
        );
      }

      reservedRecords.push({
        productId: item.productId,
        quantity: item.quantity,
        newAvailable: updated.stock,
        newReserved: updated.reservedStock,
      });
    }

    const reservation = await StockReservation.create({
      orderId: String(orderId),
      userId: String(userId),
      items: normalizedItems,
      status: "reserved",
      expiresAt,
    });

    await recordMovements(
      reservedRecords.map((r) => ({
        productId: r.productId,
        type: "reserve",
        quantity: r.quantity,
        previousAvailable: r.newAvailable + r.quantity,
        newAvailable: r.newAvailable,
        previousReserved: r.newReserved - r.quantity,
        newReserved: r.newReserved,
        orderId: String(orderId),
        userId: String(userId),
        reason: "Checkout stock reservation",
      }))
    );

    return reservation;
  } catch (error) {
    // Compensate any items decremented in this attempt
    for (const rec of reservedRecords.reverse()) {
      await Product.updateOne(
        { _id: rec.productId },
        {
          $inc: {
            stock: rec.quantity,
            reservedStock: -rec.quantity,
          },
        }
      );
    }

    if (error.code === 11000) {
      throw createError("Reservation already exists for this order", 409);
    }

    throw error;
  }
};

/**
 * Release or expire a reservation, restoring available stock atomically.
 */
const releaseStock = async (orderId, userId, targetStatus = "released") => {
  if (!["released", "expired"].includes(targetStatus)) {
    throw createError("Invalid release target status", 400);
  }

  const query = { orderId: String(orderId) };
  if (userId) {
    query.userId = String(userId);
  }

  const reservation = await StockReservation.findOne(query);
  if (!reservation) {
    throw createError("Stock reservation not found", 404);
  }

  if (reservation.status === "released" || reservation.status === "expired") {
    return reservation; // Idempotent
  }

  if (reservation.status === "committed") {
    throw createError("Committed stock cannot be released", 409);
  }

  const updateFields = { status: targetStatus };
  if (targetStatus === "expired") {
    updateFields.expiredAt = new Date();
  } else {
    updateFields.releasedAt = new Date();
  }

  const claimedReservation = await StockReservation.findOneAndUpdate(
    {
      _id: reservation._id,
      status: "reserved",
    },
    { $set: updateFields },
    { new: true }
  );

  if (!claimedReservation) {
    const latest = await StockReservation.findById(reservation._id);
    if (latest && (latest.status === "released" || latest.status === "expired")) {
      return latest;
    }
    if (latest?.status === "committed") {
      throw createError("Committed stock cannot be released", 409);
    }
    throw createError("Reservation could not be released", 409);
  }

  const movementType = targetStatus === "expired" ? "expire" : "release";
  const movements = [];

  for (const item of claimedReservation.items) {
    const updated = await Product.findOneAndUpdate(
      { _id: item.productId },
      {
        $inc: {
          stock: item.quantity,
          reservedStock: -item.quantity,
        },
      },
      { new: true }
    );

    if (updated) {
      // Guard against negative reservedStock if legacy data had 0
      if (updated.reservedStock < 0) {
        await Product.updateOne({ _id: item.productId }, { $set: { reservedStock: 0 } });
      }
      movements.push({
        productId: item.productId,
        type: movementType,
        quantity: item.quantity,
        previousAvailable: updated.stock - item.quantity,
        newAvailable: updated.stock,
        previousReserved: Math.max(0, updated.reservedStock + item.quantity),
        newReserved: Math.max(0, updated.reservedStock),
        orderId: claimedReservation.orderId,
        userId: claimedReservation.userId,
        reason: targetStatus === "expired" ? "Reservation expired" : "Order cancelled or payment failed",
      });
    }
  }

  await recordMovements(movements);
  return claimedReservation;
};

/**
 * Commit reserved stock after verified payment: moves reservedStock -> soldStock.
 */
const commitStock = async (orderId, userId) => {
  const query = { orderId: String(orderId) };
  if (userId) {
    query.userId = String(userId);
  }

  const reservation = await StockReservation.findOne(query);
  if (!reservation) {
    throw createError("Stock reservation not found", 404);
  }

  if (reservation.status === "committed") {
    return reservation; // Idempotent
  }

  if (reservation.status === "released" || reservation.status === "expired") {
    throw createError(`${reservation.status === "expired" ? "Expired" : "Released"} stock cannot be committed`, 409);
  }

  const claimed = await StockReservation.findOneAndUpdate(
    {
      _id: reservation._id,
      status: "reserved",
    },
    {
      $set: {
        status: "committed",
        committedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!claimed) {
    const latest = await StockReservation.findById(reservation._id);
    if (latest?.status === "committed") {
      return latest;
    }
    throw createError("Stock reservation could not be committed", 409);
  }

  const movements = [];
  for (const item of claimed.items) {
    const updated = await Product.findOneAndUpdate(
      { _id: item.productId },
      {
        $inc: {
          reservedStock: -item.quantity,
          soldStock: item.quantity,
          purchaseCount: item.quantity,
        },
      },
      { new: true }
    );

    if (updated) {
      if (updated.reservedStock < 0) {
        await Product.updateOne({ _id: item.productId }, { $set: { reservedStock: 0 } });
      }
      movements.push({
        productId: item.productId,
        type: "commit",
        quantity: item.quantity,
        previousAvailable: updated.stock,
        newAvailable: updated.stock,
        previousReserved: Math.max(0, updated.reservedStock + item.quantity),
        newReserved: Math.max(0, updated.reservedStock),
        orderId: claimed.orderId,
        userId: claimed.userId,
        reason: "Payment verified and stock committed",
      });
    }
  }

  await recordMovements(movements);
  return claimed;
};

/**
 * Expire all unpaid reservations past their expiresAt timestamp.
 */
const expireStaleReservations = async () => {
  const now = new Date();
  const stale = await StockReservation.find({
    status: "reserved",
    expiresAt: { $lte: now },
  }).limit(100);

  const expiredIds = [];
  for (const res of stale) {
    try {
      const result = await releaseStock(res.orderId, res.userId, "expired");
      if (result.status === "expired") {
        expiredIds.push(res.orderId);
      }
    } catch (err) {
      console.error(`Failed to expire reservation for order ${res.orderId}:`, err.message);
    }
  }

  return {
    checked: stale.length,
    expiredCount: expiredIds.length,
    expiredOrderIds: expiredIds,
  };
};

// ==========================================
// ADMIN INVENTORY OPERATIONS
// ==========================================

const addStock = async (productId, quantity, adminUserId, reason = "Admin restock") => {
  validateProductId(productId);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw createError("Quantity to add must be a positive integer", 400);
  }

  const product = await Product.findByIdAndUpdate(
    productId,
    { $inc: { stock: quantity } },
    { new: true, runValidators: true }
  );

  if (!product) {
    throw createError("Product not found", 404);
  }

  await recordMovements([
    {
      productId: product._id,
      type: "restock",
      quantity,
      previousAvailable: product.stock - quantity,
      newAvailable: product.stock,
      previousReserved: product.reservedStock,
      newReserved: product.reservedStock,
      userId: String(adminUserId || ""),
      reason,
    },
  ]);

  return product;
};

const updateStockSettings = async (productId, { stock, lowStockThreshold, reason }, adminUserId) => {
  validateProductId(productId);

  const current = await Product.findById(productId);
  if (!current) {
    throw createError("Product not found", 404);
  }

  const prevStock = current.stock;
  const updateObj = {};

  if (stock !== undefined) {
    if (!Number.isInteger(stock) || stock < 0) {
      throw createError("Stock must be a non-negative integer", 400);
    }
    updateObj.stock = stock;
  }

  if (lowStockThreshold !== undefined) {
    if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
      throw createError("Low stock threshold must be a non-negative integer", 400);
    }
    updateObj.lowStockThreshold = lowStockThreshold;
  }

  if (Object.keys(updateObj).length === 0) {
    throw createError("Provide stock or lowStockThreshold to update", 400);
  }

  const updated = await Product.findByIdAndUpdate(
    productId,
    { $set: updateObj },
    { new: true, runValidators: true }
  );

  if (stock !== undefined && stock !== prevStock) {
    await recordMovements([
      {
        productId: updated._id,
        type: "adjustment",
        quantity: stock - prevStock,
        previousAvailable: prevStock,
        newAvailable: updated.stock,
        previousReserved: updated.reservedStock,
        newReserved: updated.reservedStock,
        userId: String(adminUserId || ""),
        reason: reason || "Admin stock adjustment",
      },
    ]);
  }

  return updated;
};

const getInventorySummary = async () => {
  const products = await Product.find({ isActive: { $ne: false } }).select(
    "pname type brand price stock reservedStock soldStock lowStockThreshold"
  );

  let totalAvailable = 0;
  let totalReserved = 0;
  let totalSold = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const p of products) {
    totalAvailable += p.stock || 0;
    totalReserved += p.reservedStock || 0;
    totalSold += p.soldStock || 0;
    if ((p.stock || 0) === 0) {
      outOfStockCount++;
    } else if ((p.stock || 0) <= (p.lowStockThreshold ?? 5)) {
      lowStockCount++;
    }
  }

  return {
    totalProducts: products.length,
    totalStock: totalAvailable + totalReserved + totalSold,
    totalAvailable,
    totalReserved,
    totalSold,
    lowStockCount,
    outOfStockCount,
    products,
  };
};

const getReservedInventory = async () => {
  const [productsWithReserved, activeReservations] = await Promise.all([
    Product.find({ reservedStock: { $gt: 0 } }).select(
      "pname type brand stock reservedStock soldStock"
    ),
    StockReservation.find({ status: "reserved" }).sort({ createdAt: -1 }),
  ]);

  return {
    products: productsWithReserved,
    activeReservations,
  };
};

const getLowStockProducts = async () => {
  return Product.find({
    isActive: { $ne: false },
    stock: { $gt: 0 },
    $expr: { $lte: ["$stock", "$lowStockThreshold"] },
  }).sort({ stock: 1 });
};

const getOutOfStockProducts = async () => {
  return Product.find({ isActive: { $ne: false }, stock: 0 }).sort({ updatedAt: -1 });
};

const getMovementHistory = async ({ productId, type, page = 1, limit = 50 } = {}) => {
  const filter = {};
  if (productId) {
    validateProductId(productId);
    filter.productId = productId;
  }
  if (type) {
    filter.type = type;
  }

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const safePage = Math.max(1, Number(page) || 1);

  const [movements, total] = await Promise.all([
    InventoryMovement.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    InventoryMovement.countDocuments(filter),
  ]);

  return { movements, total, page: safePage, limit: safeLimit };
};

const getReservationHistory = async ({ status, orderId, userId, page = 1, limit = 50 } = {}) => {
  const filter = {};
  if (status) filter.status = status;
  if (orderId) filter.orderId = String(orderId);
  if (userId) filter.userId = String(userId);

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const safePage = Math.max(1, Number(page) || 1);

  const [reservations, total] = await Promise.all([
    StockReservation.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    StockReservation.countDocuments(filter),
  ]);

  return { reservations, total, page: safePage, limit: safeLimit };
};

module.exports = {
  reserveStock,
  releaseStock,
  commitStock,
  expireStaleReservations,
  addStock,
  updateStockSettings,
  getInventorySummary,
  getReservedInventory,
  getLowStockProducts,
  getOutOfStockProducts,
  getMovementHistory,
  getReservationHistory,
  recordMovements,
};
