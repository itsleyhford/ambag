// frontend/src/components/ProtectedRoute.jsx
// Wraps pages that need a logged-in user. This is only for a nice UI:
// the REAL protection is on the server (requireAuth on every API route).
import { Navigate, useLocation } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import LoadingScreen from "./LoadingScreen.jsx";

export default function ProtectedRoute({ children }) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <LoadingScreen />;
  if (!user) {
    // Remember where they wanted to go, so login can send them back.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  // After an admin password reset, the user must pick a new password first
  // (the server also refuses every other request until they do).
  if (user.mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }
  return children;
}
