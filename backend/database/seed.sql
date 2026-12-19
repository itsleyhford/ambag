-- backend/database/seed.sql
-- Demo data so the app can be shown right after setup. Run AFTER schema.sql.
--
-- Every demo account uses the password: Ambag123!
-- (stored only as a bcrypt hash below, never as plain text)
--
-- Dates are relative to NOW()/CURDATE() so the demo always looks recent.

INSERT INTO `user` (user_id, full_name, email, password_hash, role, status) VALUES
  (1, 'Admin Ambag',     'admin@ambag.test',   '$2b$12$23oLoAasLqMsymYKCz2e7uV/tAAt4tSH9R1rYNkX.S.clMjR9tJj2', 'admin',   'active'),
  (2, 'Ma''am Reyes',    'teacher@ambag.test', '$2b$12$23oLoAasLqMsymYKCz2e7uV/tAAt4tSH9R1rYNkX.S.clMjR9tJj2', 'teacher', 'active'),
  (3, 'Ana Santos',      'ana@ambag.test',     '$2b$12$23oLoAasLqMsymYKCz2e7uV/tAAt4tSH9R1rYNkX.S.clMjR9tJj2', 'student', 'active'),
  (4, 'Ben Cruz',        'ben@ambag.test',     '$2b$12$23oLoAasLqMsymYKCz2e7uV/tAAt4tSH9R1rYNkX.S.clMjR9tJj2', 'student', 'active'),
  (5, 'Carla Villanueva','carla@ambag.test',   '$2b$12$23oLoAasLqMsymYKCz2e7uV/tAAt4tSH9R1rYNkX.S.clMjR9tJj2', 'student', 'active'),
  (6, 'Dan Lim',         'dan@ambag.test',     '$2b$12$23oLoAasLqMsymYKCz2e7uV/tAAt4tSH9R1rYNkX.S.clMjR9tJj2', 'student', 'active'),
  -- A teacher who signed up and is waiting for an admin (admin dashboard demo).
  (7, 'Mr. Garcia',      'garcia@ambag.test',  '$2b$12$23oLoAasLqMsymYKCz2e7uV/tAAt4tSH9R1rYNkX.S.clMjR9tJj2', 'teacher', 'pending');

INSERT INTO `class` (class_id, teacher_id, class_name, class_code, backdate_limit_days) VALUES
  (1, 2, 'BSIT-3A Capstone', 'AMBAG03A', 7);

INSERT INTO enrollment (class_id, user_id) VALUES
  (1, 3), (1, 4), (1, 5), (1, 6);

-- One preset that teachers can start a project from.
-- Templates preload milestones (due N days after the project starts) and
-- suggested tasks with sizes, which are added to each new group.
INSERT INTO project_template (template_id, template_name, milestones_json) VALUES
  (1, 'Capstone', JSON_ARRAY(
     JSON_OBJECT('title', 'Chapter 1-3', 'dueInDays', 21, 'claimInDays', 5, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Write Chapter 1 introduction', 'size', 'medium'),
       JSON_OBJECT('title', 'Gather related literature', 'size', 'large'),
       JSON_OBJECT('title', 'Draft survey questionnaire', 'size', 'small'))),
     JSON_OBJECT('title', 'Prototype', 'dueInDays', 49, 'claimInDays', 28, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Design database ERD', 'size', 'medium'),
       JSON_OBJECT('title', 'Build the main screens', 'size', 'large'),
       JSON_OBJECT('title', 'Test with five users', 'size', 'medium'))),
     JSON_OBJECT('title', 'Final defense', 'dueInDays', 70, 'claimInDays', 56, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Prepare the defense slides', 'size', 'medium'),
       JSON_OBJECT('title', 'Write the user manual', 'size', 'small'))))),
  (2, 'Research paper', JSON_ARRAY(
     JSON_OBJECT('title', 'Proposal', 'dueInDays', 14, 'claimInDays', 3, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Choose and narrow the topic', 'size', 'small'),
       JSON_OBJECT('title', 'Write the research questions', 'size', 'medium'))),
     JSON_OBJECT('title', 'Review of related literature', 'dueInDays', 35, 'claimInDays', 17, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Find and summarize 10 sources', 'size', 'large'),
       JSON_OBJECT('title', 'Write the synthesis', 'size', 'medium'))),
     JSON_OBJECT('title', 'Final paper', 'dueInDays', 56, 'claimInDays', 38, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Gather and analyze data', 'size', 'large'),
       JSON_OBJECT('title', 'Write results and discussion', 'size', 'large'),
       JSON_OBJECT('title', 'Format references (APA)', 'size', 'small'))))),
  (3, 'Presentation', JSON_ARRAY(
     JSON_OBJECT('title', 'Outline', 'dueInDays', 7, 'claimInDays', 2, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Research the topic', 'size', 'medium'),
       JSON_OBJECT('title', 'Write the outline', 'size', 'small'))),
     JSON_OBJECT('title', 'Final presentation', 'dueInDays', 21, 'claimInDays', 9, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Design the slides', 'size', 'large'),
       JSON_OBJECT('title', 'Write the speaker notes', 'size', 'medium'),
       JSON_OBJECT('title', 'Rehearse and time the talk', 'size', 'small'))))),
  (4, 'Coding project', JSON_ARRAY(
     JSON_OBJECT('title', 'Planning', 'dueInDays', 10, 'claimInDays', 3, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Write the requirements', 'size', 'medium'),
       JSON_OBJECT('title', 'Draw the screen wireframes', 'size', 'small'))),
     JSON_OBJECT('title', 'Working build', 'dueInDays', 35, 'claimInDays', 14, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Set up the database', 'size', 'medium'),
       JSON_OBJECT('title', 'Build the backend API', 'size', 'large'),
       JSON_OBJECT('title', 'Build the frontend pages', 'size', 'large'))),
     JSON_OBJECT('title', 'Release', 'dueInDays', 49, 'claimInDays', 38, 'tasks', JSON_ARRAY(
       JSON_OBJECT('title', 'Fix bugs from testing', 'size', 'medium'),
       JSON_OBJECT('title', 'Write the README and demo video', 'size', 'small')))));

-- Default formula: 50/30/20 weights, factor range 0.80-1.10.
INSERT INTO project (project_id, class_id, template_id, title) VALUES
  (1, 1, 1, 'Ambag Capstone');

INSERT INTO team_agreement (agreement_id, project_id, agreement_text) VALUES
  (1, 1, 'We claim tasks fairly, attach proof before marking a task Done, reply in the group chat within a day, and tell the group early if we cannot finish on time.');

INSERT INTO agreement_acceptance (agreement_id, user_id) VALUES
  (1, 3), (1, 4), (1, 5);

INSERT INTO project_group (group_id, project_id, group_name) VALUES
  (1, 1, 'Group 1'),
  (2, 1, 'Group 2');

INSERT INTO group_member (group_id, user_id) VALUES
  (1, 3), (1, 4), (1, 5),
  (2, 6);

INSERT INTO milestone (milestone_id, project_id, title, due_date, claim_deadline) VALUES
  (1, 1, 'Chapter 1-3', TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 14 DAY), '23:59:00'), TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 4 DAY), '23:59:00')),
  (2, 1, 'Prototype',   TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 35 DAY), '23:59:00'), NULL);

-- Group 1 has 7 tasks (2 done, 2 not claimed yet), Group 2 has 1.
-- Done tasks always have a work receipt (business rule).
INSERT INTO task (task_id, milestone_id, group_id, created_by, title, size, points, status, deadline, completed_at) VALUES
  (1, 1, 1, 3, 'Write Chapter 1 introduction', 'medium', 3, 'done',        TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 7 DAY), '23:59:00'),  DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (2, 1, 1, 3, 'Gather related literature',    'large',  5, 'in_progress', TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 10 DAY), '23:59:00'), NULL),
  (3, 1, 1, 4, 'Draft survey questionnaire',   'small',  1, 'done',        TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 5 DAY), '23:59:00'),  DATE_SUB(NOW(), INTERVAL 1 DAY)),
  (4, 1, 1, 3, 'Design database ERD',          'medium', 3, 'todo',        TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 12 DAY), '23:59:00'), NULL),
  (5, 2, 1, 5, 'Prototype login screen',       'large',  5, 'todo',        NULL,                                                         NULL),
  (6, 1, 2, 6, 'Group 2 project outline',      'medium', 3, 'todo',        TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 6 DAY), '23:59:00'),  NULL),
  (7, 1, 1, 4, 'Edit the reference list',      'small',  1, 'todo',        TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 9 DAY), '23:59:00'),  NULL),
  (8, 1, 1, 5, 'Prepare the defense slides',   'medium', 3, 'todo',        TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 13 DAY), '23:59:00'), NULL);

INSERT INTO task_owner (task_id, user_id, owner_type, share_percent, confirmed_at) VALUES
  (1, 3, 'primary',  100, NULL),
  (2, 3, 'primary',  60,  NULL),
  (2, 5, 'co_owner', 40,  NOW()),
  (3, 4, 'primary',  100, NULL),
  (4, 3, 'primary',  100, NULL),
  (5, 5, 'primary',  100, NULL),
  (6, 6, 'primary',  100, NULL);

INSERT INTO task_comment (task_id, user_id, comment_text) VALUES
  (2, 5, 'I will take the local studies, Ana takes the foreign ones.'),
  (2, 3, 'Deal. Let''s merge them on Friday.');

-- Task 4 already has an early draft attached, so it can no longer be deleted.
-- Tasks 1 and 3 are done, so they have receipts.
INSERT INTO work_receipt (receipt_id, task_id, user_id, receipt_type, content) VALUES
  (1, 4, 3, 'link', 'https://example.com/ambag-erd-draft'),
  (2, 1, 3, 'link', 'https://example.com/chapter-1-draft'),
  (3, 3, 4, 'note', 'Survey questionnaire shared in the group drive, 15 questions.');

INSERT INTO activity_event (group_id, user_id, event_type, ref_id, occurred_at, received_at) VALUES
  (1, 3, 'task_created',  1, DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY)),
  (1, 3, 'task_created',  2, DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY)),
  (1, 4, 'task_created',  3, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  (1, 3, 'task_created',  4, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  (1, 5, 'task_created',  5, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  (2, 6, 'task_created',  6, DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY)),
  (1, 4, 'task_created',  7, DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY)),
  (1, 5, 'task_created',  8, DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY)),
  (1, 3, 'receipt_added', 4, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY)),
  (1, 3, 'receipt_added', 1, DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (1, 3, 'task_done',     1, DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (1, 4, 'receipt_added', 3, DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  (1, 4, 'task_done',     3, DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY));

-- Peer ratings for milestone 1 (Chapter 1-3) in group 1. Only the teacher
-- sees these. Carla hasn't rated Ben yet; Ana also rated herself (stored, not scored).
INSERT INTO peer_rating (milestone_id, rater_id, ratee_id, reliability, effort, quality, collaboration, `comment`, is_self) VALUES
  (1, 3, 4, 4, 4, 4, 4, 'Finished the survey early.', 0),
  (1, 3, 5, 3, 3, 4, 3, NULL, 0),
  (1, 3, 3, 5, 5, 5, 5, NULL, 1),
  (1, 4, 3, 5, 5, 5, 4, 'Kept the group on track.', 0),
  (1, 4, 5, 3, 3, 3, 3, NULL, 0),
  (1, 5, 3, 5, 4, 5, 5, NULL, 0);

-- A pending excuse (teacher dashboard "Needs your attention" demo).
INSERT INTO excuse (excuse_id, group_id, user_id, reason, start_date, end_date, status) VALUES
  (1, 1, 3, 'illness', DATE_SUB(CURDATE(), INTERVAL 3 DAY), CURDATE(), 'pending');

-- Early-warning flags for the excuse demo.
-- Ana: 4 open flags in the last 4 days, 1 older open flag, 1 resolved flag.
-- Ben: 1 open flag (must never be touched by Ana's excuse).
INSERT INTO flag (group_id, user_id, task_id, milestone_id, flag_type, raised_at, status, resolved_at) VALUES
  (1, 3, NULL, 1, 'inactive',        DATE_SUB(NOW(), INTERVAL 3 DAY),  'open',     NULL),
  (1, 3, NULL, 1, 'inactive',        DATE_SUB(NOW(), INTERVAL 2 DAY),  'open',     NULL),
  (1, 3, 4,    1, 'missed_deadline', DATE_SUB(NOW(), INTERVAL 1 DAY),  'open',     NULL),
  (1, 3, NULL, 1, 'inactive',        NOW(),                            'open',     NULL),
  (1, 3, NULL, 1, 'no_claims',       DATE_SUB(NOW(), INTERVAL 12 DAY), 'open',     NULL),
  (1, 3, NULL, 1, 'inactive',        DATE_SUB(NOW(), INTERVAL 2 DAY),  'resolved', DATE_SUB(NOW(), INTERVAL 1 DAY)),
  (1, 4, NULL, 1, 'inactive',        DATE_SUB(NOW(), INTERVAL 1 DAY),  'open',     NULL);
