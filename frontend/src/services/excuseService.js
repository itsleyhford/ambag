// frontend/src/services/excuseService.js
// Excuse requests: students file their own, the class teacher reviews them.
import { apiRequest } from "./apiClient.js";

const id = encodeURIComponent;

export const getMyExcuses = () => apiRequest("/excuses/mine");
export const fileExcuse = (groupId, excuse) => apiRequest(`/groups/${id(groupId)}/excuses`, { method: "POST", body: excuse });
export const getTeacherExcuses = () => apiRequest("/excuses");
/** decision: "approved" | "rejected" (a rejection needs a note) */
export const reviewExcuse = (excuseId, decision, note) =>
  apiRequest(`/excuses/${id(excuseId)}`, { method: "PATCH", body: { decision, note: note || undefined } });
