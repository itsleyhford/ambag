-- backend/database/schema.sql
-- AMBAG database schema: all 29 tables of ERD v2, with the same table and
-- column names as the Data Dictionary (docs/Ambag_The_Data_Dictionary.docx).
--
-- Portable on purpose: plain MySQL 8 SQL with no triggers and no stored
-- procedures, so the same file runs on local MySQL and TiDB Cloud.
-- Business rules that span rows or tables (one primary owner, shares total
-- 100, weights total 100, append-only logs, ...) are enforced in the Express
-- services layer. The CHECK constraints below are a second safety net for
-- single-row rules (TiDB may ignore them, MySQL 8 enforces them).
--
-- WARNING: this file DROPS and recreates every table. Run it only on a
-- development database. `npm run db:setup` refuses to run in production.
--
-- `user` and `class` are written in backticks because they are MySQL keywords.
-- Tables are created parents first, in the order of ERD Figures 1 to 4.

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS flag;
DROP TABLE IF EXISTS excuse;
DROP TABLE IF EXISTS concern_note;
DROP TABLE IF EXISTS mismatch_case;
DROP TABLE IF EXISTS fairness_report;
DROP TABLE IF EXISTS peer_rating;
DROP TABLE IF EXISTS confirmation;
DROP TABLE IF EXISTS invisible_work;
DROP TABLE IF EXISTS ai_message;
DROP TABLE IF EXISTS ai_chat_session;
DROP TABLE IF EXISTS ai_summary;
DROP TABLE IF EXISTS activity_event;
DROP TABLE IF EXISTS receipt_check;
DROP TABLE IF EXISTS work_receipt;
DROP TABLE IF EXISTS task_comment;
DROP TABLE IF EXISTS task_owner;
DROP TABLE IF EXISTS task;
DROP TABLE IF EXISTS milestone;
DROP TABLE IF EXISTS integration_link;
DROP TABLE IF EXISTS group_member;
DROP TABLE IF EXISTS project_group;
DROP TABLE IF EXISTS agreement_acceptance;
DROP TABLE IF EXISTS team_agreement;
DROP TABLE IF EXISTS project;
DROP TABLE IF EXISTS project_template;
DROP TABLE IF EXISTS enrollment;
DROP TABLE IF EXISTS `class`;
DROP TABLE IF EXISTS admin_log;
DROP TABLE IF EXISTS `user`;
SET FOREIGN_KEY_CHECKS = 1;

/* =====================================================================
   Figure 1: accounts, classes and projects
   ===================================================================== */

-- Accounts. Teachers start as 'pending' until an admin approves them.
CREATE TABLE `user` (
  user_id       INT NOT NULL AUTO_INCREMENT,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash CHAR(60)     NOT NULL,   -- bcrypt hash, never plain text
  role          ENUM('teacher', 'student', 'admin') NOT NULL DEFAULT 'student',
  status        ENUM('pending', 'active', 'deactivated') NOT NULL DEFAULT 'active',
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,  -- 1 after an admin reset
  last_login    DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_user_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Append-only record of what admins did to accounts. The app only INSERTs.
CREATE TABLE admin_log (
  log_id         INT NOT NULL AUTO_INCREMENT,
  admin_id       INT NOT NULL,
  target_user_id INT NOT NULL,
  action         VARCHAR(100) NOT NULL,  -- e.g. approve_teacher, deactivate
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (log_id),
  KEY idx_admin_log_admin (admin_id),
  KEY idx_admin_log_target (target_user_id),
  CONSTRAINT fk_admin_log_admin  FOREIGN KEY (admin_id)       REFERENCES `user` (user_id),
  CONSTRAINT fk_admin_log_target FOREIGN KEY (target_user_id) REFERENCES `user` (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A teacher's class. Students join with class_code.
CREATE TABLE `class` (
  class_id            INT NOT NULL AUTO_INCREMENT,
  teacher_id          INT NOT NULL,
  class_name          VARCHAR(100) NOT NULL,
  class_code          CHAR(8) NOT NULL,      -- 8 letters/digits, stored UPPERCASE
  code_expires_at     DATETIME NULL,
  backdate_limit_days TINYINT NOT NULL DEFAULT 7,
  PRIMARY KEY (class_id),
  UNIQUE KEY uq_class_code (class_code),
  KEY idx_class_teacher (teacher_id),
  CONSTRAINT fk_class_teacher FOREIGN KEY (teacher_id) REFERENCES `user` (user_id),
  CONSTRAINT chk_class_backdate CHECK (backdate_limit_days BETWEEN 0 AND 30)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Strong (identifying): the key is class_id + user_id.
CREATE TABLE enrollment (
  class_id  INT NOT NULL,
  user_id   INT NOT NULL,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (class_id, user_id),
  KEY idx_enrollment_user (user_id),
  CONSTRAINT fk_enrollment_class FOREIGN KEY (class_id) REFERENCES `class` (class_id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollment_user  FOREIGN KEY (user_id)  REFERENCES `user` (user_id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_template (
  template_id     INT NOT NULL AUTO_INCREMENT,
  template_name   VARCHAR(100) NOT NULL,
  milestones_json JSON NOT NULL,           -- preset milestones and task sizes
  PRIMARY KEY (template_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A project with its score formula and warning thresholds.
-- Rule (services): w_effort + w_peer + w_timely = 100.
CREATE TABLE project (
  project_id        INT NOT NULL AUTO_INCREMENT,
  class_id          INT NOT NULL,
  template_id       INT NULL,
  title             VARCHAR(150) NOT NULL,
  w_effort          TINYINT NOT NULL DEFAULT 50,
  w_peer            TINYINT NOT NULL DEFAULT 30,
  w_timely          TINYINT NOT NULL DEFAULT 20,
  min_factor        DECIMAL(3,2) NOT NULL DEFAULT 0.80,
  max_factor        DECIMAL(3,2) NOT NULL DEFAULT 1.10,
  claim_cap_pct     TINYINT NOT NULL DEFAULT 50,
  inactive_days     TINYINT NOT NULL DEFAULT 5,
  imbalance_pct     TINYINT NOT NULL DEFAULT 60,
  mismatch_gap      TINYINT NOT NULL DEFAULT 2,
  invisible_cap_pct TINYINT NOT NULL DEFAULT 20,
  PRIMARY KEY (project_id),
  KEY idx_project_class (class_id),
  KEY idx_project_template (template_id),
  CONSTRAINT fk_project_class    FOREIGN KEY (class_id)    REFERENCES `class` (class_id) ON DELETE CASCADE,
  CONSTRAINT fk_project_template FOREIGN KEY (template_id) REFERENCES project_template (template_id) ON DELETE SET NULL,
  CONSTRAINT chk_project_weights CHECK (w_effort + w_peer + w_timely = 100),
  CONSTRAINT chk_project_factors CHECK (min_factor BETWEEN 0.50 AND 1.00 AND max_factor BETWEEN 1.00 AND 1.50),
  CONSTRAINT chk_project_limits  CHECK (claim_cap_pct BETWEEN 1 AND 100 AND inactive_days BETWEEN 1 AND 30
                                        AND imbalance_pct BETWEEN 1 AND 100 AND mismatch_gap BETWEEN 1 AND 10
                                        AND invisible_cap_pct BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE team_agreement (
  agreement_id   INT NOT NULL AUTO_INCREMENT,
  project_id     INT NOT NULL,
  agreement_text TEXT NOT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (agreement_id),
  KEY idx_agreement_project (project_id),
  CONSTRAINT fk_agreement_project FOREIGN KEY (project_id) REFERENCES project (project_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Strong (identifying): the key is agreement_id + user_id.
CREATE TABLE agreement_acceptance (
  agreement_id INT NOT NULL,
  user_id      INT NOT NULL,
  accepted_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (agreement_id, user_id),
  KEY idx_acceptance_user (user_id),
  CONSTRAINT fk_acceptance_agreement FOREIGN KEY (agreement_id) REFERENCES team_agreement (agreement_id) ON DELETE CASCADE,
  CONSTRAINT fk_acceptance_user      FOREIGN KEY (user_id)      REFERENCES `user` (user_id)             ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Named project_group because GROUP is a reserved word in MySQL.
CREATE TABLE project_group (
  group_id   INT NOT NULL AUTO_INCREMENT,
  project_id INT NOT NULL,
  group_name VARCHAR(50) NOT NULL,
  PRIMARY KEY (group_id),
  KEY idx_group_project (project_id),
  CONSTRAINT fk_group_project FOREIGN KEY (project_id) REFERENCES project (project_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Strong (identifying): the key is group_id + user_id.
-- Rule (services): a student is in only one group per project.
CREATE TABLE group_member (
  group_id  INT NOT NULL,
  user_id   INT NOT NULL,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, user_id),
  KEY idx_member_user (user_id),
  CONSTRAINT fk_member_group FOREIGN KEY (group_id) REFERENCES project_group (group_id) ON DELETE CASCADE,
  CONSTRAINT fk_member_user  FOREIGN KEY (user_id)  REFERENCES `user` (user_id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE integration_link (
  link_id     INT NOT NULL AUTO_INCREMENT,
  group_id    INT NOT NULL,
  provider    ENUM('google_docs', 'github') NOT NULL,
  external_id VARCHAR(255) NOT NULL,
  PRIMARY KEY (link_id),
  KEY idx_link_group (group_id),
  CONSTRAINT fk_link_group FOREIGN KEY (group_id) REFERENCES project_group (group_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE milestone (
  milestone_id   INT NOT NULL AUTO_INCREMENT,
  project_id     INT NOT NULL,
  title          VARCHAR(150) NOT NULL,
  due_date       DATETIME NOT NULL,
  claim_deadline DATETIME NULL,
  closed_at      DATETIME NULL,      -- set when the teacher closes it
  PRIMARY KEY (milestone_id),
  KEY idx_milestone_project (project_id),
  CONSTRAINT fk_milestone_project FOREIGN KEY (project_id) REFERENCES project (project_id) ON DELETE CASCADE,
  CONSTRAINT chk_milestone_claim CHECK (claim_deadline IS NULL OR claim_deadline <= due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/* =====================================================================
   Figure 2: tasks and work receipts
   ===================================================================== */

-- Size small/medium/large = 1/3/5 effort points (the server sets points).
-- Rule (services): status 'done' needs at least one work receipt.
CREATE TABLE task (
  task_id      INT NOT NULL AUTO_INCREMENT,
  milestone_id INT NOT NULL,
  group_id     INT NOT NULL,
  created_by   INT NOT NULL,
  title        VARCHAR(150) NOT NULL,
  size         ENUM('small', 'medium', 'large') NOT NULL,
  points       TINYINT NOT NULL,
  status       ENUM('todo', 'in_progress', 'done') NOT NULL DEFAULT 'todo',
  deadline     DATETIME NULL,
  completed_at DATETIME NULL,
  handoff_to   INT NULL,                 -- a handoff waiting for this member to accept
  PRIMARY KEY (task_id),
  KEY idx_task_group (group_id),
  KEY idx_task_milestone (milestone_id),
  CONSTRAINT fk_task_handoff   FOREIGN KEY (handoff_to)   REFERENCES `user` (user_id),
  CONSTRAINT fk_task_milestone FOREIGN KEY (milestone_id) REFERENCES milestone (milestone_id)  ON DELETE CASCADE,
  CONSTRAINT fk_task_group     FOREIGN KEY (group_id)     REFERENCES project_group (group_id)  ON DELETE CASCADE,
  CONSTRAINT fk_task_creator   FOREIGN KEY (created_by)   REFERENCES `user` (user_id),
  CONSTRAINT chk_task_points   CHECK (points IN (1, 3, 5))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Strong (identifying): the key is task_id + user_id.
-- Rule (services): exactly one 'primary' owner per task; shares total 100.
CREATE TABLE task_owner (
  task_id       INT NOT NULL,
  user_id       INT NOT NULL,
  owner_type    ENUM('primary', 'co_owner') NOT NULL,
  share_percent TINYINT NOT NULL,
  claimed_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  confirmed_at  DATETIME NULL,
  PRIMARY KEY (task_id, user_id),
  KEY idx_owner_user (user_id),
  CONSTRAINT fk_owner_task FOREIGN KEY (task_id) REFERENCES task (task_id)   ON DELETE CASCADE,
  CONSTRAINT fk_owner_user FOREIGN KEY (user_id) REFERENCES `user` (user_id) ON DELETE CASCADE,
  CONSTRAINT chk_owner_share CHECK (share_percent BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE task_comment (
  comment_id   INT NOT NULL AUTO_INCREMENT,
  task_id      INT NOT NULL,
  user_id      INT NOT NULL,
  comment_text TEXT NOT NULL,              -- 1 to 1,000 characters (checked by the server)
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (comment_id),
  KEY idx_comment_task (task_id),
  CONSTRAINT fk_comment_task FOREIGN KEY (task_id) REFERENCES task (task_id) ON DELETE CASCADE,
  CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES `user` (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Proof of work. No ON DELETE CASCADE: a task with receipts can't be deleted.
-- file_type and file_size are checked by the server before saving.
CREATE TABLE work_receipt (
  receipt_id   INT NOT NULL AUTO_INCREMENT,
  task_id      INT NOT NULL,
  user_id      INT NOT NULL,
  receipt_type ENUM('file', 'link', 'note') NOT NULL,
  content      TEXT NULL,                 -- the link or the note
  file_path    VARCHAR(255) NULL,
  file_type    VARCHAR(100) NULL,         -- MIME type, allowed types only
  file_size    INT NULL,                  -- bytes
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (receipt_id),
  KEY idx_receipt_task (task_id),
  CONSTRAINT fk_receipt_task FOREIGN KEY (task_id) REFERENCES task (task_id),
  CONSTRAINT fk_receipt_user FOREIGN KEY (user_id) REFERENCES `user` (user_id),
  CONSTRAINT chk_receipt_size CHECK (file_size IS NULL OR file_size >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE receipt_check (
  check_id         INT NOT NULL AUTO_INCREMENT,
  receipt_id       INT NOT NULL,
  ai_result        ENUM('ok', 'mismatch', 'unclear') NOT NULL,
  ai_note          VARCHAR(500) NULL,
  teacher_decision ENUM('pending', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
  checked_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at       DATETIME NULL,
  PRIMARY KEY (check_id),
  KEY idx_check_receipt (receipt_id),
  CONSTRAINT fk_check_receipt FOREIGN KEY (receipt_id) REFERENCES work_receipt (receipt_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/* =====================================================================
   Figure 3: activity log, AI check-in and invisible work
   ===================================================================== */

-- Append-only contribution log. The app only ever INSERTs here.
-- ref_id has NO foreign key on purpose, so the entry for a deleted record is
-- kept. A correction is a new row that points to the old one.
CREATE TABLE activity_event (
  event_id          BIGINT NOT NULL AUTO_INCREMENT,
  group_id          INT NOT NULL,
  user_id           INT NOT NULL,
  corrects_event_id BIGINT NULL,
  event_type        VARCHAR(50) NOT NULL,   -- e.g. task_done, upload, comment
  ref_id            INT NULL,
  source            ENUM('app', 'offline', 'google_docs', 'github') NOT NULL DEFAULT 'app',
  occurred_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,  -- device time
  received_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,  -- server time
  synced_later      TINYINT(1) NOT NULL DEFAULT 0,
  is_verified       TINYINT(1) NOT NULL DEFAULT 1,  -- 0 = device time was too far off
  PRIMARY KEY (event_id),
  KEY idx_event_group_time (group_id, occurred_at),
  KEY idx_event_user (user_id),
  CONSTRAINT fk_event_group    FOREIGN KEY (group_id)          REFERENCES project_group (group_id),
  CONSTRAINT fk_event_user     FOREIGN KEY (user_id)           REFERENCES `user` (user_id),
  CONSTRAINT fk_event_corrects FOREIGN KEY (corrects_event_id) REFERENCES activity_event (event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- AI summary of one member in one milestone. source_event_ids lists the log
-- entries it used, so the teacher can check every claim.
CREATE TABLE ai_summary (
  summary_id       INT NOT NULL AUTO_INCREMENT,
  milestone_id     INT NOT NULL,
  user_id          INT NOT NULL,
  summary_text     TEXT NOT NULL,
  source_event_ids JSON NOT NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (summary_id),
  KEY idx_summary_milestone_user (milestone_id, user_id),
  CONSTRAINT fk_summary_milestone FOREIGN KEY (milestone_id) REFERENCES milestone (milestone_id) ON DELETE CASCADE,
  CONSTRAINT fk_summary_user      FOREIGN KEY (user_id)      REFERENCES `user` (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE ai_chat_session (
  session_id INT NOT NULL AUTO_INCREMENT,
  group_id   INT NOT NULL,
  user_id    INT NOT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id),
  KEY idx_session_group_user (group_id, user_id),
  CONSTRAINT fk_session_group FOREIGN KEY (group_id) REFERENCES project_group (group_id) ON DELETE CASCADE,
  CONSTRAINT fk_session_user  FOREIGN KEY (user_id)  REFERENCES `user` (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE ai_message (
  message_id  INT NOT NULL AUTO_INCREMENT,
  session_id  INT NOT NULL,
  role        ENUM('student', 'assistant') NOT NULL,
  content     TEXT NOT NULL,
  tokens_used INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id),
  KEY idx_message_session (session_id),
  CONSTRAINT fk_message_session FOREIGN KEY (session_id) REFERENCES ai_chat_session (session_id) ON DELETE CASCADE,
  CONSTRAINT chk_message_tokens CHECK (tokens_used IS NULL OR tokens_used >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Work with no file (meetings, research...). It counts only after a teammate
-- confirms it or the teacher approves it, up to invisible_cap_pct per milestone.
CREATE TABLE invisible_work (
  work_id      INT NOT NULL AUTO_INCREMENT,
  group_id     INT NOT NULL,
  milestone_id INT NOT NULL,
  user_id      INT NOT NULL,
  session_id   INT NULL,                   -- the AI chat that produced it, if any
  description  VARCHAR(500) NOT NULL,
  points       TINYINT NOT NULL,
  status       ENUM('pending', 'confirmed', 'disputed', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (work_id),
  KEY idx_invisible_group (group_id),
  KEY idx_invisible_milestone_user (milestone_id, user_id),
  CONSTRAINT fk_invisible_group     FOREIGN KEY (group_id)     REFERENCES project_group (group_id)    ON DELETE CASCADE,
  CONSTRAINT fk_invisible_milestone FOREIGN KEY (milestone_id) REFERENCES milestone (milestone_id),
  CONSTRAINT fk_invisible_user      FOREIGN KEY (user_id)      REFERENCES `user` (user_id),
  CONSTRAINT fk_invisible_session   FOREIGN KEY (session_id)   REFERENCES ai_chat_session (session_id) ON DELETE SET NULL,
  CONSTRAINT chk_invisible_points   CHECK (points BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE confirmation (
  confirmation_id INT NOT NULL AUTO_INCREMENT,
  work_id         INT NOT NULL,
  confirmer_id    INT NOT NULL,
  decision        ENUM('confirm', 'dispute') NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (confirmation_id),
  UNIQUE KEY uq_confirmation_once (work_id, confirmer_id),
  CONSTRAINT fk_confirmation_work FOREIGN KEY (work_id)      REFERENCES invisible_work (work_id) ON DELETE CASCADE,
  CONSTRAINT fk_confirmation_user FOREIGN KEY (confirmer_id) REFERENCES `user` (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/* =====================================================================
   Figure 4: evaluation and warnings
   ===================================================================== */

-- Visible ONLY to the teacher. A self-rating is stored but not scored.
-- Suspicious ratings are down-weighted (weight < 1), never deleted.
CREATE TABLE peer_rating (
  rating_id     INT NOT NULL AUTO_INCREMENT,
  milestone_id  INT NOT NULL,
  rater_id      INT NOT NULL,
  ratee_id      INT NOT NULL,
  reliability   TINYINT NOT NULL,
  effort        TINYINT NOT NULL,
  quality       TINYINT NOT NULL,
  collaboration TINYINT NOT NULL,
  `comment`     VARCHAR(500) NULL,
  is_self       TINYINT(1) NOT NULL DEFAULT 0,
  weight        DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  weight_reason VARCHAR(255) NULL,
  locked_at     DATETIME NULL,
  PRIMARY KEY (rating_id),
  UNIQUE KEY uq_rating_once (milestone_id, rater_id, ratee_id),
  KEY idx_rating_ratee (ratee_id),
  CONSTRAINT fk_rating_milestone FOREIGN KEY (milestone_id) REFERENCES milestone (milestone_id) ON DELETE CASCADE,
  CONSTRAINT fk_rating_rater     FOREIGN KEY (rater_id)     REFERENCES `user` (user_id),
  CONSTRAINT fk_rating_ratee     FOREIGN KEY (ratee_id)     REFERENCES `user` (user_id),
  CONSTRAINT chk_rating_scores   CHECK (reliability BETWEEN 1 AND 5 AND effort BETWEEN 1 AND 5
                                        AND quality BETWEEN 1 AND 5 AND collaboration BETWEEN 1 AND 5),
  CONSTRAINT chk_rating_weight   CHECK (weight BETWEEN 0.00 AND 1.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Suggested grade factor per member per milestone. The AI and the server
-- only suggest; final_factor is set by the teacher.
CREATE TABLE fairness_report (
  report_id        INT NOT NULL AUTO_INCREMENT,
  milestone_id     INT NOT NULL,
  user_id          INT NOT NULL,
  effort_score     DECIMAL(5,2) NOT NULL,
  peer_score       DECIMAL(5,2) NOT NULL,
  timeliness_score DECIMAL(5,2) NOT NULL,
  factor           DECIMAL(3,2) NOT NULL,
  final_factor     DECIMAL(3,2) NULL,
  confidence       ENUM('high', 'medium', 'low') NOT NULL,
  teacher_decision ENUM('pending', 'accepted', 'edited', 'ignored') NOT NULL DEFAULT 'pending',
  teacher_note     VARCHAR(500) NULL,      -- required when edited (checked by the server)
  finalized_at     DATETIME NULL,
  PRIMARY KEY (report_id),
  UNIQUE KEY uq_report_member (milestone_id, user_id),
  KEY idx_report_user (user_id),
  CONSTRAINT fk_report_milestone FOREIGN KEY (milestone_id) REFERENCES milestone (milestone_id) ON DELETE CASCADE,
  CONSTRAINT fk_report_user      FOREIGN KEY (user_id)      REFERENCES `user` (user_id),
  CONSTRAINT chk_report_scores   CHECK (effort_score BETWEEN 0 AND 100 AND peer_score BETWEEN 0 AND 100
                                        AND timeliness_score BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Activity rank vs. peer-rating rank. Raised when gap >= project.mismatch_gap.
CREATE TABLE mismatch_case (
  case_id         INT NOT NULL AUTO_INCREMENT,
  milestone_id    INT NOT NULL,
  user_id         INT NOT NULL,
  activity_rank   TINYINT NOT NULL,
  rating_rank     TINYINT NOT NULL,
  gap             TINYINT NOT NULL,
  status          ENUM('open', 'resolved') NOT NULL DEFAULT 'open',
  resolution_note VARCHAR(500) NULL,
  resolved_at     DATETIME NULL,
  PRIMARY KEY (case_id),
  KEY idx_case_milestone (milestone_id),
  KEY idx_case_user (user_id),
  CONSTRAINT fk_case_milestone FOREIGN KEY (milestone_id) REFERENCES milestone (milestone_id) ON DELETE CASCADE,
  CONSTRAINT fk_case_user      FOREIGN KEY (user_id)      REFERENCES `user` (user_id),
  CONSTRAINT chk_case_ranks    CHECK (activity_rank >= 1 AND rating_rank >= 1 AND gap >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A private note from a student to the teacher about their group.
CREATE TABLE concern_note (
  concern_id INT NOT NULL AUTO_INCREMENT,
  group_id   INT NOT NULL,
  sender_id  INT NOT NULL,
  note_text  TEXT NOT NULL,
  status     ENUM('new', 'read', 'resolved') NOT NULL DEFAULT 'new',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (concern_id),
  KEY idx_concern_group_status (group_id, status),
  CONSTRAINT fk_concern_group  FOREIGN KEY (group_id)  REFERENCES project_group (group_id) ON DELETE CASCADE,
  CONSTRAINT fk_concern_sender FOREIGN KEY (sender_id) REFERENCES `user` (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Excuse Shield: a student asks; the class teacher decides.
-- Rule (services): start_date may be at most class.backdate_limit_days
-- before the day it is filed.
CREATE TABLE excuse (
  excuse_id    INT NOT NULL AUTO_INCREMENT,
  group_id     INT NOT NULL,
  user_id      INT NOT NULL,
  reason       VARCHAR(255) NOT NULL,     -- e.g. illness, power outage
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  status       ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  teacher_note VARCHAR(500) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at  DATETIME NULL,
  PRIMARY KEY (excuse_id),
  KEY idx_excuse_group_status (group_id, status),
  KEY idx_excuse_user (user_id),
  CONSTRAINT fk_excuse_group  FOREIGN KEY (group_id) REFERENCES project_group (group_id),
  CONSTRAINT fk_excuse_user   FOREIGN KEY (user_id)  REFERENCES `user` (user_id),
  CONSTRAINT chk_excuse_dates CHECK (end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Early-warning flags. An approved excuse turns matching open flags into
-- 'excused' (linked by excuse_id) instead of deleting them.
-- user_id is NULL for a group-wide flag; share is used by 'imbalance' only.
CREATE TABLE flag (
  flag_id      INT NOT NULL AUTO_INCREMENT,
  group_id     INT NOT NULL,
  user_id      INT NULL,
  excuse_id    INT NULL,
  task_id      INT NULL,
  milestone_id INT NULL,
  flag_type    ENUM('inactive', 'missed_deadline', 'no_claims', 'imbalance', 'low_share') NOT NULL,
  share        DECIMAL(5,2) NULL,
  raised_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status       ENUM('open', 'resolved', 'excused') NOT NULL DEFAULT 'open',
  resolved_at  DATETIME NULL,
  PRIMARY KEY (flag_id),
  KEY idx_flag_user_status (user_id, status, raised_at),
  KEY idx_flag_group (group_id),
  CONSTRAINT fk_flag_group     FOREIGN KEY (group_id)     REFERENCES project_group (group_id),
  CONSTRAINT fk_flag_user      FOREIGN KEY (user_id)      REFERENCES `user` (user_id),
  CONSTRAINT fk_flag_excuse    FOREIGN KEY (excuse_id)    REFERENCES excuse (excuse_id),
  CONSTRAINT fk_flag_task      FOREIGN KEY (task_id)      REFERENCES task (task_id)           ON DELETE SET NULL,
  CONSTRAINT fk_flag_milestone FOREIGN KEY (milestone_id) REFERENCES milestone (milestone_id) ON DELETE SET NULL,
  CONSTRAINT chk_flag_share    CHECK (share IS NULL OR share BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
