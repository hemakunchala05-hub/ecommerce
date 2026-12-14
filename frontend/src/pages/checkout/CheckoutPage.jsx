import { Elements } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { AnimatePresence, motion } from "framer-motion";
import { useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { createOrder } from "../../api/orders";
import { getPayment, getPaymentsByOrder, initiatePayment } from "../../api/payments";
import StripePayForm from "../../components/checkout/StripePayForm";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import StatusBadge from "../../components/common/StatusBadge";
import { PAYMENT_METHODS } from "../../constants";
import { useAuthStore } from "../../store/authStore";
import { useCartStore } from "../../store/cartStore";
import { formatCurrency } from "../../utils/format";
import { cartSubtotal, getProductName } from "../../utils/product";

const stripePromise = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY
  ? loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY)
  : Promise.resolve(null);

function makeKey() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `lunara-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function CheckoutPage() {
  const user = useAuthStore((s) => s.user);
  const { cart, fetchCart } = useCartStore();
  const items = cart?.items || [];
  const total = cartSubtotal(cart);
  const navigate = useNavigate();
  const submitting = useRef(false);

  const [step, setStep] = useState(1);
  const [method, setMethod] = useState("card");
  const [order, setOrder] = useState(null);
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(false);

  const idempotencyKey = useRef(makeKey());

  const hasInvalidItems = items.some(
    (item) => item.unavailable || (item.product && item.product.stock < item.quantity)
  );

  if (!items.length && !order) {
    return (
      <EmptyState
        title="Nothing to wrap"
        body="Add a piece before checkout. Orders are created from the server-side cart."
        actionLabel="Visit the shop"
        to="/shop"
      />
    );
  }

  const placeOrder = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    try {
      const res = await createOrder(idempotencyKey.current);
      setOrder(res.data);
      setStep(3);
      fetchCart().catch(() => {});
      toast.success("Order reserved against live inventory.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const pay = async () => {
    if (!order || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    try {
      const res = await initiatePayment(order._id, method);
      setPayment(res.data);
      if (method === "cod") {
        await fetchCart().catch(() => {});
        toast.success("Cash on delivery confirmed.");
        navigate(`/orders/${order._id}`);
        return;
      }
      setStep(4);
    } catch (err) {
      if (err.status === 409) {
        try {
          const existing = await getPaymentsByOrder(order._id);
          const active = (existing.data || []).find((p) => ["pending", "success"].includes(p.status));
          if (active) {
            setPayment(active);
            setStep(4);
            return;
          }
        } catch {
          /* fall through to toast */
        }
      }
      toast.error(err.message);
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const refreshPayment = async () => {
    if (!payment?._id) return;
    try {
      const res = await getPayment(payment._id);
      setPayment(res.data);
      if (res.data.status === "success") {
        sessionStorage.removeItem("lunara.checkout.key");
        toast.success("Payment confirmed by the payment service.");
        navigate(`/orders/${order._id}`);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const stripeOptions = payment?.clientSecret
    ? { clientSecret: payment.clientSecret, appearance: { theme: "stripe" } }
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 md:px-8">
      <p className="text-xs uppercase tracking-[0.28em] text-gold">Checkout</p>
      <h1 className="mt-2 font-serif text-5xl">Close the ritual</h1>
      <ol className="mt-6 flex flex-wrap gap-4 text-[11px] uppercase tracking-[0.18em] text-muted">
        {["Review", "Details", "Pay", "Confirm"].map((label, i) => (
          <li key={label} className={step === i + 1 ? "text-rose" : step > i + 1 ? "text-sage" : ""}>
            0{i + 1} {label}
          </li>
        ))}
      </ol>
      <div className="mt-4 h-px bg-border">
        <motion.div
          className="h-px bg-gold"
          animate={{ width: `${(step / 4) * 100}%` }}
          transition={{ duration: 0.35 }}
        />
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-8">
          <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.section key="review" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
              <h2 className="font-serif text-3xl">Your pieces</h2>
              <ul className="mt-4 divide-y divide-border">
                {items.map((item) => (
                  <li key={String(item.productId)} className="flex justify-between py-3 text-sm">
                    <span>
                      {item.product ? getProductName(item.product) : "Unavailable"} × {item.quantity}
                    </span>
                    <span>{formatCurrency(item.price * item.quantity)}</span>
                  </li>
                ))}
              </ul>
              {hasInvalidItems ? (
                <p className="mt-4 text-sm text-rose">
                  Some items in your bag are unavailable or out of stock.{" "}
                  <Link to="/cart" className="underline">Review your bag</Link> before continuing.
                </p>
              ) : null}
              <Button className="mt-6" disabled={hasInvalidItems} onClick={() => setStep(2)}>
                Continue
              </Button>
            </motion.section>
          ) : null}

          {step === 2 ? (
            <motion.section
              key="details"
              className="space-y-4"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
            >
              <h2 className="font-serif text-3xl">Account</h2>
              <p className="text-sm text-muted">
                Orders are attached to your signed-in profile. The order API does not accept shipping addresses.
              </p>
              <div className="border border-border bg-surface p-5 text-sm">
                <p>{user?.name}</p>
                <p className="text-muted">{user?.email}</p>
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button loading={loading} onClick={placeOrder}>
                  Place order
                </Button>
              </div>
            </motion.section>
          ) : null}

          {step >= 3 && order ? (
            <motion.section
              key="pay"
              className="space-y-4"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
            >
              <h2 className="font-serif text-3xl">Payment</h2>
              <p className="text-sm text-muted">
                Order <span className="text-charcoal">{order._id}</span> · {formatCurrency(order.totalAmount)} ·{" "}
                <StatusBadge status={order.status} />
              </p>
              {step === 3 ? (
                <>
                  <fieldset className="space-y-3">
                    {PAYMENT_METHODS.map((m) => (
                      <label key={m.id} className="flex cursor-pointer gap-3 border border-border p-4">
                        <input
                          type="radio"
                          name="method"
                          checked={method === m.id}
                          onChange={() => setMethod(m.id)}
                        />
                        <span>
                          <span className="block text-sm font-medium">{m.label}</span>
                          <span className="text-xs text-muted">{m.description}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <Button loading={loading} onClick={pay}>
                    Initiate payment
                  </Button>
                </>
              ) : null}

              {step === 4 && payment ? (
                <div className="space-y-4 border border-border p-5">
                  <p className="text-sm">
                    Provider {payment.provider} · mode {payment.mode} · <StatusBadge status={payment.status} />
                  </p>
                  {payment.status === "failed" ? (
                    <div className="space-y-3 text-sm text-rose">
                      <p>This payment attempt failed. You can retry payment or inspect your order.</p>
                      <div className="flex gap-3">
                        <Button
                          variant="outline"
                          onClick={() => {
                            setPayment(null);
                            setStep(3);
                          }}
                        >
                          Retry payment
                        </Button>
                        <Button as={Link} to={`/orders/${order._id}`} variant="ghost">
                          View order
                        </Button>
                      </div>
                    </div>
                  ) : payment.clientSecret && stripeOptions ? (
                    <Elements stripe={stripePromise} options={stripeOptions}>
                      <StripePayForm
                        paymentId={payment._id}
                        onSuccess={() => {
                          sessionStorage.removeItem("lunara.checkout.key");
                          fetchCart().catch(() => {});
                          navigate(`/orders/${order._id}`);
                        }}
                      />
                    </Elements>
                  ) : payment.provider === "sandbox" ? (
                    <div className="space-y-3 text-sm text-muted">
                      <p>
                        Stripe is not configured on the payment service, so this payment stays in sandbox mode. Success is
                        only recorded when a signed sandbox webhook reaches the API — the storefront will not pretend it
                        succeeded.
                      </p>
                      <Button variant="outline" onClick={refreshPayment}>
                        Refresh payment status
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm text-muted">
                      Add VITE_STRIPE_PUBLISHABLE_KEY to complete card payment in the browser after the PaymentIntent is
                      created.
                    </p>
                  )}
                </div>
              ) : null}
            </motion.section>
          ) : null}
          </AnimatePresence>
        </div>

        <aside className="h-fit border border-border bg-surface p-6">
          <h2 className="font-serif text-2xl">Summary</h2>
          <p className="mt-4 flex justify-between text-sm">
            <span>Subtotal</span>
            <span>{formatCurrency(order?.totalAmount ?? total)}</span>
          </p>
          <p className="mt-2 text-xs text-muted">
            Totals are computed by the order service from reserved inventory, not from this page.
          </p>
          <Link to="/cart" className="mt-6 inline-block text-xs uppercase tracking-[0.16em] text-rose">
            Edit cart
          </Link>
        </aside>
      </div>
    </div>
  );
}

export function CheckoutGuard() {
  return <Navigate to="/checkout" />;
}
