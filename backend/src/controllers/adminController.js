// backend/src/controllers/adminController.js
import * as adminService from "../services/adminService.js";

export async function setStatus(req, res) {
  const user = await adminService.setAccountStatus(req.user.id, req.params.userId, req.body.status);
  res.json({ user });
}

export async function listUsers(req, res) {
  res.json(await adminService.listUsers(req.validatedQuery));
}

export async function listLog(req, res) {
  res.json(await adminService.listLog(req.validatedQuery));
}

export async function resetPassword(req, res) {
  // The temporary password is in this one response only; it is never logged.
  res.set("Cache-Control", "no-store");
  res.json(await adminService.resetPassword(req.user.id, req.params.userId));
}
