-- MySQL schema for the educational app
-- UTF8/Unicode settings
SET NAMES utf8mb4;

-- Drop existing tables if any (safe for imports)
DROP TABLE IF EXISTS content_media;
DROP TABLE IF EXISTS content_tags;
DROP TABLE IF EXISTS question_options;
DROP TABLE IF EXISTS exam_questions;
DROP TABLE IF EXISTS lesson_questions;
DROP TABLE IF EXISTS exam_submissions;
DROP TABLE IF EXISTS lesson_submissions;
DROP TABLE IF EXISTS user_activity;
DROP TABLE IF EXISTS content_versions;
DROP TABLE IF EXISTS audit_log;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS tags;
DROP TABLE IF EXISTS media;
DROP TABLE IF EXISTS user_aggregates;
DROP TABLE IF EXISTS global_aggregates;
DROP TABLE IF EXISTS user_stats;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS lessons;
DROP TABLE IF EXISTS exams;
DROP TABLE IF EXISTS grammar_rules;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS grades;
DROP TABLE IF EXISTS settings;

-- Roles table for flexible role management
CREATE TABLE roles (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Grades / Classes table to separate content per class/grade
CREATE TABLE grades (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  code VARCHAR(50) NULL,
  description TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_grades_code UNIQUE (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Users table
CREATE TABLE users (
  id BIGINT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  grade VARCHAR(100),
  password VARCHAR(255),
  password_algo VARCHAR(50) DEFAULT 'bcrypt',
  email VARCHAR(255) NULL UNIQUE,
  is_verified TINYINT(1) DEFAULT 0,
  verification_token VARCHAR(255) NULL,
  verification_sent_at DATETIME NULL,
  last_login DATETIME NULL,
  role VARCHAR(50) DEFAULT 'student',
  join_date DATETIME,
  stats JSON NULL,
  role_id INT NULL,
  grade_id INT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL,
  CONSTRAINT fk_users_grade FOREIGN KEY (grade_id) REFERENCES grades(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Grammar rules reference
CREATE TABLE grammar_rules (
  id INT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Exams and their questions
CREATE TABLE exams (
  id INT PRIMARY KEY,
  title VARCHAR(255),
  subject VARCHAR(255),
  date DATE,
  duration VARCHAR(100),
  grade_id INT NULL,
  lesson_id INT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT fk_exams_grade FOREIGN KEY (grade_id) REFERENCES grades(id) ON DELETE SET NULL,
  CONSTRAINT fk_exams_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE exam_questions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  exam_id INT NOT NULL,
  q_index INT NOT NULL,
  type VARCHAR(50) NOT NULL,
  question TEXT NOT NULL,
  options JSON NULL,
  answer JSON NULL,
  rule_id INT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE RESTRICT,
  FOREIGN KEY (rule_id) REFERENCES grammar_rules(id) ON DELETE SET NULL,
  CONSTRAINT chk_exam_q_index CHECK (q_index >= 0),
  CONSTRAINT chk_exam_options_json CHECK (options IS NULL OR JSON_VALID(options)),
  CONSTRAINT chk_exam_answer_json CHECK (answer IS NULL OR JSON_VALID(answer)),
  CONSTRAINT chk_exam_type CHECK (type IN ('multiple-choice','short','true-false'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lessons and lesson questions
CREATE TABLE lessons (
  id INT PRIMARY KEY,
  title VARCHAR(255),
  subject VARCHAR(255),
  level VARCHAR(100),
  duration VARCHAR(100),
  teacher VARCHAR(255),
  video_id VARCHAR(100),
  description TEXT,
  grade_id INT NULL,
  rule_id INT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT fk_lessons_grade FOREIGN KEY (grade_id) REFERENCES grades(id) ON DELETE SET NULL,
  CONSTRAINT fk_lessons_rule FOREIGN KEY (rule_id) REFERENCES grammar_rules(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lesson_questions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  lesson_id INT NOT NULL,
  q_index INT NOT NULL,
  q TEXT NOT NULL,
  options JSON NULL,
  answer JSON NULL,
  rule_id INT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE RESTRICT,
  FOREIGN KEY (rule_id) REFERENCES grammar_rules(id) ON DELETE SET NULL,
  CONSTRAINT chk_lesson_q_index CHECK (q_index >= 0),
  CONSTRAINT chk_lesson_options_json CHECK (options IS NULL OR JSON_VALID(options)),
  CONSTRAINT chk_lesson_answer_json CHECK (answer IS NULL OR JSON_VALID(answer))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional per-user stats table
CREATE TABLE user_stats (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  stats JSON,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Enforce users constraints: allowed roles, valid stats JSON, and basic email format
ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('student','teacher','admin'));
ALTER TABLE users ADD CONSTRAINT chk_users_stats_json CHECK (stats IS NULL OR JSON_VALID(stats));
ALTER TABLE users ADD CONSTRAINT chk_users_email_format CHECK (email IS NULL OR email = '' OR email REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$');

-- Media table to store external resources (videos, images)
CREATE TABLE media (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  type VARCHAR(50) NOT NULL,
  url VARCHAR(1024) NOT NULL,
  metadata JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tags and content_tags for categorization and flexibility
CREATE TABLE tags (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL UNIQUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE content_tags (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  content_type VARCHAR(50) NOT NULL,
  content_id BIGINT NOT NULL,
  tag_id INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Content <-> Media mapping
CREATE TABLE content_media (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  content_type VARCHAR(50) NOT NULL,
  content_id BIGINT NOT NULL,
  media_id BIGINT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Question options as separate rows for easy extension
CREATE TABLE question_options (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  question_type VARCHAR(50) NOT NULL,
  question_ref BIGINT NOT NULL,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_qopt_type CHECK (question_type IN ('lesson','exam')),
  CONSTRAINT chk_qopt_text CHECK (CHAR_LENGTH(option_text) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Permissions and admin tools
CREATE TABLE permissions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL UNIQUE,
  description TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE role_permissions (
  role_id INT NOT NULL,
  permission_id INT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit log to store all changes (admin actions can set @current_user id before queries)
CREATE TABLE audit_log (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NULL,
  action VARCHAR(20) NOT NULL,
  table_name VARCHAR(255) NOT NULL,
  row_id BIGINT NULL,
  old_data JSON NULL,
  new_data JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_audit_old_data_json CHECK (old_data IS NULL OR JSON_VALID(old_data)),
  CONSTRAINT chk_audit_new_data_json CHECK (new_data IS NULL OR JSON_VALID(new_data))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Content versions for rollback/history
CREATE TABLE content_versions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  content_type VARCHAR(50) NOT NULL,
  content_id BIGINT NOT NULL,
  version_number INT NOT NULL,
  data JSON NOT NULL,
  created_by BIGINT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Application settings table
CREATE TABLE settings (
  `key` VARCHAR(150) PRIMARY KEY,
  `value` JSON NULL,
  description TEXT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Submissions and activity tracking
CREATE TABLE exam_submissions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  exam_id INT NOT NULL,
  correct_count INT DEFAULT 0,
  incorrect_count INT DEFAULT 0,
  score INT DEFAULT 0,
  percentage INT DEFAULT 0,
  passed BOOLEAN DEFAULT FALSE,
  points INT DEFAULT 0,
  details JSON NULL,
  answers JSON NOT NULL,
  submission_hash VARCHAR(128) GENERATED ALWAYS AS (SHA2(CONCAT(CAST(user_id AS CHAR), '|', CAST(exam_id AS CHAR), '|', COALESCE(JSON_UNQUOTE(JSON_EXTRACT(details, '$')), '')), 256)) STORED,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE SET NULL,
  CONSTRAINT chk_exam_details_len CHECK (details IS NULL OR JSON_LENGTH(details) <= 1000),
  CONSTRAINT chk_exam_details_json CHECK (details IS NULL OR JSON_VALID(details)),
  CONSTRAINT chk_exam_answers_json CHECK (answers IS NOT NULL AND JSON_VALID(answers)),
  CONSTRAINT chk_exam_counts_nonneg CHECK (correct_count >= 0 AND incorrect_count >= 0 AND score >= 0 AND points >= 0),
  CONSTRAINT chk_exam_percentage_range CHECK (percentage >= 0 AND percentage <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lesson_submissions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  lesson_id INT NOT NULL,
  correct_count INT DEFAULT 0,
  incorrect_count INT DEFAULT 0,
  score INT DEFAULT 0,
  percentage INT DEFAULT 0,
  passed BOOLEAN DEFAULT FALSE,
  points INT DEFAULT 0,
  details JSON NULL,
  answers JSON NOT NULL,
  submission_hash VARCHAR(128) GENERATED ALWAYS AS (SHA2(CONCAT(CAST(user_id AS CHAR), '|', CAST(lesson_id AS CHAR), '|', COALESCE(JSON_UNQUOTE(JSON_EXTRACT(details, '$')), '')), 256)) STORED,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL,
  CONSTRAINT chk_lesson_details_len CHECK (details IS NULL OR JSON_LENGTH(details) <= 1000),
  CONSTRAINT chk_lesson_details_json CHECK (details IS NULL OR JSON_VALID(details)),
  CONSTRAINT chk_lesson_answers_json CHECK (answers IS NOT NULL AND JSON_VALID(answers)),
  CONSTRAINT chk_lesson_counts_nonneg CHECK (correct_count >= 0 AND incorrect_count >= 0 AND score >= 0 AND points >= 0),
  CONSTRAINT chk_lesson_percentage_range CHECK (percentage >= 0 AND percentage <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE lesson_submissions ADD CONSTRAINT chk_lesson_details_len CHECK (JSON_LENGTH(details) <= 1000);

CREATE TABLE user_activity (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(100) NULL,
  target_id BIGINT NULL,
  details JSON NULL,
  points INT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Aggregated stats per user for quick admin queries
CREATE TABLE user_aggregates (
  user_id BIGINT PRIMARY KEY,
  total_correct INT DEFAULT 0,
  total_incorrect INT DEFAULT 0,
  total_points INT DEFAULT 0,
  exams_taken INT DEFAULT 0,
  lessons_taken INT DEFAULT 0,
  last_activity_at DATETIME NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Global aggregates (single-row keyed table)
CREATE TABLE global_aggregates (
  `key` VARCHAR(100) PRIMARY KEY,
  `value` JSON,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Aggregated statistics per grammar rule (optionally scoped to a grade)
CREATE TABLE rule_aggregates (
  rule_id INT NOT NULL,
  grade_id INT NULL,
  correct_count BIGINT DEFAULT 0,
  incorrect_count BIGINT DEFAULT 0,
  attempts BIGINT DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (rule_id, grade_id),
  FOREIGN KEY (rule_id) REFERENCES grammar_rules(id) ON DELETE CASCADE,
  FOREIGN KEY (grade_id) REFERENCES grades(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_activity_user ON user_activity(user_id);
CREATE INDEX idx_exam_sub_user ON exam_submissions(user_id);
CREATE INDEX idx_lesson_sub_user ON lesson_submissions(user_id);
CREATE INDEX idx_user_username ON users(username);
CREATE INDEX idx_users_grade ON users(grade_id);
CREATE INDEX idx_exam_id ON exam_questions(exam_id);
CREATE INDEX idx_exams_grade ON exams(grade_id);
CREATE INDEX idx_lesson_id ON lesson_questions(lesson_id);
CREATE INDEX idx_lessons_grade ON lessons(grade_id);

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Indexes
CREATE INDEX idx_user_username ON users(username);
CREATE INDEX idx_users_grade ON users(grade_id);
CREATE INDEX idx_exam_id ON exam_questions(exam_id);
CREATE INDEX idx_exams_grade ON exams(grade_id);
CREATE INDEX idx_lesson_id ON lesson_questions(lesson_id);
CREATE INDEX idx_lessons_grade ON lessons(grade_id);

-- Admin view: per-rule per-grade aggregated stats (for admin UI queries)
CREATE VIEW v_admin_rule_stats AS
SELECT ra.rule_id,
       gr.name AS rule_name,
       ra.grade_id,
       g.name AS grade_name,
       ra.correct_count,
       ra.incorrect_count,
       ra.attempts,
       CASE WHEN ra.attempts > 0 THEN ROUND(ra.correct_count / ra.attempts * 100, 2) ELSE 0 END AS pct_correct
FROM rule_aggregates ra
JOIN grammar_rules gr ON gr.id = ra.rule_id
LEFT JOIN grades g ON g.id = ra.grade_id;
