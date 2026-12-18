// backend/src/controllers/ratingController.js
import * as ratingService from "../services/ratingService.js";

export async function form(req, res) {
  res.json(await ratingService.getRatingForm(req.user, req.params.groupId));
}

export async function save(req, res) {
  res.json(await ratingService.saveRatings(req.user, req.params.groupId, req.params.milestoneId, req.body));
}
