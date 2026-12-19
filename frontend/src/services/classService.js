// frontend/src/services/classService.js
// API calls for classes, projects and groups. The server checks the role and
// that the class is yours on every call.
import { apiRequest } from "./apiClient.js";

/** Teacher: their classes. Student: the classes they joined. */
export function getClasses() {
  return apiRequest("/classes");
}

export function createClass(className) {
  return apiRequest("/classes", { method: "POST", body: { className } });
}

export function joinClass(classCode) {
  return apiRequest("/classes/join", { method: "POST", body: { classCode } });
}

export function getClassDetail(classId) {
  return apiRequest(`/classes/${encodeURIComponent(classId)}`);
}

export function regenerateClassCode(classId) {
  return apiRequest(`/classes/${encodeURIComponent(classId)}/code`, { method: "POST" });
}

/** milestones: [{ title, dueDate: "YYYY-MM-DD", claimDeadline?: "YYYY-MM-DD" }]; templateId is optional. */
export function createProject(classId, { title, milestones, templateId }) {
  return apiRequest(`/classes/${encodeURIComponent(classId)}/projects`, {
    method: "POST",
    body: { title, milestones, templateId },
  });
}

/** Project templates (research paper, capstone...) for the New project form. */
export const getTemplates = () => apiRequest("/templates");

export function createGroup(projectId, groupName) {
  return apiRequest(`/projects/${encodeURIComponent(projectId)}/groups`, { method: "POST", body: { groupName } });
}

export function addGroupMember(groupId, userId) {
  return apiRequest(`/groups/${encodeURIComponent(groupId)}/members`, { method: "POST", body: { userId } });
}

export function removeGroupMember(groupId, userId) {
  return apiRequest(`/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

/* ---------- Edit and delete (teacher) ---------- */

const id = encodeURIComponent;

/** codeExpiresOn: "YYYY-MM-DD" or "" for never. */
export function updateClass(classId, { className, codeExpiresOn }) {
  return apiRequest(`/classes/${id(classId)}`, { method: "PATCH", body: { className, codeExpiresOn } });
}

export function deleteClass(classId) {
  return apiRequest(`/classes/${id(classId)}`, { method: "DELETE" });
}

export function renameProject(projectId, title) {
  return apiRequest(`/projects/${id(projectId)}`, { method: "PATCH", body: { title } });
}

export function deleteProject(projectId) {
  return apiRequest(`/projects/${id(projectId)}`, { method: "DELETE" });
}

/** milestone: { title, dueDate, claimDeadline } with "YYYY-MM-DD" dates. */
export function addMilestone(projectId, milestone) {
  return apiRequest(`/projects/${id(projectId)}/milestones`, { method: "POST", body: milestone });
}

export function updateMilestone(milestoneId, milestone) {
  return apiRequest(`/milestones/${id(milestoneId)}`, { method: "PATCH", body: milestone });
}

export function deleteMilestone(milestoneId) {
  return apiRequest(`/milestones/${id(milestoneId)}`, { method: "DELETE" });
}
