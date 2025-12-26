-- Seed data for MySQL (inserts default users, grammar rules, exams and lessons)
SET NAMES utf8mb4;

-- Default users (passwords base64 to match front-end SimpleCrypto)
INSERT INTO users (id, username, grade, password, email, is_verified, role, join_date)
VALUES
  (1, 'admin', 'الصف العاشر', 'YWRtaW4xMjM=', 'admin@example.com', 1, 'admin', '2023-01-01 00:00:00'),
  (2, 'teacher', 'الصف العاشر', 'dGVhY2hlcjEyMw==', 'teacher@example.com', 1, 'teacher', '2023-01-01 00:00:00'),
  (3, 'student', 'الصف السابع', 'c3R1ZGVudDEyMw==', 'student@example.com', 0, 'student', '2023-01-01 00:00:00');

-- Grades / classes
INSERT INTO grades (name, code, description) VALUES
  ('الصف السابع', 'G7', 'الصف السابع'),
  ('الصف الثامن', 'G8', 'الصف الثامن'),
  ('الصف التاسع', 'G9', 'الصف التاسع'),
  ('الصف العاشر', 'G10', 'الصف العاشر');

-- Link users to grades by name
UPDATE users u JOIN grades g ON g.name = u.grade SET u.grade_id = g.id;

-- Grammar rules
INSERT INTO grammar_rules (id, name) VALUES
(1,'المضارع البسيط'),(2,'المضارع المستمر'),(3,'الماضي البسيط'),(4,'الماضي المستمر'),(5,'أدوات التعريف'),(6,'الصفات والظروف'),(7,'ضمائر الملكية'),(8,'أزمنة المضارع التام'),(9,'الجمل الشرطية'),(10,'المبني للمجهول');

-- Roles
INSERT INTO roles (name, description) VALUES
('student', 'Student role'),
('teacher', 'Teacher role'),
('admin', 'Admin role');

-- Permissions
INSERT INTO permissions (name, description) VALUES
('manage_users','Create/update/delete users'),
('manage_content','Create/update/delete lessons and exams'),
('view_stats','View user stats and aggregates'),
('manage_roles','Create/update roles and permissions'),
('manage_settings','Change application settings');

-- Grant all permissions to admin role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.name IN ('manage_users','manage_content','view_stats','manage_roles','manage_settings') WHERE r.name = 'admin';

-- Ensure admin user has role_id linked
UPDATE users u JOIN roles r ON r.name = 'admin' SET u.role_id = r.id WHERE u.username = 'admin';

-- Example exams (only metadata here; questions inserted separately)
INSERT INTO exams (id, title, subject, date, duration) VALUES
(1,'الدرس الأول انجليزي - أنماط الحياة','اللغة الإنجليزية','2023-10-15','30 دقيقة'),
(2,'الدرس الثاني انجليزي - الأبطال','اللغة الإنجليزية','2023-10-22','45 دقيقة');

-- Exam 1 questions
INSERT INTO exam_questions (exam_id, q_index, type, question, options, answer, rule_id) VALUES
(1,1,'multiple-choice','Look at the pictures. Are the lifestyles of these people similar to yours?',JSON_ARRAY('Yes','No'),JSON_QUOTE('Yes'),1),
(1,2,'multiple-choice','Listen to the dialogue. Where do the children live?',JSON_ARRAY('Village','City','Desert','Mountain'),JSON_QUOTE('Village'),2),
(1,3,'multiple-choice','Why is it difficult to be a member of the Nyangatom tribe?',JSON_ARRAY('Because of their work','Because of their clothes','Because they travel a lot','Because of school'),JSON_QUOTE('Because of their work'),3),
(1,4,'multiple-choice','Complete: ''She _____ (cook) lunch right now.''',JSON_ARRAY('cooks','is cooking','cook','cooking'),JSON_QUOTE('is cooking'),4),
(1,5,'multiple-choice','What does ''cattle'' mean?',JSON_ARRAY('Animals raised for food','Type of house','Traditional clothes','A plant'),JSON_QUOTE('Animals raised for food'),5),
(1,6,'true-false','''Children in the desert work hard every day.'' Fact or Opinion?',JSON_ARRAY('Fact','Opinion'),JSON_QUOTE('Fact'),6),
(1,7,'multiple-choice','Do you think explorers have an easy life?',JSON_ARRAY('Yes','No'),JSON_QUOTE('No'),7),
(1,8,'multiple-choice','Complete: ''They _____ (go) to school every morning.''',JSON_ARRAY('goes','go','going','gone'),JSON_QUOTE('go'),8),
(1,9,'multiple-choice','Complete the sentence: ''My favourite cultural activity is _____.''',JSON_ARRAY('Painting','Reading','Cooking','Dancing'),JSON_QUOTE('Painting'),9),
(1,10,'multiple-choice','Find the word: ''Animals that live on farms''',JSON_ARRAY('Cattle','Fish','Birds','Dogs'),JSON_QUOTE('Cattle'),10);

-- Exam 2 questions
INSERT INTO exam_questions (exam_id, q_index, type, question, options, answer, rule_id) VALUES
(2,1,'matching','Match the heroes to their categories:', JSON_ARRAY('Sports/Film stars','People who overcame challenges','Story heroes'), JSON_ARRAY('Sports/Film stars','People who overcame challenges','Story heroes'), 1),
(2,2,'multiple-answer','Which adjectives describe the hero?', JSON_ARRAY('Brave','Honest','Lazy','Focused'), JSON_ARRAY('Brave','Honest','Focused'), 2),
(2,3,'true-false','Rufaida''s work was the same during war and peace.', JSON_ARRAY('True','False'), JSON_QUOTE('False'), 3),
(2,4,'multiple-choice','Complete: ''While Raed _____ (walk) to work, he _____ (find) a wallet full of money.''', JSON_ARRAY('walked / finds','was walking / found','walks / found','was walking / find'), JSON_QUOTE('was walking / found'), 4),
(2,5,'multiple-choice','In what ways was Rufaida brave?', JSON_ARRAY('She helped people during wars','She ignored people in need','She stayed at home','She only wrote letters'), JSON_QUOTE('She helped people during wars'), 5),
(2,6,'multiple-answer','Sequence the events:', JSON_ARRAY('First, the child ran','Next, the hero rescued him','Then, everyone clapped','Finally, they went home'), JSON_ARRAY('Next, the hero rescued him','Finally, they went home'), 6),
(2,7,'multiple-choice','Write a story about a hero you know. Which tense should you use?', JSON_ARRAY('Present Simple','Past Simple and Past Continuous','Future Simple','Present Continuous'), JSON_QUOTE('Past Simple and Past Continuous'), 7),
(2,8,'multiple-choice','What makes someone a good example to others?', JSON_ARRAY('Being selfish','Helping others','Ignoring problems','Being lazy'), JSON_QUOTE('Helping others'), 8),
(2,9,'multiple-choice','What does ''to grab'' mean?', JSON_ARRAY('To take quickly','To run slowly','To read carefully','To give politely'), JSON_QUOTE('To take quickly'), 9),
(2,10,'multiple-choice','Name your classroom after a hero. What is the goal?', JSON_ARRAY('To decorate the walls','To honor heroes','To make homework','To clean the floor'), JSON_QUOTE('To honor heroes'), 10);

-- Lesson examples
INSERT INTO lessons (id, title, subject, level, duration, teacher, video_id, description) VALUES
(1,'تعلم اللغة الإنجليزية - المستوى الأول','اللغة الإنجليزية','المبتدئ','45 دقيقة','أ. أحمد محمد','U2hoVpSYo9Y','تعلم أساسيات اللغة الإنجليزية والمفردات الأساسية للمبتدئين'),
(2,'تعلم اللغة الإنجليزية - المستوى الثاني','اللغة الإنجليزية','المتوسط','50 دقيقة','أ. سارة عبدالله','5w-7NBnxfiY','تعلم العبارات الشائعة والمحادثات اليومية');

-- Assign grades to the seeded exams and lessons
UPDATE exams SET grade_id = (SELECT id FROM grades WHERE name = 'الصف السابع') WHERE id = 1;
UPDATE exams SET grade_id = (SELECT id FROM grades WHERE name = 'الصف العاشر') WHERE id = 2;
UPDATE lessons SET grade_id = (SELECT id FROM grades WHERE name = 'الصف السابع') WHERE id = 1;
UPDATE lessons SET grade_id = (SELECT id FROM grades WHERE name = 'الصف الثامن') WHERE id = 2;

-- Lesson 1 questions
INSERT INTO lesson_questions (lesson_id, q_index, q, options, answer, rule_id) VALUES
(1,1,'Which is correct?', JSON_ARRAY('She go to the library every day','She goes to the library every day','She going to the library every day','She gone to the library every day'), JSON_QUOTE('She goes to the library every day'), 1),
(1,2,'I usually eat breakfast at 7 o’clock.', JSON_ARRAY('True','False'), JSON_QUOTE('True'), 2),
(1,3,'Choose the correct question for the answer "I play football after school":', JSON_ARRAY('Do you plays football after school?','Do you play football after school?','Does you play football after school?','You play football after school?'), JSON_QUOTE('Do you play football after school?'), 3),
(1,4,'Which word means "a lot of fun"?', JSON_ARRAY('Boring','Entertainment','Difficult','Serious'), JSON_QUOTE('Entertainment'), 4),
(2,1,'Look at the pictures. Are the lifestyles of these people similar to yours?', JSON_ARRAY('Yes','No'), JSON_QUOTE('Yes'), 1),
(2,2,'Listen to the dialogue. Where do the children live?', JSON_ARRAY('Village','City','Desert','Mountain'),JSON_QUOTE('Village'), 2),
(2,3,'Why is it difficult to be a member of the Nyangatom tribe?', JSON_ARRAY('Because of their work','Because of their clothes','Because they travel a lot','Because of school'), JSON_QUOTE('Because of their work'), 3);

-- Initialize empty user_stats for default users
INSERT INTO user_stats (user_id, stats) VALUES
(1, JSON_OBJECT('total', JSON_OBJECT('correct',0,'incorrect',0), 'grammarRules', JSON_ARRAY())),
(2, JSON_OBJECT('total', JSON_OBJECT('correct',0,'incorrect',0), 'grammarRules', JSON_ARRAY())),
(3, JSON_OBJECT('total', JSON_OBJECT('correct',0,'incorrect',0), 'grammarRules', JSON_ARRAY()));

-- Initialize global aggregates
INSERT INTO global_aggregates (`key`, `value`) VALUES
('exams_submitted', JSON_OBJECT('count', 0)),
('lessons_submitted', JSON_OBJECT('count', 0));

-- Initialize empty user_aggregates rows for default users
INSERT INTO user_aggregates (user_id, total_correct, total_incorrect, total_points, exams_taken, lessons_taken, last_activity_at)
VALUES
(1,0,0,0,0,0,NULL),
(2,0,0,0,0,0,NULL),
(3,0,0,0,0,0,NULL);

-- Media for lessons (YouTube)
INSERT INTO media (type, url, metadata) VALUES
('youtube', 'https://www.youtube.com/watch?v=U2hoVpSYo9Y', JSON_OBJECT('videoId','U2hoVpSYo9Y')),
('youtube', 'https://www.youtube.com/watch?v=5w-7NBnxfiY', JSON_OBJECT('videoId','5w-7NBnxfiY'));

-- map media to lessons
INSERT INTO content_media (content_type, content_id, media_id) VALUES
('lesson', 1, 1),
('lesson', 2, 2);

-- Populate question_options for exam 1
INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES
( 'multiple-choice', 1, 'Yes', 1 ),
( 'multiple-choice', 1, 'No', 0 ),
( 'multiple-choice', 2, 'Village', 1 ),
( 'multiple-choice', 2, 'City', 0 ),
( 'multiple-choice', 2, 'Desert', 0 ),
( 'multiple-choice', 2, 'Mountain', 0 ),
( 'multiple-choice', 3, 'Because of their work', 1 ),
( 'multiple-choice', 3, 'Because of their clothes', 0 ),
( 'multiple-choice', 3, 'Because they travel a lot', 0 ),
( 'multiple-choice', 3, 'Because of school', 0 ),
( 'multiple-choice', 4, 'cooks', 0 ),
( 'multiple-choice', 4, 'is cooking', 1 ),
( 'multiple-choice', 4, 'cook', 0 ),
( 'multiple-choice', 4, 'cooking', 0 ),
( 'multiple-choice', 5, 'Animals raised for food', 1 ),
( 'multiple-choice', 5, 'Type of house', 0 ),
( 'multiple-choice', 5, 'Traditional clothes', 0 ),
( 'multiple-choice', 5, 'A plant', 0 ),
( 'true-false', 6, 'Fact', 1 ),
( 'true-false', 6, 'Opinion', 0 ),
( 'multiple-choice', 7, 'Yes', 0 ),
( 'multiple-choice', 7, 'No', 1 ),
( 'multiple-choice', 8, 'goes', 0 ),
( 'multiple-choice', 8, 'go', 1 ),
( 'multiple-choice', 8, 'going', 0 ),
( 'multiple-choice', 8, 'gone', 0 ),
( 'multiple-choice', 9, 'Painting', 1 ),
( 'multiple-choice', 9, 'Reading', 0 ),
( 'multiple-choice', 9, 'Cooking', 0 ),
( 'multiple-choice', 9, 'Dancing', 0 ),
( 'multiple-choice', 10, 'Cattle', 1 ),
( 'multiple-choice', 10, 'Fish', 0 ),
( 'multiple-choice', 10, 'Birds', 0 ),
( 'multiple-choice', 10, 'Dogs', 0 );

-- Populate question_options for exam 2 (matching and others)
INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES
( 'matching', 11, 'Sports/Film stars', 1 ),
( 'matching', 11, 'People who overcame challenges', 1 ),
( 'matching', 11, 'Story heroes', 1 ),
( 'multiple-answer', 12, 'Brave', 1 ),
( 'multiple-answer', 12, 'Honest', 1 ),
( 'multiple-answer', 12, 'Lazy', 0 ),
( 'multiple-answer', 12, 'Focused', 1 ),
( 'true-false', 13, 'True', 0 ),
( 'true-false', 13, 'False', 1 ),
( 'multiple-choice', 14, 'walked / finds', 0 ),
( 'multiple-choice', 14, 'was walking / found', 1 ),
( 'multiple-choice', 14, 'walks / found', 0 ),
( 'multiple-choice', 14, 'was walking / find', 0 ),
( 'multiple-choice', 15, 'She helped people during wars', 1 ),
( 'multiple-choice', 15, 'She ignored people in need', 0 ),
( 'multiple-choice', 15, 'She stayed at home', 0 ),
( 'multiple-choice', 15, 'She only wrote letters', 0 ),
( 'multiple-answer', 16, 'First, the child ran', 0 ),
( 'multiple-answer', 16, 'Next, the hero rescued him', 1 ),
( 'multiple-answer', 16, 'Then, everyone clapped', 0 ),
( 'multiple-answer', 16, 'Finally, they went home', 1 ),
( 'multiple-choice', 17, 'Present Simple', 0 ),
( 'multiple-choice', 17, 'Past Simple and Past Continuous', 1 ),
( 'multiple-choice', 17, 'Future Simple', 0 ),
( 'multiple-choice', 17, 'Present Continuous', 0 ),
( 'multiple-choice', 18, 'Being selfish', 0 ),
( 'multiple-choice', 18, 'Helping others', 1 ),
( 'multiple-choice', 18, 'Ignoring problems', 0 ),
( 'multiple-choice', 18, 'Being lazy', 0 ),
( 'multiple-choice', 19, 'To take quickly', 1 ),
( 'multiple-choice', 19, 'To run slowly', 0 ),
( 'multiple-choice', 19, 'To read carefully', 0 ),
( 'multiple-choice', 19, 'To give politely', 0 ),
( 'multiple-choice', 20, 'To decorate the walls', 0 ),
( 'multiple-choice', 20, 'To honor heroes', 1 ),
( 'multiple-choice', 20, 'To make homework', 0 ),
( 'multiple-choice', 20, 'To clean the floor', 0 );

-- Populate question_options for lessons
INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES
( 'lesson', 21, 'She go to the library every day', 0 ),
( 'lesson', 21, 'She goes to the library every day', 1 ),
( 'lesson', 21, 'She going to the library every day', 0 ),
( 'lesson', 21, 'She gone to the library every day', 0 ),
( 'lesson', 22, 'True', 1 ),
( 'lesson', 22, 'False', 0 ),
( 'lesson', 23, 'Do you plays football after school?', 0 ),
( 'lesson', 23, 'Do you play football after school?', 1 ),
( 'lesson', 23, 'Does you play football after school?', 0 ),
( 'lesson', 23, 'You play football after school?', 0 ),
( 'lesson', 24, 'Boring', 0 ),
( 'lesson', 24, 'Entertainment', 1 ),
( 'lesson', 24, 'Difficult', 0 ),
( 'lesson', 24, 'Serious', 0 );
