-- Migration: security updates (2025-12-14)
-- Run as DBA against the production database after reviewing.

SET NAMES utf8mb4;

-- add JSON checks and answers/hash columns to submissions
ALTER TABLE exam_submissions
  ADD COLUMN IF NOT EXISTS answers JSON NOT NULL DEFAULT (JSON_ARRAY()),
  ADD COLUMN IF NOT EXISTS submission_hash VARCHAR(128) GENERATED ALWAYS AS (SHA2(CONCAT(CAST(user_id AS CHAR), '|', CAST(exam_id AS CHAR), '|', COALESCE(JSON_UNQUOTE(JSON_EXTRACT(details, '$')), '')), 256)) STORED,
  ADD CONSTRAINT IF NOT EXISTS chk_exam_details_json CHECK (details IS NULL OR JSON_VALID(details)),
  ADD CONSTRAINT IF NOT EXISTS chk_exam_answers_json CHECK (answers IS NOT NULL AND JSON_VALID(answers)),
  ADD CONSTRAINT IF NOT EXISTS chk_exam_counts_nonneg CHECK (correct_count >= 0 AND incorrect_count >= 0 AND score >= 0 AND points >= 0),
  ADD CONSTRAINT IF NOT EXISTS chk_exam_percentage_range CHECK (percentage >= 0 AND percentage <= 100);

ALTER TABLE lesson_submissions
  ADD COLUMN IF NOT EXISTS answers JSON NOT NULL DEFAULT (JSON_ARRAY()),
  ADD COLUMN IF NOT EXISTS submission_hash VARCHAR(128) GENERATED ALWAYS AS (SHA2(CONCAT(CAST(user_id AS CHAR), '|', CAST(lesson_id AS CHAR), '|', COALESCE(JSON_UNQUOTE(JSON_EXTRACT(details, '$')), '')), 256)) STORED,
  ADD CONSTRAINT IF NOT EXISTS chk_lesson_details_json CHECK (details IS NULL OR JSON_VALID(details)),
  ADD CONSTRAINT IF NOT EXISTS chk_lesson_answers_json CHECK (answers IS NOT NULL AND JSON_VALID(answers)),
  ADD CONSTRAINT IF NOT EXISTS chk_lesson_counts_nonneg CHECK (correct_count >= 0 AND incorrect_count >= 0 AND score >= 0 AND points >= 0),
  ADD CONSTRAINT IF NOT EXISTS chk_lesson_percentage_range CHECK (percentage >= 0 AND percentage <= 100);

-- create rule_aggregates if missing
CREATE TABLE IF NOT EXISTS rule_aggregates (
  rule_id INT NOT NULL,
  grade_id INT NULL,
  correct_count BIGINT DEFAULT 0,
  incorrect_count BIGINT DEFAULT 0,
  attempts BIGINT DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (rule_id, grade_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- create view for admin stats
DROP VIEW IF EXISTS v_admin_rule_stats;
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

-- Audit log JSON validation
ALTER TABLE audit_log
  ADD CONSTRAINT IF NOT EXISTS chk_audit_old_data_json CHECK (old_data IS NULL OR JSON_VALID(old_data)),
  ADD CONSTRAINT IF NOT EXISTS chk_audit_new_data_json CHECK (new_data IS NULL OR JSON_VALID(new_data));

-- Make submissions immutable (create triggers if not exists) - admin.sql contains robust versions; run it if not already applied.

-- NOTE: Review existing data and carefully validate before enabling strict constraints in production.
