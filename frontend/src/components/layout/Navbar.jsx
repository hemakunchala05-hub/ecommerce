import { AnimatePresence, motion } from "framer-motion";
import { Bell, Heart, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { autocompleteSearch } from "../../api/products";
import { getNotifications } from "../../api/notifications";
import { BRAND } from "../../constants";
import { useAuthStore } from "../../store/authStore";
import { useCartStore } from "../../store/cartStore";
import { useUiStore } from "../../store/uiStore";
import { getProductName } from "../../utils/product";
import { autocompleteProducts } from "../../utils/search";
import BrandMark from "../common/BrandMark";

const links = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/shop?tag=Golden+Hour", label: "Collections" },
  { to: "/shop?type=Necklaces", label: "Necklaces" },
  { to: "/shop?type=Earrings", label: "Earrings" },
  { to: "/shop?type=Rings", label: "Rings" },
  { to: "/shop?type=Bracelets", label: "Bracelets" },
];

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const count = useCartStore((s) => s.count());
  const openDrawer = useCartStore((s) => s.openDrawer);
  const { mobileNavOpen, openMobileNav, closeMobileNav } = useUiStore();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadUnreadCount = async () => {
      if (!user) {
        if (!cancelled) setUnreadCount(0);
        return;
      }

      try {
        const data = await getNotifications();
        if (!cancelled) {
          setUnreadCount(
            (data.data || []).filter((notification) => !notification.readAt).length
          );
        }
      } catch {
        if (!cancelled) setUnreadCount(0);
      }
    };

    loadUnreadCount();
    window.addEventListener("notifications:changed", loadUnreadCount);

    return () => {
      cancelled = true;
      window.removeEventListener("notifications:changed", loadUnreadCount);
    };
  }, [user]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return undefined;
    }
    const t = setTimeout(async () => {
      try {
        const data = await autocompleteSearch(trimmed);
        setSuggestions(autocompleteProducts(data));
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  const activeSuggestions = query.trim() ? suggestions : [];

  const submitSearch = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchOpen(false);
    closeMobileNav();
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  const isLinkActive = (to) => {
    if (to === "/") return location.pathname === "/";
    const [path, qs] = to.split("?");
    if (location.pathname !== path) return false;
    if (!qs) return !location.search;
    return location.search === `?${qs}`;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-ivory/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
        <button
          type="button"
          className="lg:hidden"
          aria-label="Open menu"
          onClick={openMobileNav}
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link to="/" className="flex items-center gap-2.5 text-charcoal">
          <BrandMark className="h-7 w-7" />
          <div className="leading-none">
            <span className="block font-serif text-2xl tracking-[0.14em] md:text-3xl">
              {BRAND.wordmark}
            </span>
            <span className="hidden text-[9px] uppercase tracking-[0.28em] text-muted sm:block">
              {BRAND.subtitle}
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-5 lg:flex">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={() =>
                `text-[11px] uppercase tracking-[0.2em] transition-colors ${
                  isLinkActive(link.to)
                    ? "text-rose"
                    : "text-muted hover:text-charcoal"
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
          {user?.role === "admin" ? (
            <NavLink
              to="/admin"
              className="text-[11px] uppercase tracking-[0.2em] text-gold hover:text-charcoal"
            >
              Studio
            </NavLink>
          ) : null}
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Search"
            onClick={() => setSearchOpen((v) => !v)}
            className="p-1 transition-colors hover:text-rose"
          >
            <Search className="h-5 w-5" />
          </button>
          <Link
            to={user ? "/wishlist" : "/login"}
            aria-label="Wishlist"
            className="relative hidden p-1 transition-colors hover:text-rose sm:block"
          >
            <Heart className="h-5 w-5" />
          </Link>
          <Link
            to={user ? "/notifications" : "/login"}
            aria-label="Notifications"
            className="hidden p-1 transition-colors hover:text-rose sm:block"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 ? (
              <span
                aria-label={`${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`}
                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose"
              />
            ) : null}
          </Link>
          <Link
            to={user ? "/account" : "/login"}
            aria-label="Account"
            className="p-1 transition-colors hover:text-rose"
          >
            <UserRound className="h-5 w-5" />
          </Link>
          <button
            type="button"
            aria-label="Open shopping bag"
            className="relative p-1 transition-colors hover:text-rose"
            onClick={() => {
              if (!user) {
                navigate("/login");
                return;
              }
              openDrawer();
            }}
          >
            <ShoppingBag className="h-5 w-5" />
            {count > 0 ? (
              <motion.span
                key={count}
                initial={{ scale: 0.6 }}
                animate={{ scale: 1 }}
                className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose px-1 text-[10px] text-ivory"
              >
                {count}
              </motion.span>
            ) : null}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {searchOpen ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-border bg-surface"
          >
            <form onSubmit={submitSearch} className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
              <Search className="h-4 w-4 text-muted" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search necklaces, pearls, rings, vermeil..."
                className="w-full bg-transparent text-sm outline-none"
                aria-label="Search jewellery"
              />
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search">
                <X className="h-4 w-4" />
              </button>
            </form>
            {activeSuggestions.length > 0 ? (
              <ul className="mx-auto max-w-3xl px-4 pb-4">
                {activeSuggestions.slice(0, 6).map((item) => {
                  const product = item.product || item;
                  const id = product._id || item._id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        className="w-full py-2 text-left text-sm hover:text-rose"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/products/${id}`);
                        }}
                      >
                        {getProductName(product)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {mobileNavOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-ivory lg:hidden"
          >
            <div className="flex items-center justify-between px-4 py-4">
              <span className="flex items-center gap-2 font-serif text-2xl tracking-[0.14em]">
                <BrandMark className="h-7 w-7" />
                {BRAND.wordmark}
              </span>
              <button type="button" onClick={closeMobileNav} aria-label="Close menu">
                <X />
              </button>
            </div>
            <nav className="flex flex-col gap-4 px-6 pb-10 pt-6">
              {links.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={closeMobileNav}
                  className="font-serif text-3xl"
                >
                  {link.label}
                </Link>
              ))}
              <div className="my-2 border-t border-border" />
              <Link to={user ? "/wishlist" : "/login"} onClick={closeMobileNav} className="font-serif text-2xl">
                Wishlist
              </Link>
              <Link to={user ? "/orders" : "/login"} onClick={closeMobileNav} className="font-serif text-2xl">
                Orders
              </Link>
              <Link to={user ? "/notifications" : "/login"} onClick={closeMobileNav} className="font-serif text-2xl">
                Notifications
                {unreadCount > 0 ? (
                  <span className="ml-2 inline-block h-2 w-2 rounded-full bg-rose" aria-label="Unread notifications" />
                ) : null}
              </Link>
              {!user ? (
                <Link to="/login" onClick={closeMobileNav} className="font-serif text-2xl text-rose">
                  Sign in
                </Link>
              ) : null}
              {user?.role === "admin" ? (
                <Link to="/admin" onClick={closeMobileNav} className="font-serif text-2xl text-gold">
                  Studio
                </Link>
              ) : null}
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
