import { PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useState } from "react";
import { verifyPayment } from "../../api/payments";
import Button from "../common/Button";

export default function StripePayForm({ paymentId, onSuccess, onFailure }) {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setLoading(true);
    setMessage("");
    try {
      const result = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
      });
      if (result.error) {
        setMessage(result.error.message || "Payment could not be confirmed.");
        onFailure?.(result.error);
        return;
      }
      const verified = await verifyPayment(paymentId);
      const status = verified.data?.status;
      if (status === "success") {
        onSuccess?.(verified.data);
      } else if (status === "failed") {
        setMessage("The payment provider reported a failure.");
        onFailure?.(verified.data);
      } else {
        setMessage("Payment is still processing. Status will update when the gateway confirms it.");
      }
    } catch (err) {
      setMessage(err.message || "Unable to verify payment with the server.");
      onFailure?.(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <PaymentElement />
      {message ? <p className="text-sm text-rose">{message}</p> : null}
      <Button type="submit" loading={loading} disabled={!stripe} className="w-full">
        Pay securely
      </Button>
    </form>
  );
}
