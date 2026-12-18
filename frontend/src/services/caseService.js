// frontend/src/services/caseService.js
// Case review (teachers): early-warning flags and mismatch cases.
import { apiRequest } from "./apiClient.js";

const id = encodeURIComponent;

export const getCases = () => apiRequest("/cases");
export const resolveFlag = (flagId) => apiRequest(`/flags/${id(flagId)}/resolve`, { method: "POST" });
export const resolveMismatch = (caseId, note) => apiRequest(`/cases/${id(caseId)}/resolve`, { method: "POST", body: { note } });
