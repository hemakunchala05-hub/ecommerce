const crypto = require("crypto");
const Stripe = require("stripe");

const ZERO_DECIMAL_CURRENCIES = new Set([
  "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga",
  "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf",
]);

const THREE_DECIMAL_CURRENCIES = new Set([
  "bhd", "jod", "kwd", "omr", "tnd",
]);

const createProviderError = (message, statusCode = 500) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

let stripeClient = null;
let lastStripeKey = null;
let testStripeClientOverride = null;

const setStripeClientForTesting = (client) => {
  testStripeClientOverride = client || null;
};

const getConfiguredCurrency = () =>
  (process.env.STRIPE_CURRENCY || "usd").trim().toLowerCase();

const getCurrencyMultiplier = (currency = getConfiguredCurrency()) => {
  const normalized = String(currency || "usd").trim().toLowerCase();
  if (ZERO_DECIMAL_CURRENCIES.has(normalized)) return 1;
  if (THREE_DECIMAL_CURRENCIES.has(normalized)) return 1000;
  return 100;
};

const toSmallestCurrencyUnit = (amount, currency = getConfiguredCurrency()) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw createProviderError("Payment amount must be a positive number", 400);
  }
  const multiplier = getCurrencyMultiplier(currency);
  return Math.round(numericAmount * multiplier);
};

const fromSmallestCurrencyUnit = (amountInSmallest, currency = getConfiguredCurrency()) => {
  const multiplier = getCurrencyMultiplier(currency);
  return Number((Number(amountInSmallest) / multiplier).toFixed(multiplier === 1000 ? 3 : multiplier === 1 ? 0 : 2));
};

const validateStripeKeyEnvironment = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.startsWith("mock_")) return;

  if (key.startsWith("sk_live_") && process.env.NODE_ENV !== "production") {
    throw createProviderError(
      "Live Stripe key (sk_live_) cannot be used outside production",
      500
    );
  }
};

const isStripeConfigured = () => {
  if (testStripeClientOverride) return true;
  validateStripeKeyEnvironment();
  return Boolean(
    process.env.STRIPE_SECRET_KEY &&
      !process.env.STRIPE_SECRET_KEY.startsWith("mock_") &&
      process.env.NODE_ENV !== "test"
  );
};

const getStripeClient = () => {
  if (testStripeClientOverride) {
    return testStripeClientOverride;
  }
  if (!isStripeConfigured()) return null;

  const key = process.env.STRIPE_SECRET_KEY;
  if (!stripeClient || lastStripeKey !== key) {
    stripeClient = new Stripe(key);
    lastStripeKey = key;
  }
  return stripeClient;
};

const getWebhookSecret = () => {
  if (process.env.NODE_ENV === "production" && !process.env.PAYMENT_WEBHOOK_SECRET) {
    throw createProviderError("PAYMENT_WEBHOOK_SECRET is required in production", 500);
  }
  return process.env.PAYMENT_WEBHOOK_SECRET || "sandbox_webhook_secret_dev_only";
};

const signWebhookPayload = (payload, secret = getWebhookSecret()) => {
  const body = Buffer.isBuffer(payload)
    ? payload
    : typeof payload === "string"
      ? payload
      : JSON.stringify(payload);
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

const constructStripeWebhookEvent = (rawBody, signature) => {
  const stripe = getStripeClient();
  if (!stripe) {
    throw createProviderError("Stripe is not configured", 503);
  }
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    throw createProviderError("STRIPE_WEBHOOK_SECRET is not configured", 500);
  }
  if (!signature || typeof signature !== "string") {
    throw createProviderError("Missing stripe-signature header", 401);
  }
  if (!rawBody || (!Buffer.isBuffer(rawBody) && typeof rawBody !== "string")) {
    throw createProviderError("Raw request body is required for Stripe webhook verification", 400);
  }

  try {
    return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    throw createProviderError(`Invalid Stripe webhook signature: ${err.message}`, 401);
  }
};

const createProviderSession = async ({ paymentId, orderId, amount, method, currency }) => {
  const resolvedCurrency = (currency || getConfiguredCurrency()).toLowerCase();

  if (method === "cod") {
    return {
      provider: "cod",
      mode: "cod",
      providerPaymentId: `cod_${paymentId}_${Date.now()}`,
      clientSecret: null,
      amount,
      currency: resolvedCurrency,
    };
  }

  const stripe = getStripeClient();
  if (stripe) {
    const unitAmount = toSmallestCurrencyUnit(amount, resolvedCurrency);
    let intent;
    try {
      intent = await stripe.paymentIntents.create({
        amount: unitAmount,
        currency: resolvedCurrency,
        automatic_payment_methods: { enabled: true },
        metadata: {
          paymentId: String(paymentId),
          orderId: String(orderId || ""),
          method: String(method),
        },
      });
    } catch (err) {
      throw createProviderError(
        err.message || "Failed to create Stripe PaymentIntent",
        err.statusCode || 502
      );
    }

    const isTestKey =
      Boolean(testStripeClientOverride) ||
      Boolean(process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_"));

    return {
      provider: "stripe",
      mode: isTestKey ? "stripe_test" : "stripe_live",
      providerPaymentId: intent.id,
      clientSecret: intent.client_secret,
      amount,
      currency: resolvedCurrency,
    };
  }

  return {
    provider: "sandbox",
    mode: "sandbox",
    providerPaymentId: `prov_${paymentId}_${Date.now()}`,
    clientSecret: null,
    amount,
    currency: resolvedCurrency,
  };
};

const validateStripeIntentAgainstPayment = (intent, payment) => {
  if (!intent || !intent.id) {
    throw createProviderError("Invalid Stripe PaymentIntent", 502);
  }
  if (payment.providerPaymentId && intent.id !== payment.providerPaymentId) {
    throw createProviderError("PaymentIntent ID mismatch", 400);
  }

  const expectedCurrency = (payment.currency || getConfiguredCurrency()).toLowerCase();
  if (String(intent.currency || "").toLowerCase() !== expectedCurrency) {
    throw createProviderError("Payment currency mismatch", 400);
  }

  const expectedSmallest = toSmallestCurrencyUnit(payment.amount, expectedCurrency);
  if (Number(intent.amount) !== expectedSmallest) {
    throw createProviderError("Payment amount mismatch", 400);
  }

  if (intent.metadata?.paymentId && String(intent.metadata.paymentId) !== String(payment._id)) {
    throw createProviderError("PaymentIntent metadata paymentId mismatch", 400);
  }
  if (intent.metadata?.orderId && String(intent.metadata.orderId) !== String(payment.orderId)) {
    throw createProviderError("PaymentIntent metadata orderId mismatch", 400);
  }
};

const retrieveProviderStatus = async (payment) => {
  const stripe = getStripeClient();
  const providerPaymentId = typeof payment === "string" ? payment : payment?.providerPaymentId;
  if (!stripe || !providerPaymentId || !providerPaymentId.startsWith("pi_")) {
    return null;
  }

  const intent = await stripe.paymentIntents.retrieve(providerPaymentId);
  if (typeof payment === "object" && payment !== null) {
    validateStripeIntentAgainstPayment(intent, payment);
  }

  const currency = String(intent.currency || getConfiguredCurrency()).toLowerCase();
  return {
    id: intent.id,
    status: intent.status,
    amount: fromSmallestCurrencyUnit(intent.amount, currency),
    currency,
    transactionId: intent.latest_charge ? String(intent.latest_charge) : intent.id,
    metadata: intent.metadata || {},
  };
};

const processRefundWithProvider = async ({ payment }) => {
  if (payment.provider === "stripe") {
    const stripe = getStripeClient();

    if (!stripe || !payment.providerPaymentId?.startsWith("pi_")) {
      throw createProviderError("Stripe is not configured or payment ID is invalid", 502);
    }

    const intent = await stripe.paymentIntents.retrieve(payment.providerPaymentId);

    if (intent.status !== "succeeded") {
      throw createProviderError(
        `Cannot refund Stripe payment with status '${intent.status}'`,
        400
      );
    }

    let refund;
    try {
      refund = await stripe.refunds.create(
        {
          payment_intent: payment.providerPaymentId,
        },
        {
          idempotencyKey: `refund_${payment._id}`,
        }
      );
    } catch (err) {
      throw createProviderError(
        err.message || "Stripe refund request failed",
        err.statusCode || 502
      );
    }

    if (refund.status !== "succeeded") {
      throw createProviderError(
        `Stripe refund is not completed. Current status: ${refund.status}`,
        502
      );
    }

    return {
      refundId: refund.id,
      status: refund.status,
      mode: payment.mode === "stripe_live" ? "stripe_live" : "stripe_test",
      simulated: false,
    };
  }

  if (payment.provider === "sandbox") {
    return {
      refundId: `sandbox_refund_${payment._id}`,
      status: "succeeded",
      mode: "sandbox",
      simulated: true,
    };
  }

  if (payment.provider === "cod") {
    throw createProviderError(
      "Cash on Delivery (COD) payments cannot be automatically refunded; manual settlement is required",
      400
    );
  }

  throw createProviderError(
    `Refund processing is not supported for provider '${payment.provider}'`,
    400
  );
};

module.exports = {
  getConfiguredCurrency,
  toSmallestCurrencyUnit,
  fromSmallestCurrencyUnit,
  isStripeConfigured,
  getStripeClient,
  setStripeClientForTesting,
  getWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
  constructStripeWebhookEvent,
  validateStripeIntentAgainstPayment,
  createProviderSession,
  retrieveProviderStatus,
  processRefundWithProvider,
};
