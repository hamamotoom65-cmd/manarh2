-- Admin helpers: triggers and stored procedures for auditing and versioning
-- Note: the application should set @current_user = <user_id> before running admin operations to capture actor

DELIMITER $$

-- Procedure to add a content version
CREATE PROCEDURE add_content_version(IN p_type VARCHAR(50), IN p_content_id BIGINT, IN p_data JSON, IN p_user BIGINT)
BEGIN
  DECLARE maxv INT;
  SELECT IFNULL(MAX(version_number),0) INTO maxv FROM content_versions WHERE content_type = p_type AND content_id = p_content_id;
  INSERT INTO content_versions (content_type, content_id, version_number, data, created_by) VALUES (p_type, p_content_id, maxv + 1, p_data, p_user);
END$$

-- Simple setter for session current user to avoid direct SET usage
CREATE PROCEDURE set_current_user(IN p_user BIGINT)
BEGIN
  SET @current_user = p_user;
END$$

-- Procedure to process details JSON and update rule_aggregates (used by submission triggers)
CREATE PROCEDURE process_submission_for_rule_aggregates(IN p_type VARCHAR(50), IN p_details JSON, IN p_user BIGINT, IN p_target_id BIGINT)
BEGIN
  -- Expected details JSON: array of objects [{question_id:..., rule_id:..., correct: true|false, grade_id: ...}, ...]
  IF p_details IS NULL THEN
    LEAVE proc_end;
  END IF;

  INSERT INTO rule_aggregates (rule_id, grade_id, correct_count, incorrect_count, attempts)
    SELECT r.rule_id, r.grade_id,
           SUM(IF(r.correct=1,1,0)) AS correct_count,
           SUM(IF(r.correct=0,1,0)) AS incorrect_count,
           COUNT(*) AS attempts
    FROM (
      SELECT jt.rule_id, jt.correct, jt.grade_id
      FROM JSON_TABLE(p_details, '$[*]'
        COLUMNS (
          rule_id INT PATH '$.rule_id',
          correct TINYINT PATH '$.correct',
          grade_id INT PATH '$.grade_id'
        )
      ) AS jt
    ) AS r
    GROUP BY r.rule_id, r.grade_id
  ON DUPLICATE KEY UPDATE
    correct_count = correct_count + VALUES(correct_count),
    incorrect_count = incorrect_count + VALUES(incorrect_count),
    attempts = attempts + VALUES(attempts),
    updated_at = CURRENT_TIMESTAMP;
  proc_end: BEGIN END;
END$$

-- Trigger templates: we create triggers for insert/update/delete on content tables
-- Exams
CREATE TRIGGER trg_exams_insert AFTER INSERT ON exams
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, new_data) VALUES (COALESCE(@current_user,0), 'INSERT', 'exams', NEW.id, JSON_OBJECT('id', NEW.id, 'title', NEW.title, 'subject', NEW.subject));
  CALL add_content_version('exam', NEW.id, JSON_OBJECT('id', NEW.id, 'title', NEW.title, 'subject', NEW.subject), @current_user);
END$$

CREATE TRIGGER trg_exams_update AFTER UPDATE ON exams
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data, new_data) VALUES (COALESCE(@current_user,0), 'UPDATE', 'exams', NEW.id, JSON_OBJECT('id', OLD.id, 'title', OLD.title, 'subject', OLD.subject), JSON_OBJECT('id', NEW.id, 'title', NEW.title, 'subject', NEW.subject));
  CALL add_content_version('exam', NEW.id, JSON_OBJECT('id', NEW.id, 'title', NEW.title, 'subject', NEW.subject), @current_user);
END$$

CREATE TRIGGER trg_exams_delete AFTER DELETE ON exams
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data) VALUES (@current_user, 'DELETE', 'exams', OLD.id, JSON_OBJECT('id', OLD.id, 'title', OLD.title, 'subject', OLD.subject));
END$$

-- Lessons
CREATE TRIGGER trg_lessons_insert AFTER INSERT ON lessons
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, new_data) VALUES (@current_user, 'INSERT', 'lessons', NEW.id, JSON_OBJECT('id', NEW.id, 'title', NEW.title));
  CALL add_content_version('lesson', NEW.id, JSON_OBJECT('id', NEW.id, 'title', NEW.title), @current_user);
END$$

CREATE TRIGGER trg_lessons_update AFTER UPDATE ON lessons
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data, new_data) VALUES (@current_user, 'UPDATE', 'lessons', NEW.id, JSON_OBJECT('id', OLD.id, 'title', OLD.title), JSON_OBJECT('id', NEW.id, 'title', NEW.title));
  CALL add_content_version('lesson', NEW.id, JSON_OBJECT('id', NEW.id, 'title', NEW.title), @current_user);
END$$

CREATE TRIGGER trg_lessons_delete AFTER DELETE ON lessons
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data) VALUES (@current_user, 'DELETE', 'lessons', OLD.id, JSON_OBJECT('id', OLD.id, 'title', OLD.title));
END$$

-- When an exam submission is inserted, log activity and update aggregates
CREATE TRIGGER trg_exam_submission_insert AFTER INSERT ON exam_submissions
FOR EACH ROW
BEGIN
  -- log activity
  INSERT INTO user_activity (user_id, action, target_type, target_id, details, points)
    VALUES (NEW.user_id, 'exam_submission', 'exam', NEW.exam_id, JSON_OBJECT('correct', NEW.correct_count, 'incorrect', NEW.incorrect_count, 'score', NEW.score, 'percentage', NEW.percentage), NEW.points);

  -- upsert user aggregates
  INSERT INTO user_aggregates (user_id, total_correct, total_incorrect, total_points, exams_taken, last_activity_at)
    VALUES (NEW.user_id, NEW.correct_count, NEW.incorrect_count, NEW.points, 1, NEW.created_at)
    ON DUPLICATE KEY UPDATE
      total_correct = total_correct + NEW.correct_count,
      total_incorrect = total_incorrect + NEW.incorrect_count,
      total_points = total_points + NEW.points,
      exams_taken = exams_taken + 1,
      last_activity_at = NEW.created_at;

  -- update global aggregates (increment total exams submitted)
  INSERT INTO global_aggregates (`key`, `value`) VALUES ('exams_submitted', JSON_OBJECT('count', 1))
    ON DUPLICATE KEY UPDATE value = JSON_SET(value, '$.count', JSON_EXTRACT(value, '$.count') + 1), updated_at = CURRENT_TIMESTAMP;
  -- update per-rule aggregates based on 'details' JSON if present
  CALL process_submission_for_rule_aggregates('exam', NEW.details, NEW.user_id, NEW.exam_id);
END$$

-- When a lesson submission is inserted, log activity and update aggregates
CREATE TRIGGER trg_lesson_submission_insert AFTER INSERT ON lesson_submissions
FOR EACH ROW
BEGIN
  INSERT INTO user_activity (user_id, action, target_type, target_id, details, points)
    VALUES (NEW.user_id, 'lesson_submission', 'lesson', NEW.lesson_id, JSON_OBJECT('correct', NEW.correct_count, 'incorrect', NEW.incorrect_count, 'score', NEW.score, 'percentage', NEW.percentage), NEW.points);

  INSERT INTO user_aggregates (user_id, total_correct, total_incorrect, total_points, lessons_taken, last_activity_at)
    VALUES (NEW.user_id, NEW.correct_count, NEW.incorrect_count, NEW.points, 1, NEW.created_at)
    ON DUPLICATE KEY UPDATE
      total_correct = total_correct + NEW.correct_count,
      total_incorrect = total_incorrect + NEW.incorrect_count,
      total_points = total_points + NEW.points,
      lessons_taken = COALESCE(lessons_taken,0) + 1,
      last_activity_at = NEW.created_at;

  INSERT INTO global_aggregates (`key`, `value`) VALUES ('lessons_submitted', JSON_OBJECT('count', 1))
    ON DUPLICATE KEY UPDATE value = JSON_SET(value, '$.count', JSON_EXTRACT(value, '$.count') + 1), updated_at = CURRENT_TIMESTAMP;
  -- update per-rule aggregates based on 'details' JSON if present
  CALL process_submission_for_rule_aggregates('lesson', NEW.details, NEW.user_id, NEW.lesson_id);
END$$

-- Prevent accidental or malicious updates to submissions (immutable after insert)
CREATE TRIGGER trg_exam_submissions_prevent_update BEFORE UPDATE ON exam_submissions
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Exam submissions are immutable; use admin procedures to modify records.';
END$$

CREATE TRIGGER trg_lesson_submissions_prevent_update BEFORE UPDATE ON lesson_submissions
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Lesson submissions are immutable; use admin procedures to modify records.';
END$$



-- Grammar rules (insert/update/delete)
CREATE TRIGGER trg_grammar_insert AFTER INSERT ON grammar_rules
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, new_data) VALUES (@current_user, 'INSERT', 'grammar_rules', NEW.id, JSON_OBJECT('id', NEW.id, 'name', NEW.name));
  CALL add_content_version('grammar', NEW.id, JSON_OBJECT('id', NEW.id, 'name', NEW.name), @current_user);
END$$

CREATE TRIGGER trg_grammar_update AFTER UPDATE ON grammar_rules
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data, new_data) VALUES (@current_user, 'UPDATE', 'grammar_rules', NEW.id, JSON_OBJECT('id', OLD.id, 'name', OLD.name), JSON_OBJECT('id', NEW.id, 'name', NEW.name));
  CALL add_content_version('grammar', NEW.id, JSON_OBJECT('id', NEW.id, 'name', NEW.name), @current_user);
END$$

CREATE TRIGGER trg_grammar_delete AFTER DELETE ON grammar_rules
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data) VALUES (@current_user, 'DELETE', 'grammar_rules', OLD.id, JSON_OBJECT('id', OLD.id, 'name', OLD.name));
END$$

-- Users (audit important changes)
CREATE TRIGGER trg_users_update AFTER UPDATE ON users
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data, new_data) VALUES (@current_user, 'UPDATE', 'users', NEW.id, JSON_OBJECT('id', OLD.id, 'username', OLD.username), JSON_OBJECT('id', NEW.id, 'username', NEW.username));
END$$

CREATE TRIGGER trg_users_delete AFTER DELETE ON users
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data) VALUES (@current_user, 'DELETE', 'users', OLD.id, JSON_OBJECT('id', OLD.id, 'username', OLD.username, 'email', OLD.email));
END$$

-- Role permissions audit
CREATE TRIGGER trg_role_permissions_insert AFTER INSERT ON role_permissions
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, new_data) VALUES (@current_user, 'INSERT', 'role_permissions', NULL, JSON_OBJECT('role_id', NEW.role_id, 'permission_id', NEW.permission_id));
END$$

CREATE TRIGGER trg_role_permissions_delete AFTER DELETE ON role_permissions
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, action, table_name, row_id, old_data) VALUES (@current_user, 'DELETE', 'role_permissions', NULL, JSON_OBJECT('role_id', OLD.role_id, 'permission_id', OLD.permission_id));
END$$

DELIMITER ;

-- Example stored proc to revert content to a previous version
DELIMITER $$
CREATE PROCEDURE revert_content_version(IN p_type VARCHAR(50), IN p_content_id BIGINT, IN p_version INT)
BEGIN
  DECLARE vdata JSON;
  SELECT data INTO vdata FROM content_versions WHERE content_type = p_type AND content_id = p_content_id AND version_number = p_version LIMIT 1;
  IF vdata IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Version not found';
  END IF;
  IF p_type = 'lesson' THEN
    UPDATE lessons SET title = JSON_UNQUOTE(JSON_EXTRACT(vdata, '$.title')), description = JSON_UNQUOTE(JSON_EXTRACT(vdata, '$.description')) WHERE id = p_content_id;
  ELSEIF p_type = 'exam' THEN
    UPDATE exams SET title = JSON_UNQUOTE(JSON_EXTRACT(vdata, '$.title')), subject = JSON_UNQUOTE(JSON_EXTRACT(vdata, '$.subject')) WHERE id = p_content_id;
  END IF;
END$$
DELIMITER ;
