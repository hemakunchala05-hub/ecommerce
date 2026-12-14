import { lazy, Suspense, useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import Spinner from "./components/common/Spinner";
import AdminLayout from "./components/layout/AdminLayout";
import StoreLayout from "./components/layout/StoreLayout";
import { AdminRoute, GuestRoute, ProtectedRoute } from "./routes/guards";
import { useAuthStore } from "./store/authStore";
import { useCartStore } from "./store/cartStore";
import { useWishlistStore } from "./store/wishlistStore";

const HomePage = lazy(() => import("./pages/shop/HomePage"));
const ShopPage = lazy(() => import("./pages/shop/ShopPage"));
const SearchPage = lazy(() => import("./pages/shop/SearchPage"));
const ProductPage = lazy(() => import("./pages/shop/ProductPage"));
const LoginPage = lazy(() => import("./pages/auth/LoginPage"));
const RegisterPage = lazy(() => import("./pages/auth/RegisterPage"));
const VerifyEmailPage = lazy(() => import("./pages/auth/VerifyEmailPage"));
const CartPage = lazy(() => import("./pages/cart/CartPage"));
const CheckoutPage = lazy(() => import("./pages/checkout/CheckoutPage"));
const OrdersPage = lazy(() => import("./pages/orders/OrdersPage"));
const OrderDetailsPage = lazy(() => import("./pages/orders/OrderDetailsPage"));
const WishlistPage = lazy(() => import("./pages/account/WishlistPage"));
const NotificationsPage = lazy(() => import("./pages/account/NotificationsPage"));
const AccountPage = lazy(() => import("./pages/account/AccountPage"));
const NotFoundPage = lazy(() => import("./pages/system/NotFoundPage"));
const UnauthorizedPage = lazy(() => import("./pages/system/UnauthorizedPage"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminProducts = lazy(() => import("./pages/admin/AdminProducts"));
const AdminProductForm = lazy(() => import("./pages/admin/AdminProductForm"));
const AdminInventory = lazy(() => import("./pages/admin/AdminInventory"));
const AdminOrders = lazy(() => import("./pages/admin/AdminOrders"));
const AdminOrderDetails = lazy(() => import("./pages/admin/AdminOrderDetails"));
const AdminRefunds = lazy(() => import("./pages/admin/AdminRefunds"));
const AdminPayments = lazy(() => import("./pages/admin/AdminPayments"));
const AdminConcerns = lazy(() => import("./pages/admin/AdminConcerns"));

function Fallback() {
  return <Spinner label="Opening Lunara" />;
}

export default function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const fetchCart = useCartStore((s) => s.fetchCart);
  const resetCart = useCartStore((s) => s.reset);
  const fetchWishlist = useWishlistStore((s) => s.fetchWishlist);
  const resetWishlist = useWishlistStore((s) => s.reset);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (token && user) {
      fetchCart().catch(() => {});
      fetchWishlist().catch(() => {});
    } else {
      resetCart();
      resetWishlist();
    }
  }, [token, user, fetchCart, fetchWishlist, resetCart, resetWishlist]);

  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route element={<StoreLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/products/:id" element={<ProductPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrderDetailsPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/account" element={<AccountPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/new" element={<AdminProductForm />} />
            <Route path="products/:id/edit" element={<AdminProductForm />} />
            <Route path="inventory" element={<AdminInventory />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="orders/:id" element={<AdminOrderDetails />} />
            <Route path="concerns" element={<AdminConcerns />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="refunds" element={<AdminRefunds />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
