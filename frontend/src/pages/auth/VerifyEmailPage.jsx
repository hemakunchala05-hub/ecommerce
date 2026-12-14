import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import { useAuthStore } from "../../store/authStore";
import { toast } from "sonner";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  code: z.string().regex(/^[0-9]{6}$/, "Enter the 6-digit code"),
});

export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const verifyEmail = useAuthStore((s) => s.verifyEmail);
  const resendVerification = useAuthStore((s) => s.resendVerification);
  const loading = useAuthStore((s) => s.loading);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      email: location.state?.email || "",
      code: "",
    },
  });

  const onSubmit = async (values) => {
    try {
      await verifyEmail(values.email, values.code);
      toast.success("Email verified.");
      navigate("/", { replace: true });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const resend = async () => {
    const email = getValues("email");
    if (!email) {
      toast.error("Enter your email address.");
      return;
    }

    try {
      await resendVerification(email);
      toast.success("A new verification code was sent.");
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <p className="text-xs uppercase tracking-[0.28em] text-gold">Email verification</p>
      <h1 className="mt-3 font-serif text-5xl">Check your inbox</h1>
      <p className="mt-4 text-sm text-muted">
        Enter the 6-digit code sent to your email address. The code expires after 10 minutes.
      </p>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-8 space-y-5 border border-border bg-surface p-8"
      >
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <Field
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          error={errors.code?.message}
          {...register("code")}
        />
        <Button type="submit" className="w-full" loading={loading}>
          Verify email
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={resend}>
          Send a new code
        </Button>
      </form>
    </div>
  );
}
