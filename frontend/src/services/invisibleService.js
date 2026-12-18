// frontend/src/services/invisibleService.js
// Invisible work: members log and confirm/dispute; the teacher approves/rejects.
import { apiRequest } from "./apiClient.js";

const id = encodeURIComponent;

export const getInvisibleWork = (groupId) => apiRequest(`/groups/${id(groupId)}/invisible`);
export const logInvisibleWork = (groupId, entry) => apiRequest(`/groups/${id(groupId)}/invisible`, { method: "POST", body: entry });
/** decision: "confirm" | "dispute" */
export const decideAsTeammate = (workId, decision) => apiRequest(`/invisible/${id(workId)}/decision`, { method: "POST", body: { decision } });
/** decision: "approved" | "rejected" */
export const decideAsTeacher = (workId, decision) => apiRequest(`/invisible/${id(workId)}`, { method: "PATCH", body: { decision } });
