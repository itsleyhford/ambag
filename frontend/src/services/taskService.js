// frontend/src/services/taskService.js
// API calls for the task board. Every rule (who may claim, shares total 100%,
// receipt before Done...) is checked again by the server.
import { apiRequest, apiUrl } from "./apiClient.js";

const id = encodeURIComponent;

// Changes marked with `queue` still work offline: they wait in the offline
// queue and answer { queued: true } (see apiClient.js). The label is what the
// user sees if a queued change can't be saved later.
const about = (title) => (title ? ` "${title}"` : " a task");

export const getBoard = (groupId) => apiRequest(`/groups/${id(groupId)}/board`);
export const createTask = (groupId, task) => apiRequest(`/groups/${id(groupId)}/tasks`, { method: "POST", body: task });
export const getTask = (taskId) => apiRequest(`/tasks/${id(taskId)}`);
export const deleteTask = (taskId) => apiRequest(`/tasks/${id(taskId)}`, { method: "DELETE" });
export const claimTask = (taskId, title) =>
  apiRequest(`/tasks/${id(taskId)}/claim`, { method: "POST", queue: `Claim${about(title)}` });
export const unclaimTask = (taskId) => apiRequest(`/tasks/${id(taskId)}/unclaim`, { method: "POST" });
export const confirmShare = (taskId) => apiRequest(`/tasks/${id(taskId)}/confirm-share`, { method: "POST" });
export const setTaskStatus = (taskId, status, title) =>
  apiRequest(`/tasks/${id(taskId)}/status`, { method: "PATCH", body: { status }, queue: `Move${about(title)}` });
/** owners: [{ userId, sharePercent }] including yourself (the primary owner). */
export const setShares = (taskId, owners) => apiRequest(`/tasks/${id(taskId)}/owners`, { method: "PUT", body: { owners } });
export const addComment = (taskId, text, title) =>
  apiRequest(`/tasks/${id(taskId)}/comments`, { method: "POST", body: { text }, queue: `Comment on${about(title)}` });

/** A link or note receipt (works offline). Files need a connection. */
export const addTextReceipt = (taskId, receiptType, content, title) =>
  apiRequest(`/tasks/${id(taskId)}/receipts`, {
    method: "POST",
    body: { receiptType, content },
    queue: `Receipt for${about(title)}`,
  });

/** A file receipt (sent as multipart form data). */
export function addFileReceipt(taskId, file) {
  const formData = new FormData();
  formData.append("receiptType", "file");
  formData.append("file", file);
  return apiRequest(`/tasks/${id(taskId)}/receipts`, { method: "POST", formData });
}

/** Download link; the login cookie goes with it, and the server checks access. */
export const receiptFileUrl = (receiptId) => apiUrl(`/receipts/${id(receiptId)}/file`);

/** Edit title, size and deadline ("YYYY-MM-DD" or ""). The teacher may change only the size. */
export const updateTask = (taskId, { title, size, deadline }) =>
  apiRequest(`/tasks/${id(taskId)}`, { method: "PATCH", body: { title, size, deadline } });

/* Handoff: the primary owner offers the task; the teammate must accept. */
export const requestHandoff = (taskId, toUserId) =>
  apiRequest(`/tasks/${id(taskId)}/handoff`, { method: "POST", body: { toUserId } });
export const acceptHandoff = (taskId) => apiRequest(`/tasks/${id(taskId)}/handoff/accept`, { method: "POST" });
export const declineHandoff = (taskId) => apiRequest(`/tasks/${id(taskId)}/handoff/decline`, { method: "POST" });
