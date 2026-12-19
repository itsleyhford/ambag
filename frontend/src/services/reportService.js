// frontend/src/services/reportService.js
// Fairness reports (teachers only; the server checks it is your class).
import { apiRequest, apiUrl } from "./apiClient.js";

const id = encodeURIComponent;

export const listReportMilestones = () => apiRequest("/reports");
export const getReport = (milestoneId) => apiRequest(`/milestones/${id(milestoneId)}/report`);
export const closeMilestone = (milestoneId) => apiRequest(`/milestones/${id(milestoneId)}/close`, { method: "POST" });

/** decision: "accepted" | "edited" | "ignored"; edited needs finalFactor and note. */
export const decideReport = (reportId, body) => apiRequest(`/reports/${id(reportId)}`, { method: "PATCH", body });

/** Students: their own finalized results (no peer score, no factor). */
export const getMyResults = () => apiRequest("/results");

/** CSV downloads (teacher only; the login cookie goes with the link). */
export const reportCsvUrl = (milestoneId) => apiUrl(`/milestones/${id(milestoneId)}/report.csv`);
export const projectCsvUrl = (projectId) => apiUrl(`/projects/${id(projectId)}/summary.csv`);
