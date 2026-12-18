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

/** milestones: [{ title, dueDate: "YYYY-MM-DD", claimDeadline?: "YYYY-MM-DD" }] */
export function createProject(classId, { title, milestones }) {
  return apiRequest(`/classes/${encodeURIComponent(classId)}/projects`, {
    method: "POST",
    body: { title, milestones },
  });
}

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
