import { Navigate, Outlet, useLocation } from "react-router-dom";
import Spinner from "../components/common/Spinner";
import { useAuthStore } from "../store/authStore";

export function ProtectedRoute() {
  const { user, token, initializing } = useAuthStore();
  const location = useLocation();

  if (initializing) return <Spinner label="Restoring your session" />;
  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

export function AdminRoute() {
  const { user, token, initializing } = useAuthStore();
  const location = useLocation();

  if (initializing) return <Spinner label="Checking studio access" />;
  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (user.role !== "admin") {
    return <Navigate to="/unauthorized" replace />;
  }
  return <Outlet />;
}

export function GuestRoute() {
  const { user, token, initializing } = useAuthStore();
  if (initializing) return <Spinner />;
  if (token && user) return <Navigate to="/" replace />;
  return <Outlet />;
}
