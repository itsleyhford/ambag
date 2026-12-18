// frontend/src/services/dashboardService.js
// API calls for the dashboards. The server decides what each role may see.
import { apiRequest } from "./apiClient.js";

export function getStudentDashboard(groupId) {
  return apiRequest(`/dashboard/student${groupId ? `?groupId=${encodeURIComponent(groupId)}` : ""}`);
}

export function getTeacherDashboard(classId) {
  return apiRequest(`/dashboard/teacher${classId ? `?classId=${encodeURIComponent(classId)}` : ""}`);
}

export function getAdminDashboard() {
  return apiRequest("/dashboard/admin");
}

/** Admin only: status is "active" (approve / reactivate) or "deactivated" (decline / deactivate). */
export function setAccountStatus(userId, status) {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/status`, {
    method: "PATCH",
    body: { status },
  });
}

/** Admin: search accounts. filters = { q, role, status, page } */
export function searchAccounts({ q, role, status, page }) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return apiRequest(`/admin/users${query ? `?${query}` : ""}`);
}

/** Admin: give an account a one-time temporary password. */
export function resetAccountPassword(userId) {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/reset-password`, { method: "POST" });
}

/** Admin: latest actions in the admin log (optionally for one account). */
export function getAdminLog(userId) {
  return apiRequest(`/admin/log${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`);
}
