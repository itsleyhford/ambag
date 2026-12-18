// backend/src/controllers/groupController.js
import * as groupService from "../services/groupService.js";

export async function create(req, res) {
  res.status(201).json({ group: await groupService.createGroup(req.user.id, req.params.projectId, req.body) });
}

export async function addMember(req, res) {
  res.json(await groupService.addMember(req.user.id, req.params.groupId, req.body));
}

export async function removeMember(req, res) {
  res.json(await groupService.removeMember(req.user.id, req.params.groupId, req.params.userId));
}
