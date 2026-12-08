const assert = require("assert");
const http = require("http");
const express = require("express");
const axios = require("axios");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "test_gateway_jwt_secret";

const createMockService = async (serviceName) => {
  const requests = [];
  let forceDelayMs = 0;

  const app = express();
  app.use(
    express.json({
      verify: (req, res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  app.use((req, res) => {
    requests.push({
      serviceName,
      method: req.method,
      path: req.path,
      query: req.query,
      headers: req.headers,
      body: req.body,
      rawBody: req.rawBody ? req.rawBody.toString("utf8") : null,
    });

    if (req.query.__test_auth === "require-user" && !req.headers.authorization) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (req.query.__test_auth === "require-admin") {
      const token = (req.headers.authorization || "").replace("Bearer ", "");
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role !== "admin") {
          return res.status(403).json({ success: false, message: "Admin access required" });
        }
      } catch {
        return res.status(401).json({ success: false, message: "Invalid token" });
      }
    }
    if (req.path === "/force-error") {
      return res.status(422).json({ success: false, message: `${serviceName} validation error` });
    }

    const respond = () =>
      res.status(req.method === "POST" ? 201 : 200).json({
        success: true,
        service: serviceName,
        method: req.method,
        path: req.path,
        query: req.query,
      });

    if (forceDelayMs > 0) {
      setTimeout(respond, forceDelayMs);
    } else {
      respond();
    }
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  return {
    server,
    url: `http://127.0.0.1:${port}`,
    requests,
    setDelay: (ms) => {
      forceDelayMs = ms;
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

async function run() {
  const mocks = {};
  let gatewayServer;

  try {
    mocks.user = await createMockService("user");
    mocks.cart = await createMockService("cart");
    mocks.product = await createMockService("product");
    mocks.order = await createMockService("order");
    mocks.payment = await createMockService("payment");
    mocks.notification = await createMockService("notification");

    process.env.USER_SERVICE_URL = mocks.user.url;
    process.env.CART_SERVICE_URL = mocks.cart.url;
    process.env.PRODUCT_SERVICE_URL = mocks.product.url;
    process.env.ORDER_SERVICE_URL = mocks.order.url;
    process.env.PAYMENT_SERVICE_URL = mocks.payment.url;
    process.env.NOTIFICATION_SERVICE_URL = mocks.notification.url;

    const gatewayApp = require("../api-gateway/src/app");
    gatewayServer = http.createServer(gatewayApp);
    await new Promise((resolve) => gatewayServer.listen(0, "127.0.0.1", resolve));
    const GW = `http://127.0.0.1:${gatewayServer.address().port}`;

    const customerToken = jwt.sign({ userId: "u1", role: "customer" }, process.env.JWT_SECRET);
    const adminToken = jwt.sign({ userId: "a1", role: "admin" }, process.env.JWT_SECRET);

    // 1. Health Check
    const health = await axios.get(`${GW}/health`);
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.success, true);

    // 2. Complete Route Inventory Verification
    const routeCases = [
      // User Service (7 routes)
      ["post", "/users/register", "user", "/register", { email: "a@b.com" }],
      ["post", "/users/login", "user", "/login", { email: "a@b.com" }],
      ["get", "/users/profile", "user", "/profile", null],
      ["put", "/users/profile", "user", "/profile", { name: "Alice" }],
      ["get", "/users/wishlist", "user", "/wishlist", null],
      ["post", "/users/wishlist", "user", "/wishlist", { productId: "p1" }],
      ["delete", "/users/wishlist/p1", "user", "/wishlist/p1", null],

      // Cart Service (5 routes)
      ["get", "/cart", "cart", "/cart", null],
      ["post", "/cart/items", "cart", "/cart/items", { productId: "p1", quantity: 2 }],
      ["put", "/cart/items", "cart", "/cart/items", { productId: "p1", quantity: 3 }],
      ["delete", "/cart/items/p1", "cart", "/cart/items/p1", null],
      ["delete", "/cart", "cart", "/cart", null],

      // Product Service (23 routes)
      ["get", "/products/search?q=shoe&page=2", "product", "/products/search", null, { q: "shoe", page: "2" }],
      ["get", "/products/search/autocomplete?q=sh", "product", "/products/search/autocomplete", null, { q: "sh" }],
      ["get", "/products/search/popular", "product", "/products/search/popular", null],
      ["get", "/products/search/history", "product", "/products/search/history", null],
      ["get", "/products/recommendations/trending", "product", "/products/recommendations/trending", null],
      ["get", "/products/recommendations/personalized", "product", "/products/recommendations/personalized", null],
      ["get", "/products/inventory/summary", "product", "/products/inventory/summary", null],
      ["get", "/products/inventory/reserved", "product", "/products/inventory/reserved", null],
      ["get", "/products/inventory/low-stock", "product", "/products/inventory/low-stock", null],
      ["get", "/products/inventory/out-of-stock", "product", "/products/inventory/out-of-stock", null],
      ["get", "/products/inventory/movements", "product", "/products/inventory/movements", null],
      ["get", "/products/inventory/reservations", "product", "/products/inventory/reservations", null],
      ["post", "/products/inventory/expire-reservations", "product", "/products/inventory/expire-reservations", {}],
      ["get", "/products/analytics/overview", "product", "/products/analytics/overview", null],
      ["get", "/products?limit=10", "product", "/products", null, { limit: "10" }],
      ["get", "/products/type?type=electronics", "product", "/products/type", null, { type: "electronics" }],
      ["get", "/products/p1/similar", "product", "/products/p1/similar", null],
      ["get", "/products/p1/frequently-bought-together", "product", "/products/p1/frequently-bought-together", null],
      ["post", "/products/p1/view", "product", "/products/p1/view", {}],
      ["get", "/products/p1/reviews", "product", "/products/p1/reviews", null],
      ["post", "/products/p1/reviews", "product", "/products/p1/reviews", { rating: 5 }],
      ["post", "/products/p1/stock/add", "product", "/products/p1/stock/add", { quantity: 10 }],
      ["put", "/products/p1/stock", "product", "/products/p1/stock", { stock: 25 }],
      ["get", "/products/p1", "product", "/products/p1", null],
      ["post", "/products", "product", "/products", { pname: "Shoe" }],
      ["put", "/products/p1", "product", "/products/p1", { price: 99 }],
      ["delete", "/products/p1", "product", "/products/p1", null],

      // Order Service (7 routes)
      ["get", "/orders/admin/all?status=confirmed", "order", "/orders/admin/all", null, { status: "confirmed" }],
      ["get", "/orders/admin/analytics", "order", "/orders/admin/analytics", null],
      ["post", "/orders", "order", "/orders", { items: [] }],
      ["get", "/orders", "order", "/orders", null],
      ["get", "/orders/o1", "order", "/orders/o1", null],
      ["put", "/orders/o1/cancel", "order", "/orders/o1/cancel", {}],
      ["patch", "/orders/o1/status", "order", "/orders/o1/status", { status: "shipped" }],

      // Payment Service (12 routes)
      ["post", "/payments/webhook/stripe", "payment", "/payments/webhook/stripe", { id: "evt_1" }],
      ["post", "/payments/webhook/sandbox", "payment", "/payments/webhook/sandbox", { paymentId: "pay1" }],
      ["post", "/payments/webhook", "payment", "/payments/webhook", { paymentId: "pay1" }],
      ["get", "/payments/admin/refunds?status=requested", "payment", "/payments/admin/refunds", null, { status: "requested" }],
      ["post", "/payments/admin/pay1/reconcile", "payment", "/payments/admin/pay1/reconcile", {}],
      ["post", "/payments", "payment", "/payments", { orderId: "o1", method: "card" }],
      ["get", "/payments", "payment", "/payments", null],
      ["get", "/payments/order/o1", "payment", "/payments/order/o1", null],
      ["get", "/payments/pay1", "payment", "/payments/pay1", null],
      ["post", "/payments/pay1/verify", "payment", "/payments/pay1/verify", {}],
      ["post", "/payments/pay1/refund/request", "payment", "/payments/pay1/refund/request", { reason: "Damaged" }],
      ["patch", "/payments/pay1/refund/approve", "payment", "/payments/pay1/approve".replace("/approve", "/refund/approve"), { adminNote: "OK" }],
      ["patch", "/payments/pay1/refund/reject", "payment", "/payments/pay1/refund/reject", { adminNote: "Late" }],

      // Notification Service (3 routes)
      ["post", "/notifications", "notification", "/notifications", { message: "Hi" }],
      ["get", "/notifications?page=1", "notification", "/notifications", null, { page: "1" }],
      ["get", "/notifications/n1", "notification", "/notifications/n1", null],
    ];

    for (const [method, gwPath, expectedService, expectedPath, body, expectedQuery] of routeCases) {
      const headers = {
        Authorization: `Bearer ${customerToken}`,
        "x-idempotency-key": "idem-123",
      };
      const res = await axios({
        method,
        url: `${GW}${gwPath}`,
        data: body || undefined,
        headers,
      });

      assert.strictEqual(res.data.service, expectedService, `Route ${method} ${gwPath} hit wrong service`);
      assert.strictEqual(res.data.path, expectedPath, `Route ${method} ${gwPath} mapped to wrong path`);

      const recorded = mocks[expectedService].requests[mocks[expectedService].requests.length - 1];
      assert.strictEqual(recorded.headers.authorization, `Bearer ${customerToken}`);

      if (expectedQuery) {
        assert.deepStrictEqual({ ...recorded.query }, expectedQuery);
      }
      if (body && ["post", "put", "patch"].includes(method)) {
        assert.deepStrictEqual(recorded.body, body);
      }
      if (expectedService === "order" && method === "post") {
        assert.strictEqual(recorded.headers["x-idempotency-key"], "idem-123");
      }
    }

    // 3. Stripe Webhook Raw-Body & Signature Header Forwarding
    const rawFormattedPayload = '{\n  "id": "evt_raw_check",\n  "type": "payment_intent.succeeded"\n}';
    await axios.post(`${GW}/payments/webhook/stripe`, rawFormattedPayload, {
      headers: {
        "content-type": "application/json",
        "stripe-signature": "t=1700000000,v1=testsig123",
      },
    });
    const lastStripeReq = mocks.payment.requests[mocks.payment.requests.length - 1];
    assert.strictEqual(lastStripeReq.rawBody, rawFormattedPayload, "Stripe rawBody must be preserved byte-for-byte");
    assert.strictEqual(lastStripeReq.headers["stripe-signature"], "t=1700000000,v1=testsig123");

    // 4. Auth & Admin Middleware Tests (Gateway authMiddleware + downstream 401/403 propagation)
    const gatewayAuthMiddleware = require("../api-gateway/src/middlewares/auth.middleware");
    assert.strictEqual(typeof gatewayAuthMiddleware, "function");

    await assert.rejects(
      () => axios.get(`${GW}/orders?__test_auth=require-user`),
      (err) => err.response?.status === 401
    );
    await assert.rejects(
      () =>
        axios.get(`${GW}/payments/admin/refunds?__test_auth=require-admin`, {
          headers: { Authorization: `Bearer ${customerToken}` },
        }),
      (err) => err.response?.status === 403
    );
    const adminAllowed = await axios.get(`${GW}/payments/admin/refunds?__test_auth=require-admin`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(adminAllowed.status, 200);

    // 5. Negative Cases: 400 malformed JSON, 404 unknown/internal routes, obsolete refund route
    await assert.rejects(
      () =>
        axios.post(`${GW}/users/login`, "{bad json", {
          headers: { "content-type": "application/json" },
        }),
      (err) => err.response?.status === 400
    );

    await assert.rejects(
      () => axios.post(`${GW}/internal/inventory/reserve`, {}),
      (err) => err.response?.status === 404 && err.response?.data?.message === "Route not found"
    );

    await assert.rejects(
      () => axios.post(`${GW}/payments/pay1/refund`, { reason: "bypass" }),
      (err) => err.response?.status === 404
    );

    // 6. Downstream Unavailable (503) across all 6 services
    await mocks.user.close();
    await mocks.cart.close();
    await mocks.product.close();
    await mocks.order.close();
    await mocks.payment.close();
    await mocks.notification.close();

    for (const path of ["/users/profile", "/cart", "/products", "/orders", "/payments", "/notifications"]) {
      await assert.rejects(
        () => axios.get(`${GW}${path}`),
        (err) => err.response?.status === 503,
        `Expected 503 when downstream for ${path} is unavailable`
      );
    }

    console.log(`ALL API GATEWAY TESTS PASSED! (${routeCases.length + 1} routes + negative/rawBody/503 checks)`);
  } finally {
    if (gatewayServer) await new Promise((r) => gatewayServer.close(r));
    for (const m of Object.values(mocks)) {
      if (m.server?.listening) await m.close();
    }
  }
}

run().catch((err) => {
  console.error("API Gateway test suite failed:", err);
  process.exit(1);
});
