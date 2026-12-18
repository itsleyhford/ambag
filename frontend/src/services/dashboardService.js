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
