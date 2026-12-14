import { zodResolver } from "@hookform/resolvers/zod";
import { Bell, Heart, Package, ShieldCheck, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { getNotifications } from "../../api/notifications";
import { getMyOrders } from "../../api/orders";
import Button from "../../components/common/Button";
import Field from "../../components/common/Field";
import StatusBadge from "../../components/common/StatusBadge";
import ProductCard from "../../components/products/ProductCard";
import { useAuthStore } from "../../store/authStore";
import { useCartStore } from "../../store/cartStore";
import { useWishlistStore } from "../../store/wishlistStore";
import { formatCurrency, formatDate } from "../../utils/format";
import { getRecentlyViewed } from "../../utils/recentlyViewed";

const schema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Enter a valid email address"),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s()-]{8,14}$/, "Enter a valid mobile number"),
});

export default function AccountPage() {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);
  const wishlistCount = useWishlistStore((s) => s.wishlist?.items?.length || 0);
  const bagCount = useCartStore((s) => s.count());
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [noticeCount, setNoticeCount] = useState(0);
  const recent = getRecentlyViewed().slice(0, 4);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    values: {
      name: user?.name || "",
      email: user?.email || "",
      mobileNumber: user?.mobileNumber || "",
    },
  });

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getMyOrders(), getNotifications()]).then(([oRes, nRes]) => {
      if (cancelled) return;
      if (oRes.status === "fulfilled") setOrders(oRes.value.data || []);
      if (nRes.status === "fulfilled") setNoticeCount((nRes.value.data || []).length);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const recentOrders = orders.slice(0, 3);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-8">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-gold">Maison Account</p>
          <h1 className="mt-2 font-serif text-5xl">Welcome, {user?.name || "Guest"}</h1>
          <p className="mt-2 text-sm text-muted">
            {user?.email} · <span className="uppercase tracking-[0.14em]">{user?.role}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {user?.role === "admin" ? (
            <Button as={Link} to="/admin" variant="outline">
              Open Admin Studio
            </Button>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => {
              logout();
              navigate("/");
            }}
          >
            Sign out
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/orders" className="border border-border bg-surface p-5 transition hover:border-gold">
          <Package className="h-4 w-4 text-gold" />
          <p className="mt-3 font-serif text-3xl">{orders.length}</p>
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Orders</p>
        </Link>
        <Link to="/wishlist" className="border border-border bg-surface p-5 transition hover:border-gold">
          <Heart className="h-4 w-4 text-rose" />
          <p className="mt-3 font-serif text-3xl">{wishlistCount}</p>
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Wishlist</p>
        </Link>
        <Link to="/notifications" className="border border-border bg-surface p-5 transition hover:border-gold">
          <Bell className="h-4 w-4 text-gold" />
          <p className="mt-3 font-serif text-3xl">{noticeCount}</p>
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Notifications</p>
        </Link>
        <Link to="/cart" className="border border-border bg-surface p-5 transition hover:border-gold">
          <ShoppingBag className="h-4 w-4 text-charcoal" />
          <p className="mt-3 font-serif text-3xl">{bagCount}</p>
          <p className="text-xs uppercase tracking-[0.18em] text-muted">In Shopping Bag</p>
        </Link>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        {/* Personal Information */}
        <section className="space-y-6">
          <form
            className="space-y-4 border border-border bg-surface p-6"
            onSubmit={handleSubmit(async (values) => {
              try {
                const result = await updateProfile(values);
                if (result.emailVerificationRequired) {
                  toast.success("Profile updated. Verify your new email.");
                  navigate("/verify-email", {
                    state: { email: values.email },
                  });
                } else {
                  toast.success("Profile updated");
                }
              } catch (err) {
                toast.error(err.message);
              }
            })}
          >
            <h2 className="font-serif text-2xl">Personal details</h2>
            <Field label="Full name" error={errors.name?.message} {...register("name")} />
            <Field label="Email address" type="email" error={errors.email?.message} {...register("email")} />
            <Field
              label="Mobile number"
              type="tel"
              autoComplete="tel"
              hint="Used for your shopping profile and order contact details."
              error={errors.mobileNumber?.message}
              {...register("mobileNumber")}
            />
            <Button type="submit" loading={isSubmitting}>
              Save changes
            </Button>
          </form>

          <div className="border border-border bg-cream/45 p-6 text-sm">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-gold">
              <ShieldCheck className="h-4 w-4" /> Account &amp; Security
            </div>
            <p className="mt-3 text-muted">
              Your session uses signed bearer authentication. Password changes and granular notification
              preference toggles are not yet exposed by the User Service API.
            </p>
          </div>
        </section>

        {/* Recent Orders */}
        <section className="border border-border bg-surface p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl">Recent orders</h2>
            <Link to="/orders" className="text-xs uppercase tracking-[0.18em] text-muted hover:text-charcoal">
              View all
            </Link>
          </div>
          {!recentOrders.length ? (
            <div className="mt-6 text-sm text-muted">
              <p>You have not placed an order yet.</p>
              <Button as={Link} to="/shop" variant="outline" size="sm" className="mt-4">
                Explore the collection
              </Button>
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-border">
              {recentOrders.map((order) => (
                <li key={order._id} className="py-4">
                  <Link to={`/orders/${order._id}`} className="flex items-center justify-between gap-4 hover:text-rose">
                    <div>
                      <p className="font-serif text-xl">#{String(order._id).slice(-8)}</p>
                      <p className="text-xs text-muted">
                        {formatDate(order.createdAt)} · {order.items?.length || 0} pieces
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{formatCurrency(order.totalAmount)}</p>
                      <div className="mt-1">
                        <StatusBadge status={order.status} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recently Viewed */}
      {recent.length > 0 ? (
        <section className="mt-14">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-muted">History</p>
              <h2 className="font-serif text-3xl">Recently viewed</h2>
            </div>
            <Link to="/shop" className="text-xs uppercase tracking-[0.18em] text-muted hover:text-charcoal">
              Continue browsing
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recent.map((p, i) => (
              <ProductCard key={p._id} product={p} index={i} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
