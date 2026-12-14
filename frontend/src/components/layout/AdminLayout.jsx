import { NavLink, Outlet } from "react-router-dom";
import { BRAND } from "../../constants";
import { useAuthStore } from "../../store/authStore";
import BrandMark from "../common/BrandMark";

const links = [
  { to: "/admin", label: "Overview", end: true },
  { to: "/admin/products", label: "Products" },
  { to: "/admin/inventory", label: "Inventory" },
  { to: "/admin/orders", label: "Orders" },
  { to: "/admin/concerns", label: "Concerns" },
  { to: "/admin/payments", label: "Payments" },
  { to: "/admin/refunds", label: "Refunds" },
];

export default function AdminLayout() {
  const user = useAuthStore((s) => s.user);
  return (
    <div className="min-h-screen bg-ivory">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8 text-charcoal" />
            <div>
              <p className="font-serif text-2xl">{BRAND.wordmark} Studio</p>
              <p className="text-xs text-muted">{user?.email}</p>
            </div>
          </div>
          <NavLink to="/" className="text-xs uppercase tracking-[0.2em] text-gold">
            Back to atelier
          </NavLink>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-4 pb-3 md:px-8">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `whitespace-nowrap text-xs uppercase tracking-[0.2em] ${isActive ? "text-rose" : "text-muted hover:text-charcoal"}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-10 md:px-8">
        <Outlet />
      </main>
    </div>
  );
}
