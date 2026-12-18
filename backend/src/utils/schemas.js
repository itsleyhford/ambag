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
  .max(254, { error: "This email is too long." })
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
    .max(80, { error: "Use 80 characters or fewer." }),
  email,
  password: newPassword,
  // Optional for students; ignored for teachers. Stored codes are UPPERCASE.
  classCode: z
    .string()
    .trim()
    .toUpperCase()
    .max(12, { error: "Class codes are 12 characters or fewer." })
    .regex(/^[A-Z0-9-]*$/, { error: "Class codes use only letters, numbers and dashes." })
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
  status: z.enum(["active", "inactive"], { error: "Choose active or inactive." }),
});
