const assert = require("assert");
const http = require("http");
const crypto = require("crypto");
const express = require("express");
const axios = require("axios");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_payment_suite";
process.env.INTERNAL_SERVICE_SECRET = "test_internal_secret_payment_suite";
process.env.PAYMENT_WEBHOOK_SECRET = "test_sandbox_webhook_secret";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_stripe_secret";
process.env.STRIPE_CURRENCY = "usd";

const makeToken = (id, role = "customer") =>
  jwt.sign({ userId: String(id), role }, process.env.JWT_SECRET, { expiresIn: "1h" });

async function run() {
  let mongo;
  let mockServicesServer;
  let paymentServer;

  // Track downstream calls and order state in mock services
  const mockState = {
    orders: new Map(),
    orderStatusCalls: [],
    inventoryCommitCalls: [],
    inventoryReleaseCalls: [],
    notifications: [],
    failInventoryCommitOnce: false,
  };

  try {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri(), { dbName: "payment_unit_test_db" });

    // Start mock downstream Order / Product / Notification server
    const mockApp = express();
    mockApp.use(express.json());

    mockApp.get("/orders/:id", (req, res) => {
      const order = mockState.orders.get(req.params.id);
      if (!order) return res.status(404).json({ success: false, message: "Order not found" });
      return res.json({ success: true, data: order });
    });

    mockApp.patch("/orders/:id/status", (req, res) => {
      if (req.headers["x-internal-service-secret"] !== process.env.INTERNAL_SERVICE_SECRET) {
        return res.status(401).json({ success: false, message: "Unauthorized" });
      }
      const order = mockState.orders.get(req.params.id);
      if (!order) return res.status(404).json({ success: false, message: "Order not found" });
      const { status, paymentId, paymentStatus, note } = req.body;
      mockState.orderStatusCalls.push({ orderId: req.params.id, status, paymentId, paymentStatus, note });
      order.status = status;
      if (paymentId) order.paymentId = paymentId;
      if (paymentStatus) order.paymentStatus = paymentStatus;
      return res.json({ success: true, data: order });
    });

    mockApp.post("/internal/inventory/commit", (req, res) => {
      if (req.headers["x-internal-service-secret"] !== process.env.INTERNAL_SERVICE_SECRET) {
        return res.status(401).json({ success: false, message: "Unauthorized" });
      }
      if (mockState.failInventoryCommitOnce) {
        mockState.failInventoryCommitOnce = false;
        return res.status(503).json({ success: false, message: "Product service unavailable" });
      }
      mockState.inventoryCommitCalls.push(req.body);
      return res.json({ success: true });
    });

    mockApp.post("/internal/inventory/release", (req, res) => {
      if (req.headers["x-internal-service-secret"] !== process.env.INTERNAL_SERVICE_SECRET) {
        return res.status(401).json({ success: false, message: "Unauthorized" });
      }
      mockState.inventoryReleaseCalls.push(req.body);
      return res.json({ success: true });
    });

    mockApp.post("/internal/events", (req, res) => {
      mockState.notifications.push(req.body);
      return res.status(201).json({ success: true });
    });

    mockServicesServer = http.createServer(mockApp);
    await new Promise((resolve) => mockServicesServer.listen(0, "127.0.0.1", resolve));
    const mockPort = mockServicesServer.address().port;
    const mockUrl = `http://127.0.0.1:${mockPort}`;

    process.env.ORDER_SERVICE_URL = mockUrl;
    process.env.PRODUCT_SERVICE_URL = mockUrl;
    process.env.NOTIFICATION_SERVICE_URL = mockUrl;

    const freshPaymentApp = require("../services/payment-service/src/app");
    const Payment = require("../services/payment-service/src/models/payment.model");
    const freshAdapter = require("../services/payment-service/src/services/payment-provider.adapter");

    paymentServer = http.createServer(freshPaymentApp);
    await new Promise((resolve) => paymentServer.listen(0, "127.0.0.1", resolve));
    const payPort = paymentServer.address().port;
    const PAY_URL = `http://127.0.0.1:${payPort}`;

    const aliceId = new mongoose.Types.ObjectId();
    const bobId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const aliceToken = makeToken(aliceId, "customer");
    const bobToken = makeToken(bobId, "customer");
    const adminToken = makeToken(adminId, "admin");

    // -----------------------------------------------------------------------
    // 1. Configuration & Currency Unit Conversion Tests
    // -----------------------------------------------------------------------
    assert.strictEqual(freshAdapter.toSmallestCurrencyUnit(12.34, "usd"), 1234);
    assert.strictEqual(freshAdapter.toSmallestCurrencyUnit(0.1, "usd"), 10, "Must not silently clamp to 50 cents");
    assert.strictEqual(freshAdapter.toSmallestCurrencyUnit(500, "jpy"), 500, "Zero-decimal currency JPY");
    assert.strictEqual(freshAdapter.fromSmallestCurrencyUnit(1234, "usd"), 12.34);
    assert.strictEqual(freshAdapter.fromSmallestCurrencyUnit(500, "jpy"), 500);

    // Live Stripe key must be rejected in non-production
    const prevStripeKey = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_live_forbidden_in_dev";
    assert.throws(() => freshAdapter.isStripeConfigured(), /Live Stripe key/);
    process.env.STRIPE_SECRET_KEY = prevStripeKey;

    // -----------------------------------------------------------------------
    // 2. Sandbox Payment: Customer CANNOT fake payment success via /verify
    // -----------------------------------------------------------------------
    const order1Id = String(new mongoose.Types.ObjectId());
    mockState.orders.set(order1Id, {
      _id: order1Id,
      userId: String(aliceId),
      totalAmount: 150,
      status: "pending",
    });

    const initSandbox = await axios.post(
      `${PAY_URL}/payments`,
      { orderId: order1Id, method: "card" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(initSandbox.status, 201);
    const sandboxPayment = initSandbox.data.data;
    assert.strictEqual(sandboxPayment.provider, "sandbox");
    assert.strictEqual(sandboxPayment.status, "pending");

    // Duplicate payment initiation -> 409
    await assert.rejects(
      () =>
        axios.post(
          `${PAY_URL}/payments`,
          { orderId: order1Id, method: "card" },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 409
    );

    // Customer tries to fake payment success via /verify
    await assert.rejects(
      () =>
        axios.post(
          `${PAY_URL}/payments/${sandboxPayment._id}/verify`,
          { status: "success", transactionId: "fake_tx_123" },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 400
    );
    const afterFakeAttempt = await Payment.findById(sandboxPayment._id);
    assert.strictEqual(afterFakeAttempt.status, "pending");

    // Bob cannot access Alice's payment
    await assert.rejects(
      () =>
        axios.get(`${PAY_URL}/payments/${sandboxPayment._id}`, {
          headers: { Authorization: `Bearer ${bobToken}` },
        }),
      (err) => err.response?.status === 404
    );

    // Invalid sandbox webhook signature -> 401
    await assert.rejects(
      () =>
        axios.post(
          `${PAY_URL}/payments/webhook/sandbox`,
          { paymentId: sandboxPayment._id, status: "success", eventId: "sb_evt_1" },
          { headers: { "x-webhook-signature": "bad_sig" } }
        ),
      (err) => err.response?.status === 401
    );

    // Valid sandbox webhook -> marks success
    const sbPayload = JSON.stringify({
      paymentId: sandboxPayment._id,
      status: "success",
      transactionId: "sb_tx_1",
      eventId: "sb_evt_1",
    });
    const sbSig = crypto
      .createHmac("sha256", process.env.PAYMENT_WEBHOOK_SECRET)
      .update(sbPayload)
      .digest("hex");

    const sbWebhookRes = await axios.post(`${PAY_URL}/payments/webhook/sandbox`, sbPayload, {
      headers: {
        "content-type": "application/json",
        "x-webhook-signature": sbSig,
      },
    });
    assert.strictEqual(sbWebhookRes.status, 200);
    assert.strictEqual(sbWebhookRes.data.data.status, "success");

    // Sandbox refund workflow: request -> non-admin rejected -> admin approves (simulated)
    const sbRefundReq = await axios.post(
      `${PAY_URL}/payments/${sandboxPayment._id}/refund/request`,
      { reason: "Item damaged" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(sbRefundReq.status, 201);

    // Duplicate refund request -> 409
    await assert.rejects(
      () =>
        axios.post(
          `${PAY_URL}/payments/${sandboxPayment._id}/refund/request`,
          { reason: "Duplicate" },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 409
    );

    // Non-admin cannot access refund administration -> 403
    await assert.rejects(
      () =>
        axios.get(`${PAY_URL}/payments/admin/refunds`, {
          headers: { Authorization: `Bearer ${aliceToken}` },
        }),
      (err) => err.response?.status === 403
    );
    await assert.rejects(
      () =>
        axios.patch(
          `${PAY_URL}/payments/${sandboxPayment._id}/refund/approve`,
          {},
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 403
    );

    // Admin approves sandbox refund -> explicitly marked simulated
    const sbApprove = await axios.patch(
      `${PAY_URL}/payments/${sandboxPayment._id}/refund/approve`,
      { adminNote: "Sandbox approval" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(sbApprove.status, 200);
    assert.strictEqual(sbApprove.data.data.status, "refunded");
    assert.strictEqual(sbApprove.data.data.simulated, true);
    assert.strictEqual(mockState.orders.get(order1Id).status, "refunded");

    // Duplicate refund approval -> idempotent
    const sbApproveDup = await axios.patch(
      `${PAY_URL}/payments/${sandboxPayment._id}/refund/approve`,
      { adminNote: "Retry" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(sbApproveDup.status, 200);
    assert.strictEqual(sbApproveDup.data.data.status, "refunded");

    // -----------------------------------------------------------------------
    // 3. Stripe Integration Tests (Mocked Stripe SDK)
    // -----------------------------------------------------------------------
    const stripeState = {
      intentStatus: "requires_payment_method",
      refundShouldFail: false,
      refundCalls: 0,
      lastCreatedIntentParams: null,
    };

    const mockStripeClient = {
      paymentIntents: {
        create: async (params) => {
          stripeState.lastCreatedIntentParams = params;
          return {
            id: `pi_test_${Date.now()}`,
            client_secret: "pi_test_secret",
            amount: params.amount,
            currency: params.currency,
            metadata: params.metadata,
            status: stripeState.intentStatus,
          };
        },
        retrieve: async (id) => {
          const p = await Payment.findOne({ providerPaymentId: id });
          return {
            id,
            amount: freshAdapter.toSmallestCurrencyUnit(p.amount, p.currency),
            currency: p.currency,
            metadata: { paymentId: String(p._id), orderId: String(p.orderId) },
            status: stripeState.intentStatus,
            latest_charge: stripeState.intentStatus === "succeeded" ? `ch_${id}` : null,
          };
        },
      },
      webhooks: {
        constructEvent: (rawBody, sig, secret) => {
          if (sig !== "valid_stripe_sig" || secret !== process.env.STRIPE_WEBHOOK_SECRET) {
            throw new Error("Signature mismatch");
          }
          assert.ok(Buffer.isBuffer(rawBody), "constructEvent must receive raw Buffer");
          return JSON.parse(rawBody.toString("utf8"));
        },
      },
      refunds: {
        create: async () => {
          stripeState.refundCalls += 1;
          if (stripeState.refundShouldFail) {
            throw new Error("Stripe API refund failure");
          }
          return { id: `re_test_${stripeState.refundCalls}`, status: "succeeded" };
        },
      },
    };

    freshAdapter.setStripeClientForTesting(mockStripeClient);

    // Order 2: Stripe payment success + webhook + idempotency + refund failure/approval
    const order2Id = String(new mongoose.Types.ObjectId());
    mockState.orders.set(order2Id, {
      _id: order2Id,
      userId: String(aliceId),
      totalAmount: 249.5,
      status: "pending",
    });

    const initStripe = await axios.post(
      `${PAY_URL}/payments`,
      { orderId: order2Id, method: "card" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(initStripe.status, 201);
    const stripePayment = initStripe.data.data;
    assert.strictEqual(stripePayment.provider, "stripe");
    assert.strictEqual(stripeState.lastCreatedIntentParams.amount, 24950);
    assert.strictEqual(stripeState.lastCreatedIntentParams.currency, "usd");

    // Customer calls /verify while Stripe intent is still requires_payment_method -> remains pending
    const verifyPending = await axios.post(
      `${PAY_URL}/payments/${stripePayment._id}/verify`,
      { status: "success" }, // ignored!
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(verifyPending.data.data.status, "pending");

    // Invalid Stripe webhook signature -> 401
    await assert.rejects(
      () =>
        axios.post(
          `${PAY_URL}/payments/webhook/stripe`,
          { id: "evt_bad", type: "payment_intent.succeeded", data: { object: { id: stripePayment.providerPaymentId } } },
          { headers: { "stripe-signature": "wrong_sig" } }
        ),
      (err) => err.response?.status === 401
    );

    // Sandbox webhook must NOT work on a Stripe payment -> 400
    const fakeSbForStripe = JSON.stringify({
      paymentId: stripePayment._id,
      status: "success",
      eventId: "sb_on_stripe",
    });
    const fakeSbSig = crypto
      .createHmac("sha256", process.env.PAYMENT_WEBHOOK_SECRET)
      .update(fakeSbForStripe)
      .digest("hex");
    await assert.rejects(
      () =>
        axios.post(`${PAY_URL}/payments/webhook/sandbox`, fakeSbForStripe, {
          headers: { "content-type": "application/json", "x-webhook-signature": fakeSbSig },
        }),
      (err) => err.response?.status === 400
    );

    // Valid Stripe webhook event -> marks success, confirms order, commits inventory
    const commitCountBefore = mockState.inventoryCommitCalls.length;
    stripeState.intentStatus = "succeeded";
    const stripeSuccessEvent = JSON.stringify({
      id: "evt_stripe_success_1",
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: stripePayment.providerPaymentId,
          amount: 24950,
          currency: "usd",
          status: "succeeded",
          latest_charge: "ch_real_123",
          metadata: { paymentId: stripePayment._id, orderId: order2Id },
        },
      },
    });

    const stripeWebhookRes = await axios.post(`${PAY_URL}/payments/webhook/stripe`, stripeSuccessEvent, {
      headers: { "content-type": "application/json", "stripe-signature": "valid_stripe_sig" },
    });
    assert.strictEqual(stripeWebhookRes.status, 200);
    assert.strictEqual(stripeWebhookRes.data.data.status, "success");
    assert.strictEqual(stripeWebhookRes.data.data.transactionId, "ch_real_123");
    assert.strictEqual(mockState.orders.get(order2Id).status, "confirmed");
    assert.strictEqual(mockState.inventoryCommitCalls.length, commitCountBefore + 1);

    // Duplicate Stripe webhook event -> idempotent, no extra inventory commit
    const stripeWebhookDup = await axios.post(`${PAY_URL}/payments/webhook/stripe`, stripeSuccessEvent, {
      headers: { "content-type": "application/json", "stripe-signature": "valid_stripe_sig" },
    });
    assert.strictEqual(stripeWebhookDup.status, 200);
    assert.strictEqual(mockState.inventoryCommitCalls.length, commitCountBefore + 1);

    // Customer requests refund on Stripe payment
    await axios.post(
      `${PAY_URL}/payments/${stripePayment._id}/refund/request`,
      { reason: "Changed mind" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );

    // Failed provider refund -> payment MUST stay success (NOT refunded)
    stripeState.refundShouldFail = true;
    await assert.rejects(
      () =>
        axios.patch(
          `${PAY_URL}/payments/${stripePayment._id}/refund/approve`,
          { adminNote: "Attempt 1" },
          { headers: { Authorization: `Bearer ${adminToken}` } }
        ),
      (err) => err.response?.status === 502
    );
    const afterFailedRefund = await Payment.findById(stripePayment._id);
    assert.strictEqual(afterFailedRefund.status, "success");
    assert.strictEqual(afterFailedRefund.refundProcessing, false);
    assert.strictEqual(mockState.orders.get(order2Id).status, "confirmed");

    // Retry admin approval after provider recovers -> succeeds
    stripeState.refundShouldFail = false;
    const stripeRefundOk = await axios.patch(
      `${PAY_URL}/payments/${stripePayment._id}/refund/approve`,
      { adminNote: "Attempt 2" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(stripeRefundOk.status, 200);
    assert.strictEqual(stripeRefundOk.data.data.status, "refunded");
    assert.strictEqual(stripeRefundOk.data.data.simulated, false);
    assert.strictEqual(mockState.orders.get(order2Id).status, "refunded");

    // -----------------------------------------------------------------------
    // 4. Stripe Failure Webhook -> releases inventory & marks payment_failed
    // -----------------------------------------------------------------------
    const order3Id = String(new mongoose.Types.ObjectId());
    mockState.orders.set(order3Id, {
      _id: order3Id,
      userId: String(aliceId),
      totalAmount: 99,
      status: "pending",
    });
    stripeState.intentStatus = "requires_payment_method";
    const initStripeFail = await axios.post(
      `${PAY_URL}/payments`,
      { orderId: order3Id, method: "card" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    const failPayment = initStripeFail.data.data;

    const releaseCountBefore = mockState.inventoryReleaseCalls.length;
    const stripeFailEvent = JSON.stringify({
      id: "evt_stripe_fail_1",
      type: "payment_intent.payment_failed",
      data: {
        object: {
          id: failPayment.providerPaymentId,
          amount: 9900,
          currency: "usd",
          status: "requires_payment_method",
          metadata: { paymentId: failPayment._id, orderId: order3Id },
        },
      },
    });
    const failRes = await axios.post(`${PAY_URL}/payments/webhook/stripe`, stripeFailEvent, {
      headers: { "content-type": "application/json", "stripe-signature": "valid_stripe_sig" },
    });
    assert.strictEqual(failRes.status, 200);
    assert.strictEqual(failRes.data.data.status, "failed");
    assert.strictEqual(mockState.orders.get(order3Id).status, "payment_failed");
    assert.strictEqual(mockState.inventoryReleaseCalls.length, releaseCountBefore + 1);

    // -----------------------------------------------------------------------
    // 5. Admin Refund Rejection & Inventory Reconciliation Failure Handling
    // -----------------------------------------------------------------------
    const order4Id = String(new mongoose.Types.ObjectId());
    mockState.orders.set(order4Id, {
      _id: order4Id,
      userId: String(aliceId),
      totalAmount: 75,
      status: "pending",
    });
    const initOrder4 = await axios.post(
      `${PAY_URL}/payments`,
      { orderId: order4Id, method: "card" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    const p4 = initOrder4.data.data;

    // Simulate inventory commit failure during Stripe webhook
    mockState.failInventoryCommitOnce = true;
    stripeState.intentStatus = "succeeded";
    const p4Event = JSON.stringify({
      id: "evt_stripe_inv_fail",
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: p4.providerPaymentId,
          amount: 7500,
          currency: "usd",
          status: "succeeded",
          latest_charge: "ch_p4_1",
          metadata: { paymentId: p4._id, orderId: order4Id },
        },
      },
    });

    await assert.rejects(
      () =>
        axios.post(`${PAY_URL}/payments/webhook/stripe`, p4Event, {
          headers: { "content-type": "application/json", "stripe-signature": "valid_stripe_sig" },
        }),
      (err) => err.response?.status === 502
    );
    const p4AfterInvFail = await Payment.findById(p4._id);
    assert.strictEqual(p4AfterInvFail.reconciliation.inventorySynced, false);

    // Reconcile via admin endpoint -> succeeds
    const reconcileRes = await axios.post(
      `${PAY_URL}/payments/admin/${p4._id}/reconcile`,
      {},
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(reconcileRes.status, 200);
    assert.strictEqual(reconcileRes.data.data.reconciliation.inventorySynced, true);

    // Customer requests refund -> Admin rejects (requires reason)
    await axios.post(
      `${PAY_URL}/payments/${p4._id}/refund/request`,
      { reason: "No longer needed" },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    await assert.rejects(
      () =>
        axios.patch(
          `${PAY_URL}/payments/${p4._id}/refund/reject`,
          { adminNote: "   " },
          { headers: { Authorization: `Bearer ${adminToken}` } }
        ),
      (err) => err.response?.status === 400
    );
    const rejectRes = await axios.patch(
      `${PAY_URL}/payments/${p4._id}/refund/reject`,
      { adminNote: "Outside return window" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(rejectRes.status, 200);
    assert.strictEqual(rejectRes.data.data.refundRequest.status, "rejected");

    // -----------------------------------------------------------------------
    // 6. COD Refund Guard
    // -----------------------------------------------------------------------
    const codPayment = await Payment.create({
      orderId: new mongoose.Types.ObjectId(),
      userId: aliceId,
      amount: 50,
      currency: "usd",
      method: "cod",
      status: "success",
      provider: "cod",
      mode: "cod",
      refundRequest: { status: "requested", reason: "COD return", requestedAt: new Date() },
    });
    await assert.rejects(
      () =>
        axios.patch(
          `${PAY_URL}/payments/${codPayment._id}/refund/approve`,
          { adminNote: "Try COD auto refund" },
          { headers: { Authorization: `Bearer ${adminToken}` } }
        ),
      (err) => err.response?.status === 400 && /manual settlement/i.test(err.response?.data?.message)
    );

    console.log("ALL PAYMENT SERVICE SECURITY & WORKFLOW TESTS PASSED!");
  } finally {
    if (paymentServer) await new Promise((r) => paymentServer.close(r));
    if (mockServicesServer) await new Promise((r) => mockServicesServer.close(r));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongo) await mongo.stop();
  }
}

run().catch((err) => {
  console.error("Payment Service test suite failed:", err);
  process.exit(1);
});
