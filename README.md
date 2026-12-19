# AMBAG

AMBAG records each group member's real contribution in a group project so
teachers can grade fairly. "Ambag" means "contribution."

- **frontend/**: React + Vite + Tailwind CSS v4
- **backend/**: Node.js + Express + MySQL (TiDB Cloud in production)

## Requirements

- Node.js 20 or newer
- MySQL 8 (MySQL Workbench is fine for local development)

## 1. Backend setup

```bash
cd backend
npm install
copy .env.example .env      # Windows (use `cp` on Mac/Linux)
```

Open `backend/.env` and fill in your MySQL password and a long random
`JWT_SECRET`. Then create the tables and demo data:

```bash
npm run db:setup            # drops and recreates all 29 tables (development only)
npm run dev                 # API on http://localhost:5000
npm test                    # uses a separate ambag_test database
```

Demo accounts (password `Ambag123!`): `admin@ambag.test`, `teacher@ambag.test`,
`ana@ambag.test`, `ben@ambag.test`, `carla@ambag.test`, `dan@ambag.test`, and
`garcia@ambag.test` (a teacher waiting for admin approval).
Demo class code: `AMBAG03A` (class codes are 8 letters or numbers).

## 2. Frontend setup

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

In development Vite forwards `/api` to `http://localhost:5000`, so the login
cookie works without extra settings. `frontend/.env.example` explains
`VITE_API_URL` for deployment.

## Pages so far

| URL | Page |
|---|---|
| `/` | Landing page with the tappable sloth |
| `/login` | Log in |
| `/register` | Create account (student or teacher) |
| `/dashboard` | Dashboard for the logged-in role (student, teacher or admin) |
| `/classes` | Teacher: classes and "New class". Student: join a class with a code |
| `/classes/:classId` | Teacher: join code, students, projects with milestones, and groups |
| `/board` | Student: task board of their group (To do, In progress, Done) |
| `/groups/:groupId/board` | Task board of one group (the class teacher can view it) |
| `/log` | Student: contribution log of their group (filters by member, kind and milestone) |
| `/groups/:groupId/log` | Contribution log of one group (the class teacher can view it) |
| `/ratings` | Student: rate teammates 1–5 on reliability, effort, quality and collaboration |
| `/reports` | Teacher: milestones of their classes and the state of each fairness report |
| `/milestones/:milestoneId/report` | Teacher: rating progress, Close milestone, then the fairness report with Accept / Edit / Ignore |
| `/excuse` | Student: request an excuse (up to 7 days back) and see its status and the teacher's note |
| `/excuses` | Teacher: approve or reject excuses (a rejection needs a note) |
| `/results` | Student: own points, tasks and late tasks after the teacher decides (no peer score) |
| `/cases` | Teacher: case review queue: early-warning flags, logs-vs-ratings cases and disputed invisible work |
| `/invisible` | Student: log invisible work (research, interviews, coordination) and confirm or dispute teammates' entries |
| `/groups/:groupId/invisible` | Teacher: a group's invisible work with Approve / Reject |
| `/accounts` | Admin: search accounts, approve/decline teachers, deactivate/reactivate, reset passwords, admin log |
| `/change-password` | Everyone: change your password (forced after an admin reset) |
| `/projects/:projectId/settings` | Teacher: score weights, factor range and thresholds for one project, backdate limit for the class, and the team agreement |

## API so far

| Method | URL | What it does |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | Create a student (logged in right away) or teacher (pending admin approval) |
| POST | `/api/auth/login` | Log in, sets the httpOnly `ambag_token` cookie |
| POST | `/api/auth/logout` | Clears the cookie |
| GET | `/api/auth/me` | The logged-in user |
| GET | `/api/dashboard/student?groupId=` | Student: milestone, Fair-Share Meter, my tasks, group activity (own groups only) |
| GET | `/api/dashboard/teacher?classId=` | Teacher: class stats, groups, flags, pending excuses (own classes only) |
| GET | `/api/dashboard/admin` | Admin: account counts and teachers waiting for approval |
| PATCH | `/api/admin/users/:userId/status` | Admin: approve or reactivate (`active`), or decline or deactivate (`deactivated`) an account. Each change is written to the append-only `admin_log`. |
| GET | `/api/classes` | Teacher: own classes. Student: joined classes |
| POST | `/api/classes` | Teacher: create a class (random 8-character code) |
| POST | `/api/classes/join` | Student: join with a class code (rate-limited) |
| GET | `/api/classes/:classId` | Teacher: class detail (own classes only) |
| POST | `/api/classes/:classId/code` | Teacher: make a new join code (the old one stops working) |
| POST | `/api/classes/:classId/projects` | Teacher: create a project with its milestones |
| POST | `/api/projects/:projectId/groups` | Teacher: add a group to a project |
| POST | `/api/groups/:groupId/members` | Teacher: add an enrolled student (one group per project) |
| DELETE | `/api/groups/:groupId/members/:userId` | Teacher: remove a student who owns no tasks in the group |
| GET | `/api/groups/:groupId/board` | Group members and the class teacher: tasks, owners, milestones |
| POST | `/api/groups/:groupId/tasks` | Member: add a task (size small/medium/large = 1/3/5 points) |
| GET | `/api/tasks/:taskId` | Task detail with owners, receipts and comments |
| DELETE | `/api/tasks/:taskId` | Owner/creator: delete a task with no receipts |
| POST | `/api/tasks/:taskId/claim` | Member: claim an unclaimed task (claim cap and claim deadline apply) |
| POST | `/api/tasks/:taskId/unclaim` | Primary owner: give a task up (no receipts, no co-owners) |
| PUT | `/api/tasks/:taskId/owners` | Primary owner: set co-owner shares (must total 100%) |
| POST | `/api/tasks/:taskId/confirm-share` | Co-owner: confirm their share |
| PATCH | `/api/tasks/:taskId/status` | Owner: move a task; Done needs a work receipt |
| POST | `/api/tasks/:taskId/receipts` | Owner: add a file (multipart), link or note receipt |
| POST | `/api/tasks/:taskId/comments` | Member: comment on a task |
| GET | `/api/receipts/:receiptId/file` | Download a receipt file (group members and the class teacher only) |
| GET | `/api/groups/:groupId/activity?userId=&type=&milestoneId=&before=` | Members and the class teacher: the contribution log, newest first, 40 per page (read-only) |
| GET | `/api/groups/:groupId/ratings` | Student member: milestones, teammates and ONLY the ratings they gave |
| PUT | `/api/groups/:groupId/milestones/:milestoneId/ratings` | Student member: save ratings for teammates (and optionally themself) until the milestone closes |
| GET | `/api/reports` | Teacher: milestones of own classes with rating and decision counts |
| GET | `/api/milestones/:milestoneId/report` | Teacher: rating progress and who rated whom; after closing, scores, factor, confidence and "explain this score" |
| POST | `/api/milestones/:milestoneId/close` | Teacher: close a milestone, lock its ratings, run the reliability check and make the report |
| PATCH | `/api/reports/:reportId` | Teacher: `accepted`, `edited` (factor 0.50–1.50 and a note required) or `ignored` |
| GET | `/api/results` | Student: own finalized results only (points, tasks, timing; never peer scores or the factor) |
| GET | `/api/excuses/mine` | Student: own excuses and the earliest allowed start date per group |
| POST | `/api/groups/:groupId/excuses` | Student member: file an excuse (start at most `class.backdate_limit_days` back, no overlap) |
| GET | `/api/excuses` | Teacher: excuses in own classes, pending first |
| PATCH | `/api/excuses/:excuseId` | Teacher: `approved` or `rejected` (note required), once. Approving marks flags inside the dates `excused` |
| GET | `/api/cases` | Teacher: runs the flag check, then lists open flags and mismatch cases |
| POST | `/api/flags/:flagId/resolve` | Teacher: mark a flag resolved (kept, not deleted) |
| POST | `/api/cases/:caseId/resolve` | Teacher: resolve a mismatch case with a note |
| GET | `/api/groups/:groupId/invisible` | Group member or class teacher: invisible-work entries of open milestones |
| POST | `/api/groups/:groupId/invisible` | Student member: log invisible work (1–5 points) on an open milestone |
| POST | `/api/invisible/:workId/decision` | Teammate (not the author): `confirmed` or `disputed` |
| PATCH | `/api/invisible/:workId` | Class teacher: `approved` or `rejected` (final) |
| POST | `/api/auth/password` | Logged in: change your own password (current password required) |
| GET | `/api/admin/users` | Admin: `?q=` name/email, `role`, `status`, `page` (20 per page) |
| POST | `/api/admin/users/:userId/reset-password` | Admin: one-time temporary password (shown once, never stored in plain text); the user must set a new one |
| GET | `/api/admin/log` | Admin: latest admin actions, `?userId=` for one account |
| GET | `/api/projects/:projectId/settings` | Class teacher: the project's weights and thresholds |
| PUT | `/api/projects/:projectId/settings` | Class teacher: save them (weights must add up to 100) |

| PATCH / DELETE | `/api/classes/:classId` | Class teacher: rename, set when the join code expires / delete (only with no projects) |
| PATCH / DELETE | `/api/projects/:projectId` | Class teacher: rename / delete (only before any task, log entry, excuse or flag exists) |
| POST | `/api/projects/:projectId/milestones` | Class teacher: add a milestone (10 at most) |
| PATCH / DELETE | `/api/milestones/:milestoneId` | Class teacher: edit an open milestone / delete one with no work (never the last one) |
| PATCH | `/api/tasks/:taskId` | Owner (or creator while unclaimed): title, size, deadline. Size only in To do. Teacher: size override only |
| POST | `/api/tasks/:taskId/handoff` | Primary owner: offer the task to a teammate |
| POST | `/api/tasks/:taskId/handoff/accept` | The teammate: take over as primary owner (agreement and claim cap are checked) |
| POST | `/api/tasks/:taskId/handoff/decline` | The teammate declines, or the owner cancels |
| GET / PUT | `/api/projects/:projectId/agreement` | Class teacher: the team agreement (new text = new version everyone accepts again) |
| GET | `/api/groups/:groupId/agreement` | Member or class teacher: the agreement and who accepted it |
| POST | `/api/groups/:groupId/agreement/accept` | Member: accept it (needed before claiming tasks) |
| POST | `/api/groups/:groupId/concerns` | Member: private note to the teacher (never in the log) |
| GET | `/api/concerns/mine` | Student: notes you sent and their status |
| GET / PATCH | `/api/concerns`, `/api/concerns/:concernId` | Teacher: notes in your classes / mark `read` or `resolved` |
| GET | `/api/cases/:caseId/evidence` | Teacher: a mismatch case's log entries next to the ratings received |
| GET | `/api/templates` | Teacher: project templates |
| GET | `/api/milestones/:milestoneId/report.csv` | Class teacher: fairness report as CSV |
| GET | `/api/projects/:projectId/summary.csv` | Class teacher: points, invisible work and final factor per member as CSV |

Register and login are limited to 10 tries per 15 minutes per IP address, and joining a class to 20.

Work-receipt files: PDF, Word, Excel, PowerPoint, PNG or JPG up to `MAX_UPLOAD_MB` (10 MB). The server checks the file's first bytes, not just its name, and saves it under a random name in `UPLOAD_DIR` (`backend/uploads/`, ignored by Git).

## Offline mode

When the connection drops, AMBAG keeps working in the open tab:

- Pages show the last data loaded on this device (saved in the browser's localStorage, per user, wiped at log out).
- Claiming a task, moving it, comments, link and note receipts, and logging or confirming invisible work are saved in an **offline queue** on the device. File receipts need a connection.
- When the connection is back, the queue is sent in order with the header `X-Offline-At` (the device time of each change). The server checks every change again. A change it refuses (for example a task someone else claimed first) is listed in the bar so the student knows.
- In the contribution log those entries have `source = 'offline'`, `synced_later = 1` and show "Synced later". If the device time is more than 72 hours old or in the future, `is_verified = 0` and the log shows "Time not verified".
- The device time is used for the log only. Deadlines and on-time scores always use the server clock, because a device clock can be changed.

Reloading the page while offline is not supported yet (that needs a service worker), so keep the tab open.

## Admin accounts

- Admins can't change their own account or other admin accounts.
- Deactivating blocks login and every open session right away (the account is checked on every request).
- A password reset sets `user.must_change_password = 1`. Until the person picks a new password, the server answers 403 on every route except `/api/auth/me` and `/api/auth/password`.
- Every approve, decline, deactivate, reactivate and reset is written to `admin_log` in the same transaction.

## How the fairness report works

When the teacher closes a milestone, AMBAG makes one report row per member (see `backend/src/utils/fairness.js`):

- **Effort** = the member's done points (points × their share %, plus counted invisible work) ÷ the top member's done points × 100. Invisible work counts only when a teammate confirmed it or the teacher approved it, and adds at most `project.invisible_cap_pct` (default 20%) of the member's task points.
- **Peer** = the weighted average of teammates' ratings (1–5) shown as 0–100. Self-ratings are kept but not scored. If nobody rated the member, 50 is used and confidence is Low.
- **On time** = tasks finished by their deadline ÷ tasks owned × 100, compared in Manila time. Tasks whose deadline falls inside an approved excuse are left out.
- **Score** = the project weights (default 50/30/20) applied to the three numbers.
- **Suggested factor** = score ÷ group average, kept inside the project's range (default 0.80–1.10).
- **Confidence** is Low with fewer than 3 log entries or 2 ratings, Medium when the logs and ratings disagree (Mismatch Radar) or a rating was down-weighted, and High otherwise.
- **Rating reliability check:** a rater who gave every teammate the same scores, two members who gave each other all 5s that nobody else agrees with, and a rating 2+ points below the other raters get weight 0.5. The rating is kept, with the reason.

AMBAG never sets a grade. The teacher accepts, edits (with a note) or ignores each factor.

## Early-warning flags

TiDB has no scheduled jobs, so the flag check runs when a teacher opens **Case review** (or presses "Check now"). Running it again never raises the same flag twice. It raises:

- **Inactive:** a member has no log entry for `project.inactive_days` days (default 5).
- **Missed deadline:** a task the member owns is past its deadline and not Done.
- **No claims:** after the claim deadline, a member who claimed nothing, and each task nobody claimed (never auto-assigned).
- **Workload imbalance:** in groups of 4 or more, a member holding more than `project.imbalance_pct` (default 60%) of the group's done points.

- **Low share:** in groups of 4 or more, after a milestone's due date and before it closes, a member holding less than half of their expected share of the done points. The expected share is an equal share, lowered for approved excuse days.

Days covered by an approved excuse never raise Inactive or Missed deadline flags. Students never see flags.

## Teamwork features

- **Team agreement:** the teacher writes it on the project's settings page. Each member accepts it on the task board before they can claim or take over a task. Editing it makes a new version that everyone accepts again; old versions and acceptances are kept.
- **Silent concern:** "Private note to teacher" on the task board. Only the teacher sees it (in Case review), and it is not written to the activity log.
- **Handoff:** the primary owner offers a task to a teammate, who must accept. Nobody gets work dumped on them.
- **Excuse Shield:** approved excuse days inside a milestone (from the previous milestone's due date, or 14 days) lower that member's expected share in the fairness report's effort score (never below 25% of a full share). The student Fair-Share Meter is not changed, so teammates can't guess who had an excuse.
- **Side-by-side evidence:** in Case review, "Show evidence" puts a member's log entries next to the ratings they received, with each rating's weight.
- **Deadline Rush Meter:** on the fairness report, the share of finished points that were finished on the due day (Manila time) or later, per group and member.
- **Project templates:** Capstone, Research paper, Presentation and Coding project. Picking one fills in the milestones; each new group gets the template's suggested tasks (unclaimed).
- **Export:** "Download CSV" on the fairness report and "Export CSV" on each project. Cells that start with `=`, `+`, `-` or `@` get a leading `'` so spreadsheets don't run them as formulas (CSV injection). "Print or save as PDF" uses the browser's print dialog; the sidebar is hidden when printing.
