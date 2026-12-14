import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import { useAuthStore } from "../../store/authStore";
import { toast } from "sonner";

const schema = z
  .object({
    name: z.string().min(2, "Please enter your name"),
    email: z.string().email("Enter a valid email"),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9\s()-]{8,14}$/, "Enter a valid mobile number"),
    password: z.string().min(6, "Use at least 6 characters"),
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

export default function RegisterPage() {
  const registerUser = useAuthStore((s) => s.register);
  const loading = useAuthStore((s) => s.loading);
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (values) => {
    try {
      const data = await registerUser({
        name: values.name,
        email: values.email,
        mobileNumber: values.mobileNumber,
        password: values.password,
      });
      toast.success(data.message || "Verification code sent.");
      navigate("/verify-email", { state: { email: values.email } });
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-12 px-4 py-16 md:grid-cols-2 md:px-8">
      <div>
        <p className="text-xs uppercase tracking-[0.28em] text-gold">Join the house</p>
        <h1 className="mt-3 font-serif text-5xl">Create an account</h1>
        <p className="mt-4 max-w-sm text-muted">
          Registration creates a customer profile. Admin studio access is granted only by existing administrators on the backend.
        </p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 border border-border bg-surface p-8">
        <Field label="Name" autoComplete="name" error={errors.name?.message} {...register("name")} />
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Field
          label="Mobile number"
          type="tel"
          autoComplete="tel"
          hint="Use 10–15 digits; include + and country code if needed."
          error={errors.mobileNumber?.message}
          {...register("mobileNumber")}
        />
        <Field
          label="Create a Lunara password"
          type="password"
          autoComplete="new-password"
          hint="This password is for Lunara only."
          error={errors.password?.message}
          {...register("password")}
        />
        <Field
          label="Confirm Lunara password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register("confirm")}
        />
        <Button type="submit" className="w-full" loading={loading}>
          Become a member
        </Button>
        <p className="text-center text-sm text-muted">
          Already with us?{" "}
          <Link to="/login" className="text-rose">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
