const assert = require("assert");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const Product = require("../services/product-service/src/models/product.model");
const StockReservation = require("../services/product-service/src/models/stock-reservation.model");
const InventoryMovement = require("../services/product-service/src/models/inventory-movement.model");
const productService = require("../services/product-service/src/services/product.service");
const inventoryService = require("../services/product-service/src/services/inventory.service");

async function run() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  console.log("Connected to in-memory MongoDB for Phase 1 Inventory tests");

  try {
    // 1. Create products (bypassing embedding download if slow, wait - let's test real createProduct)
    const p1 = await Product.create({
      pname: "Last Unit Sneaker",
      type: "shoes",
      brand: "Nike",
      description: "Running shoes",
      price: 120,
      stock: 1,
      lowStockThreshold: 2,
    });
    const p2 = await Product.create({
      pname: "Pro Sock",
      type: "apparel",
      brand: "Nike",
      description: "Athletic socks",
      price: 20,
      stock: 10,
      lowStockThreshold: 5,
    });

    // 2. Concurrent reservation race for last unit
    const [r1, r2] = await Promise.allSettled([
      inventoryService.reserveStock("order-race-1", "user-1", [{ productId: p1._id, quantity: 1 }]),
      inventoryService.reserveStock("order-race-2", "user-2", [{ productId: p1._id, quantity: 1 }]),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    assert.strictEqual(fulfilled.length, 1, "Only 1 concurrent customer should get the last unit");
    assert.strictEqual(rejected.length, 1, "Second concurrent customer must be rejected");
    assert.strictEqual(rejected[0].reason.statusCode, 409);

    const p1AfterRace = await Product.findById(p1._id);
    assert.strictEqual(p1AfterRace.stock, 0);
    assert.strictEqual(p1AfterRace.reservedStock, 1);
    assert.strictEqual(p1AfterRace.totalStock, 1);

    // 3. Duplicate reservation for same orderId
    const winningOrderId = fulfilled[0].value.orderId;
    const winningUserId = fulfilled[0].value.userId;

    await assert.rejects(
      () => inventoryService.reserveStock(winningOrderId, winningUserId, [{ productId: p2._id, quantity: 1 }]),
      (err) => err.statusCode === 409
    );

    // 4. Partial reservation failure -> rollback item 1 (p2) when item 2 (p1) has 0 stock
    await assert.rejects(
      () =>
        inventoryService.reserveStock("order-partial-fail", "user-3", [
          { productId: p2._id, quantity: 3 },
          { productId: p1._id, quantity: 1 },
        ]),
      (err) => err.statusCode === 409
    );
    const p2AfterFail = await Product.findById(p2._id);
    assert.strictEqual(p2AfterFail.stock, 10, "p2 stock must be restored on partial failure");
    assert.strictEqual(p2AfterFail.reservedStock, 0);

    // 5. Commit stock & duplicate commit idempotency & release after commit rejection
    const committed = await inventoryService.commitStock(
      winningOrderId,
      winningUserId
    );
    assert.strictEqual(committed.status, "committed");

    await assert.rejects(
      () => inventoryService.releaseStock(winningOrderId, winningUserId),
      (err) => err.statusCode === 409
    );

    const committedAgain = await inventoryService.commitStock(winningOrderId, winningUserId);
    assert.strictEqual(committedAgain.status, "committed");

    const p1Committed = await Product.findById(p1._id);
    assert.strictEqual(p1Committed.stock, 0);
    assert.strictEqual(p1Committed.reservedStock, 0);
    assert.strictEqual(p1Committed.soldStock, 1);
    assert.strictEqual(p1Committed.totalStock, 1);

    await assert.rejects(
      () => inventoryService.releaseStock(winningOrderId, winningUserId),
      (err) => err.statusCode === 409
    );

    // 6. Release stock & duplicate release idempotency
    await inventoryService.reserveStock("order-cancel-1", "user-2", [{ productId: p2._id, quantity: 4 }]);
    let p2Check = await Product.findById(p2._id);
    assert.strictEqual(p2Check.stock, 6);
    assert.strictEqual(p2Check.reservedStock, 4);

    const released = await inventoryService.releaseStock("order-cancel-1", "user-2");
    assert.strictEqual(released.status, "released");
    const releasedAgain = await inventoryService.releaseStock("order-cancel-1", "user-2");
    assert.strictEqual(releasedAgain.status, "released");

    p2Check = await Product.findById(p2._id);
    assert.strictEqual(p2Check.stock, 10);
    assert.strictEqual(p2Check.reservedStock, 0);

    // 7. Reservation expiration
    await inventoryService.reserveStock("order-expire-1", "user-4", [{ productId: p2._id, quantity: 2 }], 1000);
    await StockReservation.updateOne(
      { orderId: "order-expire-1" },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );
    const sweep = await inventoryService.expireStaleReservations();
    assert.strictEqual(sweep.expiredCount, 1);
    assert.deepStrictEqual(sweep.expiredOrderIds, ["order-expire-1"]);

    p2Check = await Product.findById(p2._id);
    assert.strictEqual(p2Check.stock, 10);
    assert.strictEqual(p2Check.reservedStock, 0);

    await assert.rejects(
      () => inventoryService.commitStock("order-expire-1", "user-4"),
      (err) => err.statusCode === 409
    );

    // 8. Admin operations (addStock, updateStockSettings, summary, low/out-of-stock, movements)
    await inventoryService.addStock(p1._id, 3, "admin-1", "Restock batch");
    const summary = await inventoryService.getInventorySummary();
    assert.strictEqual(summary.totalProducts, 2);
    assert.strictEqual(summary.totalAvailable, 13);
    assert.strictEqual(summary.totalSold, 1);

    const lowStock = await inventoryService.getLowStockProducts();
    assert.strictEqual(lowStock.length, 0); // p1 stock=3 > threshold 2, p2 stock=10 > 5
    await inventoryService.updateStockSettings(p1._id, { stock: 2 }, "admin-1");
    const lowStock2 = await inventoryService.getLowStockProducts();
    assert.strictEqual(lowStock2.length, 1);

    const movements = await inventoryService.getMovementHistory({ productId: p2._id });
    assert.ok(movements.total >= 4);

    console.log("ALL PHASE 1 INVENTORY TESTS PASSED!");
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error("Phase 1 test failed:", err);
  process.exit(1);
});
