// backend/src/controllers/activityController.js
import * as activityService from "../services/activityService.js";

export async function groupLog(req, res) {
  res.json(await activityService.getGroupLog(req.user, req.params.groupId, req.validatedQuery));
}
