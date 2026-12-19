// frontend/src/services/teamService.js
// Team Agreement, Silent Concern and side-by-side evidence. The server checks
// who may see or change each one.
import { apiRequest } from "./apiClient.js";

const id = encodeURIComponent;

/* Team agreement: the teacher writes it per project; members accept it per group. */
export const getProjectAgreement = (projectId) => apiRequest(`/projects/${id(projectId)}/agreement`);
export const saveProjectAgreement = (projectId, text) =>
  apiRequest(`/projects/${id(projectId)}/agreement`, { method: "PUT", body: { text } });
export const getGroupAgreement = (groupId) => apiRequest(`/groups/${id(groupId)}/agreement`);
export const acceptAgreement = (groupId) => apiRequest(`/groups/${id(groupId)}/agreement/accept`, { method: "POST" });

/* Silent concern: a private note from a student to the teacher. */
export const sendConcern = (groupId, text) => apiRequest(`/groups/${id(groupId)}/concerns`, { method: "POST", body: { text } });
export const getMyConcerns = () => apiRequest("/concerns/mine");
export const getConcerns = () => apiRequest("/concerns");
export const setConcernStatus = (concernId, status) =>
  apiRequest(`/concerns/${id(concernId)}`, { method: "PATCH", body: { status } });

/* Case review: the activity next to the ratings for one mismatch case. */
export const getCaseEvidence = (caseId) => apiRequest(`/cases/${id(caseId)}/evidence`);
