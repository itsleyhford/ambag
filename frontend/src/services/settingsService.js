// frontend/src/services/settingsService.js
// Project settings (teacher only; the server checks it's your class).
import { apiRequest } from "./apiClient.js";

export const getProjectSettings = (projectId) => apiRequest(`/projects/${encodeURIComponent(projectId)}/settings`);
export const saveProjectSettings = (projectId, settings) =>
  apiRequest(`/projects/${encodeURIComponent(projectId)}/settings`, { method: "PUT", body: settings });
