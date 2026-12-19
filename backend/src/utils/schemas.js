// backend/src/utils/schemas.js
// zod schemas that validate AND clean request input on the server.
// The React forms check the same things for quick feedback, but these are the
// checks that actually protect the API.
import { z } from "zod";

// Emails are trimmed and lowercased, so "  Ana@School.edu " and
// "ana@school.edu" are the same account.
const email = z
  .string({ error: "Enter your email." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Enter your email." })
  .max(150, { error: "Use an email of 150 characters or fewer." })
  .pipe(z.email({ error: "Enter a valid email, like name@school.edu." }));

// bcrypt only reads the first 72 BYTES of a password, so longer ones are
// refused instead of being silently cut.
const newPassword = z
  .string({ error: "Enter a password." })
  .min(8, { error: "Use at least 8 characters with a number." })
  .refine((value) => /\d/.test(value) && /\p{L}/u.test(value), {
    error: "Use at least 8 characters with a number.",
  })
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
    error: "This password is too long (72 characters at most).",
  });

export const registerSchema = z.object({
  role: z.enum(["student", "teacher"], { error: "Choose Student or Teacher." }),
  name: z
    .string({ error: "Enter your full name." })
    .trim()
    .min(2, { error: "Enter your full name." })
    .max(100, { error: "Use 100 characters or fewer." }),
  email,
  password: newPassword,
  // Optional for students; ignored for teachers. Stored codes are UPPERCASE.
  classCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z0-9]{8})?$/, { error: "Class codes are 8 letters or numbers." })
    .optional()
    .transform((value) => value || undefined),
  agreed: z.literal(true, { error: "Please tick this box to continue." }),
});

export const loginSchema = z.object({
  email,
  // No strength rules here: we only compare it with the stored hash.
  password: z
    .string({ error: "Enter your password." })
    .min(1, { error: "Enter your password." })
    .max(200, { error: "Enter your password." }),
});

/**
 * Optional positive whole-number id in the query string, e.g. ?classId=3.
 * Anything else ("abc", "-1", "1.5") is ignored -> the default is used.
 */
function optionalId() {
  return z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .catch(undefined);
}

export const studentDashboardQuery = z.object({ groupId: optionalId() });
export const teacherDashboardQuery = z.object({ classId: optionalId() });

/** :userId in the URL. A bad id is treated as "not found" (404), never 500. */
export const userIdParams = z.object({
  userId: z.coerce.number().int().positive(),
});

export const accountStatusSchema = z.object({
  status: z.enum(["active", "deactivated"], { error: "Choose active or deactivated." }),
});

/* ---------- Classes, projects and groups ---------- */

/** "YYYY-MM-DD" that is a real calendar date (no Feb 30). */
const dateOnly = (message) =>
  z
    .string({ error: message })
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: message })
    .refine((value) => {
      const d = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
    }, { error: message });

export const createClassSchema = z.object({
  className: z
    .string({ error: "Enter a class name." })
    .trim()
    .min(2, { error: "Enter a class name." })
    .max(100, { error: "Use 100 characters or fewer." }),
});

export const joinClassSchema = z.object({
  classCode: z
    .string({ error: "Enter the class code." })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8}$/, { error: "Class codes are 8 letters or numbers." }),
});

const milestoneInput = z.object({
  title: z
    .string({ error: "Enter a milestone title." })
    .trim()
    .min(2, { error: "Enter a milestone title." })
    .max(150, { error: "Use 150 characters or fewer." }),
  dueDate: dateOnly("Pick a due date."),
  claimDeadline: z
    .union([dateOnly("Pick a valid date."), z.literal(""), z.null()])
    .optional()
    .transform((value) => value || undefined),
});

/** Teacher edits a class: new name, and when the join code expires (or never). */
export const updateClassSchema = z.object({
  className: z
    .string({ error: "Enter a class name." })
    .trim()
    .min(2, { error: "Enter a class name." })
    .max(100, { error: "Use 100 characters or fewer." }),
  codeExpiresOn: z
    .union([dateOnly("Pick a valid date."), z.literal(""), z.null()])
    .optional()
    .transform((value) => value || null),
});

export const projectTitleSchema = z.object({
  title: z
    .string({ error: "Enter a project title." })
    .trim()
    .min(2, { error: "Enter a project title." })
    .max(150, { error: "Use 150 characters or fewer." }),
});

/** Add or edit one milestone. */
export const milestoneSchema = milestoneInput;

export const createProjectSchema = z.object({
  title: z
    .string({ error: "Enter a project title." })
    .trim()
    .min(2, { error: "Enter a project title." })
    .max(150, { error: "Use 150 characters or fewer." }),
  milestones: z
    .array(milestoneInput, { error: "Add at least one milestone." })
    .min(1, { error: "Add at least one milestone." })
    .max(10, { error: "Use 10 milestones or fewer." }),
  // Optional: the template the milestones came from. Groups made later get
  // the template's suggested tasks.
  templateId: z.coerce.number().int().positive().nullish(),
});

export const createGroupSchema = z.object({
  groupName: z
    .string({ error: "Enter a group name." })
    .trim()
    .min(1, { error: "Enter a group name." })
    .max(50, { error: "Use 50 characters or fewer." }),
});

export const addMemberSchema = z.object({
  userId: z.coerce.number({ error: "Choose a student." }).int().positive({ error: "Choose a student." }),
});

/* ---------- Task board ---------- */

export const createTaskSchema = z.object({
  milestoneId: z.coerce.number({ error: "Choose a milestone." }).int().positive({ error: "Choose a milestone." }),
  title: z
    .string({ error: "Enter a task title." })
    .trim()
    .min(3, { error: "Enter a task title (3 characters or more)." })
    .max(150, { error: "Use 150 characters or fewer." }),
  size: z.enum(["small", "medium", "large"], { error: "Choose a size." }),
  deadline: z
    .union([dateOnly("Pick a valid date."), z.literal(""), z.null()])
    .optional()
    .transform((value) => value || undefined),
});

/** Edit a task. Size changes after work starts are for the teacher only. */
export const updateTaskSchema = z.object({
  title: z
    .string({ error: "Enter a task title." })
    .trim()
    .min(3, { error: "Enter a task title (3 characters or more)." })
    .max(150, { error: "Use 150 characters or fewer." }),
  size: z.enum(["small", "medium", "large"], { error: "Choose a size." }),
  deadline: z
    .union([dateOnly("Pick a valid date."), z.literal(""), z.null()])
    .optional()
    .transform((value) => value || null),
});

export const taskStatusSchema = z.object({
  status: z.enum(["todo", "in_progress", "done"], { error: "Choose a status." }),
});

export const taskSharesSchema = z.object({
  owners: z
    .array(
      z.object({
        userId: z.coerce.number().int().positive(),
        sharePercent: z.coerce
          .number({ error: "Enter a share." })
          .int({ error: "Use whole numbers." })
          .min(1, { error: "Each share is at least 1%." })
          .max(100, { error: "A share is at most 100%." }),
      })
    )
    .min(1, { error: "Add at least one owner." })
    .max(6, { error: "A task can have up to 6 owners." }),
});

export const commentSchema = z.object({
  text: z
    .string({ error: "Write a comment." })
    .trim()
    .min(1, { error: "Write a comment." })
    .max(1000, { error: "Use 1,000 characters or fewer." }),
});

/** Link and note receipts come as JSON; file receipts as multipart form data. */
export const receiptSchema = z.discriminatedUnion("receiptType", [
  z.object({
    receiptType: z.literal("link"),
    content: z
      .string({ error: "Paste a link." })
      .trim()
      .max(2000, { error: "This link is too long." })
      .pipe(z.url({ protocol: /^https?$/, error: "Paste a full link that starts with https://" })),
  }),
  z.object({
    receiptType: z.literal("note"),
    content: z
      .string({ error: "Write a short note." })
      .trim()
      .min(10, { error: "Describe the work in at least 10 characters." })
      .max(2000, { error: "Use 2,000 characters or fewer." }),
  }),
  z.object({ receiptType: z.literal("file"), content: z.any().optional().transform(() => undefined) }),
], { error: "Choose file, link or note." });

/** Every kind of entry the contribution log can hold (filter on the log page). */
export const EVENT_TYPES = [
  "task_created",
  "task_claimed",
  "task_unclaimed",
  "task_started",
  "task_reopened",
  "task_done",
  "task_deleted",
  "receipt_added",
  "shares_changed",
  "share_confirmed",
  "comment_added",
  "task_edited",
  "task_resized",
  "task_handed_off",
  "agreement_accepted",
];

/** ?userId=&type=&milestoneId=&before= on the contribution log. Bad values are ignored. */
export const activityQuery = z.object({
  userId: optionalId(),
  milestoneId: optionalId(),
  before: optionalId(),
  type: z.enum(EVENT_TYPES).optional().catch(undefined),
});

/** One 1–5 score on the peer rating form. */
const score = z.coerce
  .number({ error: "Pick a score from 1 to 5." })
  .int({ error: "Pick a score from 1 to 5." })
  .min(1, { error: "Pick a score from 1 to 5." })
  .max(5, { error: "Pick a score from 1 to 5." });

export const ratingsSchema = z.object({
  ratings: z
    .array(
      z.object({
        rateeId: z.coerce.number().int().positive(),
        reliability: score,
        effort: score,
        quality: score,
        collaboration: score,
        comment: z
          .string()
          .trim()
          .max(500, { error: "Keep comments under 500 characters." })
          .optional()
          .transform((v) => (v ? v : undefined)),
      })
    )
    .min(1, { error: "Rate at least one person." })
    .max(20),
});

/** The teacher's decision on a suggested factor. Editing needs a factor and a note. */
export const reportDecisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("accepted"), note: z.string().trim().max(500).optional() }),
  z.object({ decision: z.literal("ignored"), note: z.string().trim().max(500).optional() }),
  z.object({
    decision: z.literal("edited"),
    finalFactor: z.coerce
      .number({ error: "Enter a factor between 0.50 and 1.50." })
      .min(0.5, { error: "Enter a factor between 0.50 and 1.50." })
      .max(1.5, { error: "Enter a factor between 0.50 and 1.50." })
      .transform((n) => Math.round(n * 100) / 100),
    note: z
      .string({ error: "Add a short note explaining the change." })
      .trim()
      .min(5, { error: "Add a short note explaining the change." })
      .max(500, { error: "Keep the note under 500 characters." }),
  }),
]);

/** A student's excuse request. `reason` is a preset key or the student's own words. */
export const excuseSchema = z.object({
  reason: z
    .string({ error: "Tell your teacher the reason." })
    .trim()
    .min(3, { error: "Tell your teacher the reason." })
    .max(255, { error: "Use 255 characters or fewer." }),
  startDate: dateOnly("Pick a start date."),
  endDate: dateOnly("Pick an end date."),
});

/** The teacher's review. A rejection needs a short note for the student. */
export const excuseReviewSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("approved"),
    note: z
      .string()
      .trim()
      .max(500, { error: "Use 500 characters or fewer." })
      .optional()
      .transform((v) => v || undefined),
  }),
  z.object({
    decision: z.literal("rejected"),
    note: z
      .string({ error: "Tell the student why." })
      .trim()
      .min(5, { error: "Tell the student why." })
      .max(500, { error: "Use 500 characters or fewer." }),
  }),
]);

/** Resolving a mismatch case needs a short note (feature 7.4). */
export const resolveCaseSchema = z.object({
  note: z
    .string({ error: "Add a short note on what you found." })
    .trim()
    .min(5, { error: "Add a short note on what you found." })
    .max(500, { error: "Use 500 characters or fewer." }),
});

/** A member logs work the system can't see (research, interviews, coordination). */
export const invisibleWorkSchema = z.object({
  milestoneId: z.coerce.number({ error: "Pick a milestone." }).int().positive({ error: "Pick a milestone." }),
  description: z
    .string({ error: "Describe what you did." })
    .trim()
    .min(10, { error: "Describe what you did in at least 10 characters." })
    .max(500, { error: "Use 500 characters or fewer." }),
  points: z.coerce
    .number({ error: "Pick 1 to 5 points." })
    .int({ error: "Pick 1 to 5 points." })
    .min(1, { error: "Pick 1 to 5 points." })
    .max(5, { error: "Pick 1 to 5 points." }),
});

export const invisibleDecisionSchema = z.object({
  decision: z.enum(["confirm", "dispute"], { error: "Choose confirm or dispute." }),
});

export const invisibleTeacherSchema = z.object({
  decision: z.enum(["approved", "rejected"], { error: "Choose approve or reject." }),
});

const pct = (label, min, max) =>
  z.coerce
    .number({ error: `${label} must be a whole number from ${min} to ${max}.` })
    .int({ error: `${label} must be a whole number from ${min} to ${max}.` })
    .min(min, { error: `${label} must be a whole number from ${min} to ${max}.` })
    .max(max, { error: `${label} must be a whole number from ${min} to ${max}.` });
const factor = (label, min, max) =>
  z.coerce
    .number({ error: `${label} must be from ${min.toFixed(2)} to ${max.toFixed(2)}.` })
    .min(min, { error: `${label} must be from ${min.toFixed(2)} to ${max.toFixed(2)}.` })
    .max(max, { error: `${label} must be from ${min.toFixed(2)} to ${max.toFixed(2)}.` })
    .transform((n) => Math.round(n * 100) / 100);

/** Teacher settings of one project (limits match the CHECKs in schema.sql). */
export const projectSettingsSchema = z
  .object({
    wEffort: pct("Effort weight", 0, 100),
    wPeer: pct("Peer weight", 0, 100),
    wTimely: pct("On-time weight", 0, 100),
    minFactor: factor("Lowest factor", 0.5, 1),
    maxFactor: factor("Highest factor", 1, 1.5),
    claimCapPct: pct("Claim cap", 1, 100),
    inactiveDays: pct("Inactive days", 1, 30),
    imbalancePct: pct("Imbalance share", 1, 100),
    mismatchGap: pct("Mismatch gap", 1, 10),
    invisibleCapPct: pct("Invisible work cap", 0, 100),
    backdateDays: pct("Excuse backdate limit", 0, 30),
  })
  .refine((s) => s.wEffort + s.wPeer + s.wTimely === 100, { error: "The three weights must add up to 100.", path: ["wEffort"] });

/** The logged-in user changes their own password. */
export const changePasswordSchema = z.object({
  currentPassword: z
    .string({ error: "Enter your current password." })
    .min(1, { error: "Enter your current password." })
    .max(200, { error: "Enter your current password." }),
  newPassword,
});

/** Admin account search: ?q=ana&role=student&status=active&page=2 */
export const adminUserQuery = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  role: z.enum(["student", "teacher", "admin"]).optional().catch(undefined),
  status: z.enum(["pending", "active", "deactivated"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
});

/** Admin log: ?userId=5 shows only actions on that account. */
export const adminLogQuery = z.object({
  userId: z.coerce.number().int().positive().optional().catch(undefined),
});

/** Teacher: the team agreement text of a project. */
export const agreementSchema = z.object({
  text: z
    .string({ error: "Write the agreement." })
    .trim()
    .min(20, { error: "Write at least 20 characters." })
    .max(2000, { error: "Use 2,000 characters or fewer." }),
});

/** Student: a private concern for the teacher. */
export const concernSchema = z.object({
  text: z
    .string({ error: "Write your concern." })
    .trim()
    .min(10, { error: "Describe the problem in at least 10 characters." })
    .max(1000, { error: "Use 1,000 characters or fewer." }),
});

export const concernStatusSchema = z.object({
  status: z.enum(["read", "resolved"], { error: "Choose read or resolved." }),
});

/** Primary owner hands a task to a teammate. */
export const handoffSchema = z.object({
  toUserId: z.coerce.number({ error: "Choose a teammate." }).int().positive({ error: "Choose a teammate." }),
});
