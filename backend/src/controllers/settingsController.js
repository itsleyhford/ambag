// backend/src/controllers/settingsController.js
import * as settingsService from "../services/settingsService.js";

export async function get(req, res) {
  res.json(await settingsService.getSettings(req.user, req.params.projectId));
}

export async function save(req, res) {
  res.json(await settingsService.saveSettings(req.user, req.params.projectId, req.body));
}
