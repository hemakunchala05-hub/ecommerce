const assert = require("assert");
const http = require("http");
const axios = require("axios");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_notification_suite";
process.env.INTERNAL_SERVICE_SECRET = "test_internal_secret_notification_suite";

const makeToken = (id, email, role = "customer") =>
  jwt.sign({ userId: String(id), email, role }, process.env.JWT_SECRET, { expiresIn: "1h" });

async function run() {
  let mongo;
  let server;
  try {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri(), { dbName: "notification_unit_test_db" });

    const app = require("../services/notification-service/src/app");
    const Notification = require("../services/notification-service/src/models/notification.model");

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const URL = `http://127.0.0.1:${server.address().port}`;

    const aliceId = new mongoose.Types.ObjectId();
    const bobId = new mongoose.Types.ObjectId();
    const aliceToken = makeToken(aliceId, "alice@test.local", "customer");
    const bobToken = makeToken(bobId, "bob@test.local", "customer");

    // 1. Auth & Validation checks
    await assert.rejects(
      () => axios.post(`${URL}/notifications`, { type: "order_confirmation", subject: "Hi", message: "Body" }),
      (err) => err.response?.status === 401
    );

    await assert.rejects(
      () =>
        axios.post(
          `${URL}/notifications`,
          { type: "invalid_type", subject: "Hi", message: "Body" },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 400
    );

    await assert.rejects(
      () =>
        axios.post(
          `${URL}/notifications`,
          { type: "order_confirmation", subject: "Hi" },
          { headers: { Authorization: `Bearer ${aliceToken}` } }
        ),
      (err) => err.response?.status === 400
    );

    // 2. In-app notification -> 201, status "sent"
    const inAppRes = await axios.post(
      `${URL}/notifications`,
      {
        recipient: "someone-else@evil.com", // non-admin must use req.user.email
        type: "order_confirmation",
        subject: "Order #1",
        message: "Confirmed",
      },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(inAppRes.status, 201);
    assert.strictEqual(inAppRes.data.success, true);
    assert.strictEqual(inAppRes.data.data.status, "sent");
    assert.strictEqual(inAppRes.data.data.channel, "in_app");
    assert.strictEqual(inAppRes.data.data.recipient, String(aliceId));

    // 3. A second in-app notification is persisted
    const secondRes = await axios.post(
      `${URL}/notifications`,
      {
        type: "payment_update",
        subject: "Payment Succeeded",
        message: "Your payment succeeded",
      },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(secondRes.status, 201);
    assert.strictEqual(secondRes.data.success, true);
    assert.strictEqual(secondRes.data.data.status, "sent");

    const savedInDb = await Notification.findById(secondRes.data.data._id);
    assert.ok(savedInDb, "Notification must be persisted in MongoDB");
    assert.strictEqual(savedInDb.status, "sent");

    // User can still retrieve the notification
    const listRes = await axios.get(`${URL}/notifications`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.data.count, 2);

    const singleRes = await axios.get(`${URL}/notifications/${savedInDb._id}`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.strictEqual(singleRes.status, 200);

    // Ownership check: Bob cannot read Alice's notification
    await assert.rejects(
      () =>
        axios.get(`${URL}/notifications/${savedInDb._id}`, {
          headers: { Authorization: `Bearer ${bobToken}` },
        }),
      (err) => err.response?.status === 404
    );

    // 4. Internal event -> returns 201 and saves in DB
    await assert.rejects(
      () => axios.post(`${URL}/internal/events`, { userId: String(aliceId), type: "order_status_update" }),
      (err) => err.response?.status === 401
    );

    const internalRes = await axios.post(
      `${URL}/internal/events`,
      {
        userId: String(aliceId),
        type: "order_status_update",
        orderId: "ord_123",
        status: "shipped",
      },
      { headers: { "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET } }
    );
    assert.strictEqual(internalRes.status, 201);
    assert.strictEqual(internalRes.data.success, true);
    assert.strictEqual(internalRes.data.data.status, "sent");
    assert.strictEqual(internalRes.data.data.channel, "in_app");

    // 5. MongoDB persistence failure -> returns error (500), does NOT falsely succeed
    await assert.rejects(
      () =>
        axios.post(
          `${URL}/internal/events`,
          {
            userId: "not_an_object_id",
            type: "order_status_update",
            orderId: "ord_bad",
            status: "shipped",
          },
          { headers: { "x-internal-service-secret": process.env.INTERNAL_SERVICE_SECRET } }
        ),
      (err) => err.response?.status >= 400
    );

    console.log("ALL NOTIFICATION SERVICE TESTS PASSED!");
  } finally {
    if (server) await new Promise((r) => server.close(r));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongo) await mongo.stop();
  }
}

run().catch((err) => {
  console.error("Notification Service test suite failed:", err);
  process.exit(1);
});
