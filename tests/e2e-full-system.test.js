const assert = require("assert");
const crypto = require("crypto");
const { spawn } = require("child_process");
const path = require("path");
const axios = require("axios");
const { io } = require("socket.io-client");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const ROOT = path.resolve(__dirname, "..");

const PORTS = {
  user: 5101,
  cart: 5102,
  gateway: 5103,
  product: 5104,
  order: 5105,
  payment: 5106,
  notification: 5107,
};

const JWT_SECRET = "test_jwt_secret_key_for_e2e_12345";
const INTERNAL_SECRET = "test_internal_secret_key_for_e2e_67890";
const WEBHOOK_SECRET = "test_webhook_secret_key_for_e2e_abcde";

const GATEWAY_URL = `http://127.0.0.1:${PORTS.gateway}`;
const ORDER_WS_URL = `http://127.0.0.1:${PORTS.order}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const waitForHealth = async (url, label, timeoutMs = 20000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await axios.get(`${url}/health`, { timeout: 1500 });
      if (res.status === 200) return;
    } catch {}
    await sleep(300);
  }
  throw new Error(`${label} failed to become healthy at ${url}`);
};

const spawnService = (name, dir, entry, extraEnv) => {
  const child = spawn("node", [entry], {
    cwd: path.join(ROOT, dir),
    env: {
      ...process.env,
      NODE_ENV: "test",
      JWT_SECRET,
      INTERNAL_SERVICE_SECRET: INTERNAL_SECRET,
      PAYMENT_WEBHOOK_SECRET: WEBHOOK_SECRET,
      ...extraEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stderr.on("data", (d) => {
    const msg = d.toString().trim();
    if (msg) console.error(`[${name} ERR] ${msg}`);
  });

  return child;
};

async function run() {
  const mongod = await MongoMemoryServer.create();
  const baseUri = mongod.getUri().replace(/\/$/, "");
  const children = [];

  try {
    // Seed an admin account directly in user DB before starting services
    const UserSchema = new mongoose.Schema({
      name: String,
      email: { type: String, unique: true },
      password: String,
      mobileNumber: String,
      emailVerified: Boolean,
      role: String,
    });
    const userConn = await mongoose.createConnection(`${baseUri}/ecommerce_user_db`).asPromise();
    const UserModel = userConn.model("User", UserSchema);
    await UserModel.insertMany([
      {
        name: "Admin User",
        email: "admin@test.com",
        password: await bcrypt.hash("AdminPass123!", 10),
        mobileNumber: "9000000001",
        emailVerified: true,
        role: "admin",
      },
      {
        name: "Alice Customer",
        email: "alice@test.com",
        password: await bcrypt.hash("Password123!", 10),
        mobileNumber: "9000000002",
        emailVerified: true,
        role: "user",
      },
      {
        name: "Bob Customer",
        email: "bob@test.com",
        password: await bcrypt.hash("Password123!", 10),
        mobileNumber: "9000000003",
        emailVerified: true,
        role: "user",
      },
    ]);
    await userConn.close();

    // Start all 6 microservices + API Gateway on isolated test ports
    children.push(
      spawnService("user", "services/user-service", "src/server.js", {
        PORT: PORTS.user,
        MONGO_URI: `${baseUri}/ecommerce_user_db`,
        PRODUCT_SERVICE_URL: `http://127.0.0.1:${PORTS.product}`,
      })
    );
    children.push(
      spawnService("product", "services/product-service", "src/server.js", {
        PORT: PORTS.product,
        MONGO_URI: `${baseUri}/ecommerce_product_db`,
        ORDER_SERVICE_URL: `http://127.0.0.1:${PORTS.order}`,
        RESERVATION_SWEEP_MS: 60000,
      })
    );
    children.push(
      spawnService("cart", "services/cart-service", "src/server.js", {
        PORT: PORTS.cart,
        MONGO_URI: `${baseUri}/ecommerce_cart_db`,
        PRODUCT_SERVICE_URL: `http://127.0.0.1:${PORTS.product}`,
      })
    );
    children.push(
      spawnService("order", "services/order-service", "src/server.js", {
        PORT: PORTS.order,
        MONGO_URI: `${baseUri}/ecommerce_order_db`,
        CART_SERVICE_URL: `http://127.0.0.1:${PORTS.cart}`,
        PRODUCT_SERVICE_URL: `http://127.0.0.1:${PORTS.product}`,
        PAYMENT_SERVICE_URL: `http://127.0.0.1:${PORTS.payment}`,
        NOTIFICATION_SERVICE_URL: `http://127.0.0.1:${PORTS.notification}`,
      })
    );
    children.push(
      spawnService("payment", "services/payment-service", "src/server.js", {
        PORT: PORTS.payment,
        MONGO_URI: `${baseUri}/ecommerce_payment_db`,
        ORDER_SERVICE_URL: `http://127.0.0.1:${PORTS.order}`,
        PRODUCT_SERVICE_URL: `http://127.0.0.1:${PORTS.product}`,
        NOTIFICATION_SERVICE_URL: `http://127.0.0.1:${PORTS.notification}`,
      })
    );
    children.push(
      spawnService("notification", "services/notification-service", "src/server.js", {
        PORT: PORTS.notification,
        MONGO_URI: `${baseUri}/ecommerce_notification_db`,
        EMAIL_USER: "mock_user",
        EMAIL_PASS: "mock_pass",
      })
    );
    children.push(
      spawnService("gateway", "api-gateway", "src/server.js", {
        PORT: PORTS.gateway,
        USER_SERVICE_URL: `http://127.0.0.1:${PORTS.user}`,
        CART_SERVICE_URL: `http://127.0.0.1:${PORTS.cart}`,
        PRODUCT_SERVICE_URL: `http://127.0.0.1:${PORTS.product}`,
        ORDER_SERVICE_URL: `http://127.0.0.1:${PORTS.order}`,
        PAYMENT_SERVICE_URL: `http://127.0.0.1:${PORTS.payment}`,
        NOTIFICATION_SERVICE_URL: `http://127.0.0.1:${PORTS.notification}`,
      })
    );

    await Promise.all([
      waitForHealth(`http://127.0.0.1:${PORTS.user}`, "User Service"),
      waitForHealth(`http://127.0.0.1:${PORTS.product}`, "Product Service"),
      waitForHealth(`http://127.0.0.1:${PORTS.cart}`, "Cart Service"),
      waitForHealth(`http://127.0.0.1:${PORTS.order}`, "Order Service"),
      waitForHealth(`http://127.0.0.1:${PORTS.payment}`, "Payment Service"),
      waitForHealth(`http://127.0.0.1:${PORTS.notification}`, "Notification Service"),
      waitForHealth(GATEWAY_URL, "API Gateway"),
    ]);
    console.log("All 6 microservices and API Gateway are healthy!");

    // 1. USER AUTHENTICATION TESTS (via Gateway)
    // Duplicate registration -> 409
    await assert.rejects(
      () =>
        axios.post(`${GATEWAY_URL}/users/register`, {
          name: "Alice Duplicate",
          email: "alice@test.com",
          password: "Password123!",
          mobileNumber: "9000000004",
        }),
      (err) => err.response?.status === 409
    );

    // Invalid password -> 401
    await assert.rejects(
      () =>
        axios.post(`${GATEWAY_URL}/users/login`, {
          email: "alice@test.com",
          password: "WrongPassword",
        }),
      (err) => err.response?.status === 401
    );

    const loginAdmin = await axios.post(`${GATEWAY_URL}/users/login`, {
      email: "admin@test.com",
      password: "AdminPass123!",
    });
    const adminToken = loginAdmin.data.token;

    const loginAlice = await axios.post(`${GATEWAY_URL}/users/login`, {
      email: "alice@test.com",
      password: "Password123!",
    });
    const aliceToken = loginAlice.data.token;
    const aliceId = loginAlice.data.user.id;

    const loginBob = await axios.post(`${GATEWAY_URL}/users/login`, {
      email: "bob@test.com",
      password: "Password123!",
    });
    const bobToken = loginBob.data.token;

    // Profile retrieval & update
    const profileRes = await axios.get(`${GATEWAY_URL}/users/profile`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.strictEqual(profileRes.data.user.email, "alice@test.com");

    // 2. PRODUCT & INVENTORY ADMIN TESTS (via Gateway)
    // Non-admin create product -> 403
    await assert.rejects(
      () =>
        axios.post(
          `${GATEWAY_URL}/products`,
          { pname: "Unauthorized", type: "shoes", brand: "X", description: "Y", price: 10, stock: 5 },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 403
    );

    const pShoes = (
      await axios.post(
        `${GATEWAY_URL}/products`,
        {
          pname: "UltraBoost Running Shoes",
          type: "shoes",
          brand: "Adidas",
          description: "Cushioned lightweight trainers for morning jogging and marathon running",
          price: 160,
          stock: 5,
          tags: ["running", "jogging", "lightweight"],
          lowStockThreshold: 2,
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      )
    ).data.data;

    const pBag = (
      await axios.post(
        `${GATEWAY_URL}/products`,
        {
          pname: "Pro Gym Duffel Bag",
          type: "accessories",
          brand: "Adidas",
          description: "Spacious athletic gym bag for shoes and gear",
          price: 55,
          stock: 10,
          tags: ["gym", "bag", "sports"],
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      )
    ).data.data;

    // Admin add stock
    const restocked = await axios.post(
      `${GATEWAY_URL}/products/${pShoes._id}/stock/add`,
      { quantity: 2, reason: "E2E restock" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(restocked.data.data.stock, 7);

    // 3. HYBRID SEARCH & RECOMMENDATIONS (via Gateway)
    const searchSemantic = await axios.get(`${GATEWAY_URL}/products/search`, {
      params: { q: "comfortable footwear for jogging" },
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.strictEqual(searchSemantic.data.results[0]._id, pShoes._id);

    const searchFuzzy = await axios.get(`${GATEWAY_URL}/products/search`, {
      params: { q: "Addidas runing shoe" },
    });
    assert.ok(searchFuzzy.data.results.some((r) => r._id === pShoes._id));

    const autoRes = await axios.get(`${GATEWAY_URL}/products/search/autocomplete`, {
      params: { q: "Ultra" },
    });
    assert.ok(autoRes.data.data.products.length >= 1);

    // 4. REAL-TIME SOCKET.IO SETUP & AUTHENTICATION
    // Reject unauthenticated socket
    await assert.rejects(
      () =>
        new Promise((resolve, reject) => {
          const badSocket = io(ORDER_WS_URL, { reconnection: false, timeout: 3000 });
          badSocket.on("connect", () => {
            badSocket.close();
            resolve();
          });
          badSocket.on("connect_error", (err) => {
            badSocket.close();
            reject(err);
          });
        })
    );

    const aliceEvents = [];
    const bobEvents = [];

    const aliceSocket = io(ORDER_WS_URL, { auth: { token: aliceToken }, reconnection: false });
    const bobSocket = io(ORDER_WS_URL, { auth: { token: bobToken }, reconnection: false });

    await Promise.all([
      new Promise((res) => aliceSocket.on("connect", res)),
      new Promise((res) => bobSocket.on("connect", res)),
    ]);

    aliceSocket.on("order:created", (d) => aliceEvents.push({ event: "order:created", ...d }));
    aliceSocket.on("order:status_updated", (d) => aliceEvents.push({ event: "order:status_updated", ...d }));
    bobSocket.on("order:created", (d) => bobEvents.push({ event: "order:created", ...d }));
    bobSocket.on("order:status_updated", (d) => bobEvents.push({ event: "order:status_updated", ...d }));

    // 5. CART & CHECKOUT WORKFLOW (via Gateway)
    // Empty cart checkout -> 400
    await assert.rejects(
      () =>
        axios.post(
          `${GATEWAY_URL}/orders`,
          {},
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 400
    );

    // Add to cart (verify invalid quantity rejected & stock limit enforced)
    await assert.rejects(
      () =>
        axios.post(
          `${GATEWAY_URL}/cart/items`,
          { productId: pShoes._id, quantity: 0 },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 400
    );

    await axios.post(
      `${GATEWAY_URL}/cart/items`,
      { productId: pShoes._id, quantity: 2, price: 0.01 }, // client price ignored!
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    await axios.post(
      `${GATEWAY_URL}/cart/items`,
      { productId: pBag._id, quantity: 1 },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );

    const cartCheck = await axios.get(`${GATEWAY_URL}/cart`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.strictEqual(cartCheck.data.cart.items[0].price, 160, "Price must come from Product Service");

    // Checkout with Idempotency Key
    const idemKey = `idem-${Date.now()}`;
    const orderRes1 = await axios.post(
      `${GATEWAY_URL}/orders`,
      {},
      {
        headers: {
          Authorization: `Bearer ${aliceToken}`,
          "x-idempotency-key": idemKey,
        },
      }
    );
    assert.strictEqual(orderRes1.status, 201);
    const order1 = orderRes1.data.data;
    assert.strictEqual(order1.totalAmount, 375); // 2*160 + 1*55
    assert.strictEqual(order1.status, "pending");

    // Duplicate checkout with same idempotency key returns same order
    const orderResDup = await axios.post(
      `${GATEWAY_URL}/orders`,
      {},
      {
        headers: {
          Authorization: `Bearer ${aliceToken}`,
          "x-idempotency-key": idemKey,
        },
      }
    );
    assert.strictEqual(orderResDup.data.data._id, order1._id);

    // Verify stock was reserved (7 -> 5 available, 2 reserved)
    const shoesAfterReserve = (await axios.get(`${GATEWAY_URL}/products/${pShoes._id}`)).data.data;
    assert.strictEqual(shoesAfterReserve.stock, 5);
    assert.strictEqual(shoesAfterReserve.reservedStock, 2);

    // Verify cart was cleared
    const cartAfterCheckout = await axios.get(`${GATEWAY_URL}/cart`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.strictEqual(cartAfterCheckout.data.cart.items.length, 0);

    // Verify Bob cannot access Alice's order (404)
    await assert.rejects(
      () =>
        axios.get(`${GATEWAY_URL}/orders/${order1._id}`, {
          headers: { Authorization: `Bearer ${bobToken}` },
        }),
      (err) => err.response?.status === 404
    );

    // 6. PAYMENT INITIATION + HMAC WEBHOOK VERIFICATION (via Gateway)
    const payInit = await axios.post(
      `${GATEWAY_URL}/payments`,
      { orderId: order1._id, method: "card" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(payInit.status, 201);
    const payment1 = payInit.data.data;
    assert.strictEqual(payment1.amount, 375);
    assert.strictEqual(payment1.status, "pending");

    // Invalid webhook signature -> 401
    await assert.rejects(
      () =>
        axios.post(
          `${GATEWAY_URL}/payments/webhook`,
          { paymentId: payment1._id, status: "success", transactionId: "tx_e2e_1", eventId: "evt_1" },
          { headers: { "x-webhook-signature": "invalid_sig" } }
        ),
      (err) => err.response?.status === 401
    );

    // Valid signed webhook
    const webhookPayload = {
      paymentId: payment1._id,
      status: "success",
      transactionId: "tx_e2e_1",
      eventId: "evt_1",
    };
    const sig = crypto
      .createHmac("sha256", WEBHOOK_SECRET)
      .update(JSON.stringify(webhookPayload))
      .digest("hex");

    const webhookRes = await axios.post(`${GATEWAY_URL}/payments/webhook`, webhookPayload, {
      headers: { "x-webhook-signature": sig },
    });
    assert.strictEqual(webhookRes.status, 200);
    assert.strictEqual(webhookRes.data.data.status, "success");

    // Duplicate webhook delivery -> idempotent
    const webhookDup = await axios.post(`${GATEWAY_URL}/payments/webhook`, webhookPayload, {
      headers: { "x-webhook-signature": sig },
    });
    assert.strictEqual(webhookDup.status, 200);

    // Verify Order confirmed & Stock committed (reserved -> sold)
    const order1AfterPay = (
      await axios.get(`${GATEWAY_URL}/orders/${order1._id}`, {
        headers: { Authorization: `Bearer ${aliceToken}` },
      })
    ).data.data;
    assert.strictEqual(order1AfterPay.status, "confirmed");

    const shoesCommitted = (await axios.get(`${GATEWAY_URL}/products/${pShoes._id}`)).data.data;
    assert.strictEqual(shoesCommitted.reservedStock, 0);
    assert.strictEqual(shoesCommitted.soldStock, 2);

    // Admin ships & delivers order -> verify Socket.IO events received ONLY by Alice!
    await axios.patch(
      `${GATEWAY_URL}/orders/${order1._id}/status`,
      { status: "shipped" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    await axios.patch(
      `${GATEWAY_URL}/orders/${order1._id}/status`,
      { status: "delivered" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    // Invalid state transition: delivered -> pending must fail 400
    await assert.rejects(
      () =>
        axios.patch(
          `${GATEWAY_URL}/orders/${order1._id}/status`,
          { status: "pending" },
          { headers: { Authorization: `Bearer ${adminToken}` } }
        ),
      (err) => err.response?.status === 400
    );

    await sleep(300);
    assert.ok(aliceEvents.some((e) => e.event === "order:created" && e.orderId === order1._id));
    assert.ok(aliceEvents.some((e) => e.status === "confirmed"));
    assert.ok(aliceEvents.some((e) => e.status === "shipped"));
    assert.ok(aliceEvents.some((e) => e.status === "delivered"));
    assert.strictEqual(bobEvents.length, 0, "Bob must NOT receive Alice's order Socket.IO events!");

    // 7. ORDER CANCELLATION & STOCK RELEASE + FAILED PAYMENT ROLLBACK
    await axios.post(
      `${GATEWAY_URL}/cart/items`,
      { productId: pShoes._id, quantity: 1 },
      { headers: { Authorization: `Bearer ${bobToken}` } }
    );
    const bobOrder = (
      await axios.post(
        `${GATEWAY_URL}/orders`,
        {},
        { headers: { Authorization: `Bearer ${bobToken}` } }
      )
    ).data.data;
    const bobCancel = await axios.put(
      `${GATEWAY_URL}/orders/${bobOrder._id}/cancel`,
      {},
      { headers: { Authorization: `Bearer ${bobToken}` } }
    );
    assert.strictEqual(bobCancel.data.data.status, "cancelled");
    const shoesAfterBobCancel = (await axios.get(`${GATEWAY_URL}/products/${pShoes._id}`)).data.data;
    assert.strictEqual(shoesAfterBobCancel.stock, 5, "Stock must be restored after cancellation");

    // 8. NOTIFICATIONS, WISHLIST, REVIEWS & ANALYTICS (via Gateway)
    const notifs = await axios.get(`${GATEWAY_URL}/notifications`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.ok(notifs.data.count >= 2);
    assert.ok(notifs.data.data.every((n) => n.status === "sent"));

    // Security check: Alice cannot send an in-app notification to another user
    const customNotif = await axios.post(
      `${GATEWAY_URL}/notifications`,
      {
        recipient: "victim@evil.com",
        type: "order_status_update",
        subject: "Test",
        message: "Hello",
      },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(customNotif.data.data.recipient, aliceId, "Recipient must be forced to the JWT user ID");

    // Wishlist
    await axios.post(
      `${GATEWAY_URL}/users/wishlist`,
      { productId: pBag._id },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    await assert.rejects(
      () =>
        axios.post(
          `${GATEWAY_URL}/users/wishlist`,
          { productId: pBag._id },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 409
    );

    // Verified Product Reviews
    // Bob never purchased pShoes -> 403
    await assert.rejects(
      () =>
        axios.post(
          `${GATEWAY_URL}/products/${pShoes._id}/reviews`,
          { rating: 5, comment: "Fake review" },
          { headers: { Authorization: `Bearer ${bobToken}` } }
        ),
      (err) => err.response?.status === 403
    );

    // Alice purchased pShoes -> 201
    const reviewRes = await axios.post(
      `${GATEWAY_URL}/products/${pShoes._id}/reviews`,
      { rating: 5, comment: "Amazing comfort!" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(reviewRes.status, 201);
    assert.strictEqual(reviewRes.data.data.rating, 5);

    // Refund flow (Customer request -> Admin approval)
    await assert.rejects(
      () =>
        axios.post(
          `${GATEWAY_URL}/payments/${payment1._id}/refund`,
          { reason: "Size exchange" },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 404
    );

    const refundReqRes = await axios.post(
      `${GATEWAY_URL}/payments/${payment1._id}/refund/request`,
      { reason: "Size exchange" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(refundReqRes.status, 201);
    assert.strictEqual(refundReqRes.data.data.refundRequest.status, "requested");

    const pendingRefunds = await axios.get(`${GATEWAY_URL}/payments/admin/refunds`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(pendingRefunds.status, 200);
    assert.ok(pendingRefunds.data.data.some((p) => String(p._id) === String(payment1._id)));

    const refundApproveRes = await axios.patch(
      `${GATEWAY_URL}/payments/${payment1._id}/refund/approve`,
      { adminNote: "Approved size exchange refund" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(refundApproveRes.status, 200);
    assert.strictEqual(refundApproveRes.data.data.status, "refunded");
    assert.strictEqual(refundApproveRes.data.data.refundRequest.status, "completed");

    // Admin Analytics
    const orderAnalytics = await axios.get(`${GATEWAY_URL}/orders/admin/analytics`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.ok(orderAnalytics.data.data.totalOrders >= 2);

    const productAnalytics = await axios.get(`${GATEWAY_URL}/products/analytics/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.ok(productAnalytics.data.data.inventory.totalProducts === 2);

    // Internal route isolation check via Gateway: must NOT expose /internal
    await assert.rejects(
      () => axios.post(`${GATEWAY_URL}/internal/inventory/reserve`, {}),
      (err) => err.response?.status === 404
    );

    // Direct internal route without secret -> 401
    await assert.rejects(
      () => axios.post(`http://127.0.0.1:${PORTS.product}/internal/inventory/reserve`, {}),
      (err) => err.response?.status === 401
    );

    aliceSocket.close();
    bobSocket.close();

    console.log("ALL FULL-SYSTEM E2E MICROSERVICES TESTS PASSED!");
  } finally {
    for (const c of children) {
      c.kill("SIGTERM");
    }
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error("E2E Test Failed:", err.response?.data || err);
  process.exit(1);
});
