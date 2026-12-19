// backend/src/services/projectService.js
// Projects and milestones, created by the class teacher.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { todayInZone } from "../utils/dates.js";
import * as projectModel from "../models/projectModel.js";
import { getOwnedClass } from "./classService.js";

/**
 * Creates a project with its milestones in ONE transaction, so a bad
 * milestone never leaves a half-made project behind.
 * Dates come in as "YYYY-MM-DD"; a milestone is due at 11:59 PM that day.
 * The score formula starts at the defaults (50/30/20, factor 0.80-1.10).
 */
export async function createProject(teacherId, classId, { title, milestones, templateId }) {
  const today = todayInZone(config.appTimezone);
  const fields = {};
  milestones.forEach((m, i) => {
    if (m.dueDate < today) fields[`milestones.${i}.dueDate`] = "Pick today or a later date.";
    if (m.claimDeadline && m.claimDeadline > m.dueDate) {
      fields[`milestones.${i}.claimDeadline`] = "The claim deadline must be on or before the due date.";
    }
  });
  if (Object.keys(fields).length > 0) throw new HttpError(400, "Please check the highlighted fields.", fields);

  return withTransaction(async (conn) => {
    await getOwnedClass(conn, teacherId, classId);
    const projectId = await projectModel.createProject(conn, { classId, title });
    if (templateId) {
      if (!(await projectModel.findTemplate(conn, templateId))) {
        throw new HttpError(400, "That template doesn't exist.", { templateId: "Pick a template from the list." });
      }
      await projectModel.setProjectTemplate(conn, projectId, templateId);
    }
    for (const m of milestones) {
      await projectModel.createMilestone(conn, {
        projectId,
        title: m.title,
        dueDate: `${m.dueDate} 23:59:00`,
        claimDeadline: m.claimDeadline ? `${m.claimDeadline} 23:59:00` : null,
      });
    }
    return { id: projectId, title };
  });
}

/** Project templates for the "New project" form (teachers only, read-only). */
export async function listTemplates() {
  return projectModel.findTemplates(pool);
}
