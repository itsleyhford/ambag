// frontend/src/services/authService.js
// API calls for accounts. Validation happens again on the server.
import { apiRequest } from "./apiClient.js";

export function getCurrentUser() {
  return apiRequest("/auth/me");
}

export function logIn({ email, password }) {
  return apiRequest("/auth/login", { method: "POST", body: { email, password } });
}

export function register(form) {
  return apiRequest("/auth/register", { method: "POST", body: form });
}

export function logOut() {
  return apiRequest("/auth/logout", { method: "POST" });
}

/** Change your own password (also used after an admin reset). */
export function changePassword({ currentPassword, newPassword }) {
  return apiRequest("/auth/password", { method: "POST", body: { currentPassword, newPassword } });
}
