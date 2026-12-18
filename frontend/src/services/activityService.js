// frontend/src/services/activityService.js
// API call for the contribution log (read-only).
import { apiRequest } from "./apiClient.js";

/** filters: { userId, type, milestoneId, before } — empty values are left out. */
export function getGroupLog(groupId, filters = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  }
  const suffix = query.toString() ? `?${query}` : "";
  return apiRequest(`/groups/${encodeURIComponent(groupId)}/activity${suffix}`);
}
