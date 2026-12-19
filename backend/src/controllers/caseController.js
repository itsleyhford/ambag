// backend/src/controllers/caseController.js
import * as flagService from "../services/flagService.js";

export async function queue(req, res) {
  res.json(await flagService.getCaseQueue(req.user));
}

export async function resolveFlag(req, res) {
  res.json(await flagService.resolveFlag(req.user, req.params.flagId));
}

export async function resolveMismatch(req, res) {
  res.json(await flagService.resolveMismatch(req.user, req.params.caseId, req.body));
}

export async function evidence(req, res) {
  res.json(await flagService.getCaseEvidence(req.user, req.params.caseId));
}
