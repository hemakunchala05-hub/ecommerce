import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import { useAuthStore } from "../../store/authStore";

const schema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email(),
});

export default function AccountPage() {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    values: { name: user?.name || "", email: user?.email || "" },
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 md:px-8">
      <p className="text-xs uppercase tracking-[0.28em] text-gold">Atelier</p>
      <h1 className="mt-2 font-serif text-5xl">Your account</h1>
      <p className="mt-2 text-sm text-muted">Role: {user?.role}</p>

      <form
        className="mt-10 space-y-4 border border-border bg-surface p-6"
        onSubmit={handleSubmit(async (values) => {
          try {
            await updateProfile(values);
            toast.success("Profile updated");
          } catch (err) {
            toast.error(err.message);
          }
        })}
      >
        <Field label="Name" error={errors.name?.message} {...register("name")} />
        <Field label="Email" type="email" error={errors.email?.message} {...register("email")} />
        <Button type="submit" loading={isSubmitting}>
          Save
        </Button>
      </form>

      <div className="mt-8 flex flex-wrap gap-4 text-sm">
        <Link to="/orders" className="underline-offset-4 hover:underline">
          Orders
        </Link>
        <Link to="/wishlist" className="underline-offset-4 hover:underline">
          Wishlist
        </Link>
        <Link to="/notifications" className="underline-offset-4 hover:underline">
          Notifications
        </Link>
        {user?.role === "admin" ? (
          <Link to="/admin" className="text-gold">
            Studio
          </Link>
        ) : null}
      </div>

      <Button
        className="mt-10"
        variant="outline"
        onClick={() => {
          logout();
          navigate("/");
        }}
      >
        Sign out
      </Button>
    </div>
  );
}
