// backend/src/controllers/adminController.js
import * as adminService from "../services/adminService.js";

export async function setStatus(req, res) {
  const user = await adminService.setAccountStatus(req.user.id, req.params.userId, req.body.status);
  res.json({ user });
}
