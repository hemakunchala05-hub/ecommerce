import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import { useAuthStore } from "../../store/authStore";
import { toast } from "sonner";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export default function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (values) => {
    try {
      await login(values.email, values.password);
      toast.success("Welcome back.");
      navigate(from, { replace: true });
    } catch (err) {
      toast.error(err.message);
      if (err.status === 403) {
        navigate("/verify-email", {
          replace: true,
          state: { email: values.email },
        });
      }
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-12 px-4 py-16 md:grid-cols-2 md:px-8">
      <div>
        <p className="text-xs uppercase tracking-[0.28em] text-gold">Members</p>
        <h1 className="mt-3 font-serif text-5xl">Sign in</h1>
        <p className="mt-4 max-w-sm text-muted">
          Return to your atelier — cart, orders, and saved pieces wait exactly where you left them.
        </p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 border border-border bg-surface p-8">
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Field
          label="Lunara password"
          type="password"
          autoComplete="current-password"
          hint="Use the password you created for Lunara."
          error={errors.password?.message}
          {...register("password")}
        />
        <Button type="submit" className="w-full" loading={loading}>
          Enter
        </Button>
        <p className="text-center text-sm text-muted">
          New to Lunara?{" "}
          <Link to="/register" className="text-rose">
            Create an account
          </Link>
        </p>
      </form>
    </div>
  );
}
