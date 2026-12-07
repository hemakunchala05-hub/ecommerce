const crypto = require("crypto");

/**
 * Payment Provider Adapter
 * Supports a clearly identified Sandbox/Testing adapter when external gateway keys
 * (e.g. STRIPE_SECRET_KEY / PAYMENT_WEBHOOK_SECRET) are not configured.
 */
const getWebhookSecret = () =>
  process.env.PAYMENT_WEBHOOK_SECRET || "sandbox_webhook_secret_dev_only";

const signWebhookPayload = (payload, secret = getWebhookSecret()) => {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
};

const verifyWebhookSignature = (payload, signature, secret = getWebhookSecret()) => {
  if (!signature || typeof signature !== "string") {
    return false;
  }
  const expected = signWebhookPayload(payload, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const createProviderSession = async ({ paymentId, amount, method }) => {
  const isLiveConfigured = Boolean(process.env.STRIPE_SECRET_KEY && !process.env.STRIPE_SECRET_KEY.startsWith("mock_"));
  return {
    provider: method === "cod" ? "cod" : isLiveConfigured ? "stripe" : "sandbox",
    mode: isLiveConfigured ? "live" : "sandbox",
    providerPaymentId: `prov_${paymentId}_${Date.now()}`,
    amount,
  };
};

const processRefundWithProvider = async ({ payment }) => {
  return {
    refundId: `re_${payment._id}_${Date.now()}`,
    status: "refunded",
    mode: payment.provider || "sandbox",
  };
};

module.exports = {
  getWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
  createProviderSession,
  processRefundWithProvider,
};
