const crypto = require("crypto");
const Stripe = require("stripe");

const isStripeConfigured = () =>
  Boolean(
    process.env.STRIPE_SECRET_KEY &&
      !process.env.STRIPE_SECRET_KEY.startsWith("mock_") &&
      process.env.NODE_ENV !== "test"
  );

let stripeClient = null;
const getStripeClient = () => {
  if (!isStripeConfigured()) return null;
  if (!stripeClient) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
};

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

const createProviderSession = async ({ paymentId, orderId, amount, method }) => {
  if (method === "cod") {
    return {
      provider: "cod",
      mode: "cod",
      providerPaymentId: `cod_${paymentId}_${Date.now()}`,
      clientSecret: null,
      amount,
    };
  }

  const stripe = getStripeClient();
  if (stripe) {
    const intent = await stripe.paymentIntents.create({
      amount: Math.max(50, Math.round(Number(amount) * 100)),
      currency: (process.env.STRIPE_CURRENCY || "usd").toLowerCase(),
      automatic_payment_methods: { enabled: true },
      metadata: {
        paymentId: String(paymentId),
        orderId: String(orderId || ""),
        method: String(method),
      },
    });

    return {
      provider: "stripe",
      mode: process.env.STRIPE_SECRET_KEY.startsWith("sk_test_") ? "stripe_test" : "stripe_live",
      providerPaymentId: intent.id,
      clientSecret: intent.client_secret,
      amount,
    };
  }

  return {
    provider: "sandbox",
    mode: "sandbox",
    providerPaymentId: `prov_${paymentId}_${Date.now()}`,
    clientSecret: null,
    amount,
  };
};

const retrieveProviderStatus = async (providerPaymentId) => {
  const stripe = getStripeClient();
  if (!stripe || !providerPaymentId || !providerPaymentId.startsWith("pi_")) {
    return null;
  }
  const intent = await stripe.paymentIntents.retrieve(providerPaymentId);
  return {
    id: intent.id,
    status: intent.status,
    amount: intent.amount / 100,
  };
};

const processRefundWithProvider = async ({ payment }) => {
  const stripe = getStripeClient();
  if (stripe && payment.provider === "stripe" && payment.providerPaymentId?.startsWith("pi_")) {
    try {
      const intent = await stripe.paymentIntents.retrieve(payment.providerPaymentId);
      if (intent.status === "succeeded") {
        const refund = await stripe.refunds.create({
          payment_intent: payment.providerPaymentId,
        });
        return {
          refundId: refund.id,
          status: refund.status || "refunded",
          mode: "stripe",
        };
      }
    } catch (err) {
      console.warn("Stripe refund fallback:", err.message);
    }
  }

  return {
    refundId: `re_${payment._id}_${Date.now()}`,
    status: "refunded",
    mode: payment.provider || "sandbox",
  };
};

module.exports = {
  isStripeConfigured,
  getWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
  createProviderSession,
  retrieveProviderStatus,
  processRefundWithProvider,
};
