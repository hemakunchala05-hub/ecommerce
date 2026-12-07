const inventoryService = require("../services/inventory.service");

const addStock = async (req, res) => {
  try {
    const { quantity, reason } = req.body;
    const product = await inventoryService.addStock(
      req.params.id,
      quantity,
      req.user?.id,
      reason
    );
    return res.status(200).json({
      success: true,
      message: "Stock added successfully",
      data: product,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to add stock",
    });
  }
};

const updateStock = async (req, res) => {
  try {
    const product = await inventoryService.updateStockSettings(
      req.params.id,
      req.body,
      req.user?.id
    );
    return res.status(200).json({
      success: true,
      message: "Stock updated successfully",
      data: product,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to update stock",
    });
  }
};

const getSummary = async (req, res) => {
  try {
    const summary = await inventoryService.getInventorySummary();
    return res.status(200).json({ success: true, data: summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getReserved = async (req, res) => {
  try {
    const data = await inventoryService.getReservedInventory();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getLowStock = async (req, res) => {
  try {
    const products = await inventoryService.getLowStockProducts();
    return res.status(200).json({ success: true, count: products.length, data: products });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getOutOfStock = async (req, res) => {
  try {
    const products = await inventoryService.getOutOfStockProducts();
    return res.status(200).json({ success: true, count: products.length, data: products });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getMovements = async (req, res) => {
  try {
    const data = await inventoryService.getMovementHistory(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

const getReservations = async (req, res) => {
  try {
    const data = await inventoryService.getReservationHistory(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

const expireReservations = async (req, res) => {
  try {
    const result = await inventoryService.expireStaleReservations();
    return res.status(200).json({
      success: true,
      message: "Expired stale reservations",
      data: result,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  addStock,
  updateStock,
  getSummary,
  getReserved,
  getLowStock,
  getOutOfStock,
  getMovements,
  getReservations,
  expireReservations,
};
