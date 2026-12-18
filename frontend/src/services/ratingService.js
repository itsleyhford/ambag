// frontend/src/services/ratingService.js
// Peer ratings (students). The server returns only the ratings YOU gave.
import { apiRequest } from "./apiClient.js";

const id = encodeURIComponent;

export const getRatingForm = (groupId) => apiRequest(`/groups/${id(groupId)}/ratings`);

/** ratings: [{ rateeId, reliability, effort, quality, collaboration, comment }] */
export const saveRatings = (groupId, milestoneId, ratings) =>
  apiRequest(`/groups/${id(groupId)}/milestones/${id(milestoneId)}/ratings`, { method: "PUT", body: { ratings } });
