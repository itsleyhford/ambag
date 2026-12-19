// backend/src/controllers/taskController.js
import * as taskService from "../services/taskService.js";
import * as receiptService from "../services/receiptService.js";

export async function board(req, res) {
  res.json(await taskService.getBoard(req.user, req.params.groupId));
}

export async function create(req, res) {
  res.status(201).json({ task: await taskService.createTask(req.user, req.params.groupId, req.body) });
}

export async function detail(req, res) {
  res.json(await taskService.getTaskDetail(req.user, req.params.taskId));
}

export async function remove(req, res) {
  res.json(await taskService.deleteTask(req.user, req.params.taskId));
}

export async function claim(req, res) {
  res.json(await taskService.claimTask(req.user, req.params.taskId));
}

export async function unclaim(req, res) {
  res.json(await taskService.unclaimTask(req.user, req.params.taskId));
}

export async function setShares(req, res) {
  res.json(await taskService.setShares(req.user, req.params.taskId, req.body));
}

export async function confirmShare(req, res) {
  res.json(await taskService.confirmShare(req.user, req.params.taskId));
}

export async function setStatus(req, res) {
  res.json(await taskService.setStatus(req.user, req.params.taskId, req.body));
}

export async function addComment(req, res) {
  res.status(201).json({ comment: await taskService.addComment(req.user, req.params.taskId, req.body) });
}

export async function addReceipt(req, res) {
  res.status(201).json({ receipt: await receiptService.addReceipt(req.user, req.params.taskId, req.body, req.file) });
}

/** Sends a receipt file as a download (never shown inline in the browser). */
export async function downloadReceipt(req, res) {
  const { absolutePath, fileName, fileType } = await receiptService.getReceiptFile(req.user, req.params.receiptId);
  res.setHeader("Content-Type", fileType);
  res.setHeader("Cache-Control", "private, no-store");
  res.download(absolutePath, fileName, (error) => {
    if (error && !res.headersSent) res.status(404).json({ error: "Not found." });
  });
}

export async function update(req, res) {
  res.json(await taskService.updateTask(req.user, req.params.taskId, req.body));
}

export async function requestHandoff(req, res) {
  res.json(await taskService.requestHandoff(req.user, req.params.taskId, req.body));
}

export async function acceptHandoff(req, res) {
  res.json(await taskService.answerHandoff(req.user, req.params.taskId, true));
}

export async function declineHandoff(req, res) {
  res.json(await taskService.answerHandoff(req.user, req.params.taskId, false));
}
