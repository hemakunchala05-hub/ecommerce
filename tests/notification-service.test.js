const assert = require("assert");
const http = require("http");
const axios = require("axios");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const { MongoMemoryServer } = require("mongodb-memory-server");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_notification_suite";
process.env.INTERNAL_SERVICE_SECRET = "test_internal_secret_notification_suite";

const makeToken = (id, email, role = "customer") =>
  jwt.sign({ userId: String(id), email, role }, process.env.JWT_SECRET, { expiresIn: "1h" });

async function run() {
  let mongo;
  let server;
  const originalCreateTransport = nodemailer.createTransport;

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

    // 2. Simulated dev mode (no EMAIL_USER/EMAIL_PASS) -> 201, status "sent"
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;

    const devRes = await axios.post(
      `${URL}/notifications`,
      {
        recipient: "someone-else@evil.com", // non-admin must use req.user.email
        type: "order_confirmation",
        subject: "Order #1",
        message: "Confirmed",
      },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(devRes.status, 201);
    assert.strictEqual(devRes.data.success, true);
    assert.strictEqual(devRes.data.data.status, "sent");
    assert.strictEqual(devRes.data.data.recipient, "alice@test.local");

    // 3. SMTP Failure (535-5.7.8 Username and Password not accepted) -> best-effort: saved to DB, returns 201!
    process.env.EMAIL_USER = "test-sender@gmail.com";
    process.env.EMAIL_PASS = "wrong_app_password";
    nodemailer.createTransport = () => ({
      sendMail: async () => {
        const err = new Error("Invalid login: 535-5.7.8 Username and Password not accepted.");
        err.responseCode = 535;
        err.code = "EAUTH";
        throw err;
      },
    });

    const smtpFailRes = await axios.post(
      `${URL}/notifications`,
      {
        type: "payment_update",
        subject: "Payment Succeeded",
        message: "Your payment succeeded",
      },
      { headers: { Authorization: `Bearer ${aliceToken}` } }
    );
    assert.strictEqual(smtpFailRes.status, 201);
    assert.strictEqual(smtpFailRes.data.success, true);
    assert.strictEqual(smtpFailRes.data.data.status, "failed");

    const savedInDb = await Notification.findById(smtpFailRes.data.data._id);
    assert.ok(savedInDb, "Notification must be persisted in MongoDB even when SMTP fails");
    assert.strictEqual(savedInDb.status, "failed");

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

    // 4. Internal event with SMTP failure -> returns 201 and saves in DB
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
    assert.strictEqual(internalRes.data.data.status, "failed");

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
    nodemailer.createTransport = originalCreateTransport;
    if (server) await new Promise((r) => server.close(r));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongo) await mongo.stop();
  }
}

run().catch((err) => {
  console.error("Notification Service test suite failed:", err);
  process.exit(1);
});
