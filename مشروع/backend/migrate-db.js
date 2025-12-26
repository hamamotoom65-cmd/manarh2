require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const DB = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'education_app'
};

async function migrate() {
  const file = path.join(__dirname, 'db.json');
  if (!fs.existsSync(file)) {
    console.error('db.json not found in backend/');
    process.exit(1);
  }

  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);

  const conn = await mysql.createConnection(DB);
  try {
    console.log('Starting migration to MySQL...');
    await conn.query('SET FOREIGN_KEY_CHECKS=0');

    // Truncate tables
    const tables = ['content_media','question_options','media','tags','content_tags','roles','grades','exam_questions','exams','lesson_questions','lessons','grammar_rules','user_stats','users'];
    for (const t of tables) {
      await conn.query(`TRUNCATE TABLE \`${t}\``);
    }

    // Insert default roles
    const defaultRoles = ['student','teacher','admin'];
    for (const rname of defaultRoles) {
      await conn.query('INSERT INTO roles (name, description) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = name', [rname, `Role ${rname}`]);
    }
    console.log('Inserted default roles.');

    // Gather grade names from data.users and data.content.lessons (if present)
    const gradeSet = new Set();
    if (Array.isArray(data.users)) {
      for (const u of data.users) if (u.grade) gradeSet.add(u.grade);
    }
    if (data.content && Array.isArray(data.content.lessons)) {
      for (const l of data.content.lessons) if (l.level) gradeSet.add(l.level);
    }
    // Ensure some defaults if none found
    if (gradeSet.size === 0) {
      gradeSet.add('الصف السابع');
      gradeSet.add('الصف الثامن');
      gradeSet.add('الصف التاسع');
      gradeSet.add('الصف العاشر');
    }
    // Insert grades
    let gi = 1;
    for (const gname of gradeSet) {
      await conn.query('INSERT INTO grades (name, code, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE name = name', [gname, 'G' + (gi++), gname]);
    }
    console.log('Inserted grades based on data.');

    // Insert permissions and assign to admin
    const permissions = [
      ['manage_users','Create/update/delete users'],
      ['manage_content','Create/update/delete lessons and exams'],
      ['view_stats','View user stats and aggregates'],
      ['manage_roles','Create/update roles and permissions'],
      ['manage_settings','Change application settings']
    ];
    for (const p of permissions) {
      await conn.query('INSERT INTO permissions (name, description) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = name', [p[0], p[1]]);
    }
    const [adminRole] = await conn.query('SELECT id FROM roles WHERE name = ?', ['admin']);
    const [allPerms] = await conn.query('SELECT id FROM permissions');
    if (adminRole && adminRole[0]) {
      for (const perm of allPerms) {
        await conn.query('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE role_id = role_id', [adminRole[0].id, perm.id]);
      }
    }
    console.log('Inserted permissions and role_permissions.');

    // Insert grammar rules
    if (data.content && Array.isArray(data.content.grammarRules)) {
      for (const r of data.content.grammarRules) {
        await conn.query('INSERT INTO grammar_rules (id, name) VALUES (?, ?)', [r.id, r.name]);
      }
      console.log('Inserted grammar rules.');
    }

    // Insert exams and exam questions (also populate question_options)
    if (data.content && Array.isArray(data.content.exams)) {
      for (const exam of data.content.exams) {
        await conn.query('INSERT INTO exams (id, title, subject, date, duration, grade_id, lesson_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [exam.id, exam.title, exam.subject, exam.date || null, exam.duration || null, null, exam.lessonId || exam.lesson_id || null]);
        if (Array.isArray(exam.questions)) {
          for (let i = 0; i < exam.questions.length; i++) {
            const q = exam.questions[i];
            const options = q.options ? JSON.stringify(q.options) : null;
            const answer = q.answers ? JSON.stringify(q.answers) : (q.answer ? JSON.stringify(q.answer) : null);
            const [res] = await conn.query('INSERT INTO exam_questions (exam_id, q_index, type, question, options, answer, rule_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [exam.id, i + 1, q.type, q.question, options, answer, q.ruleId || null]);
            const questionId = res.insertId;

            // populate question_options table
            if (Array.isArray(q.options)) {
              for (const opt of q.options) {
                let isCorrect = false;
                if (q.type === 'multiple-choice' || q.type === 'true-false') {
                  isCorrect = (opt === q.answer);
                } else if (q.type === 'multiple-answer') {
                  isCorrect = Array.isArray(q.answers) && q.answers.includes(opt);
                } else if (q.type === 'matching') {
                  // matching options are possible answers; mark by presence in answers
                  isCorrect = Array.isArray(q.answers) && q.answers.includes(opt);
                }
                await conn.query('INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES (?, ?, ?, ?)', [q.type, questionId, opt, isCorrect ? 1 : 0]);
              }
            }
          }
        }
      }
      console.log('Inserted exams and questions.');

      // Map exams to grades if db.json provided grade or by fallback
      for (const exam of data.content.exams) {
        const gradeName = exam.grade || null;
        if (gradeName) {
          const [grows] = await conn.query('SELECT id FROM grades WHERE name = ?', [gradeName]);
          if (grows && grows[0]) await conn.query('UPDATE exams SET grade_id = ? WHERE id = ?', [grows[0].id, exam.id]);
        }
        // map to lesson if seed provides lesson reference by id or title
        if (exam.lessonId || exam.lesson_id) {
          await conn.query('UPDATE exams SET lesson_id = ? WHERE id = ?', [exam.lessonId || exam.lesson_id, exam.id]);
        } else if (exam.lesson && typeof exam.lesson === 'string') {
          const [lrows] = await conn.query('SELECT id FROM lessons WHERE title = ?', [exam.lesson]);
          if (lrows && lrows[0]) await conn.query('UPDATE exams SET lesson_id = ? WHERE id = ?', [lrows[0].id, exam.id]);
        }
      }
    }

    // Insert lessons and lesson questions (also create media entries)
    if (data.content && Array.isArray(data.content.lessons)) {
      for (const lesson of data.content.lessons) {
        await conn.query('INSERT INTO lessons (id, title, subject, level, duration, teacher, video_id, description, rule_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [lesson.id, lesson.title, lesson.subject, lesson.level || null, lesson.duration || null, lesson.teacher || null, lesson.videoId || null, lesson.description || null, lesson.ruleId || lesson.rule_id || null]);

        // create media record for videoId when present
        if (lesson.videoId) {
          const videoUrl = `https://www.youtube.com/watch?v=${lesson.videoId}`;
          const [mres] = await conn.query('INSERT INTO media (type, url, metadata) VALUES (?, ?, ?)', ['youtube', videoUrl, JSON.stringify({ videoId: lesson.videoId })]);
          const mediaId = mres.insertId;
          await conn.query('INSERT INTO content_media (content_type, content_id, media_id) VALUES (?, ?, ?)', ['lesson', lesson.id, mediaId]);
        }
        if (Array.isArray(lesson.questions)) {
          for (let i = 0; i < lesson.questions.length; i++) {
            const q = lesson.questions[i];
            const options = q.options ? JSON.stringify(q.options) : null;
            const answer = q.answers ? JSON.stringify(q.answers) : (q.answer ? JSON.stringify(q.answer) : null);
            const [res] = await conn.query('INSERT INTO lesson_questions (lesson_id, q_index, q, options, answer, rule_id) VALUES (?, ?, ?, ?, ?, ?)', [lesson.id, i + 1, q.q || q.question || '', options, answer, q.ruleId || null]);
            const questionId = res.insertId;

            // populate question_options for lesson questions
            if (Array.isArray(q.options)) {
              for (const opt of q.options) {
                let isCorrect = false;
                if (q.answers) isCorrect = Array.isArray(q.answers) && q.answers.includes(opt);
                else if (q.answer) isCorrect = (opt === q.answer);
                await conn.query('INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES (?, ?, ?, ?)', ['lesson', questionId, opt, isCorrect ? 1 : 0]);
              }
            }
          }
        }
      }
      console.log('Inserted lessons and lesson questions.');

      // Map lessons to grades by matching lesson.level to grades.name
      if (Array.isArray(data.content.lessons)) {
        for (const lesson of data.content.lessons) {
          if (lesson.level) {
            const [grows] = await conn.query('SELECT id FROM grades WHERE name = ?', [lesson.level]);
            if (grows && grows[0]) await conn.query('UPDATE lessons SET grade_id = ? WHERE id = ?', [grows[0].id, lesson.id]);
          }
        }
      }
    }

    // Insert users, user_stats and map roles
    if (Array.isArray(data.users)) {
      const bcrypt = require('bcryptjs');
    for (const u of data.users) {
        const joinDate = u.joinDate ? new Date(u.joinDate) : null;
        let passwordToStore = null;
        if (u.password) {
          // try decode base64 then hash
          if (/^[A-Za-z0-9+\/]+=*$/.test(u.password)) {
            try {
              const decoded = Buffer.from(u.password, 'base64').toString('utf8');
              if (decoded && decoded.length > 0) passwordToStore = await bcrypt.hash(decoded, 12);
            } catch (e) { passwordToStore = await bcrypt.hash(u.password, 12); }
          } else {
            passwordToStore = await bcrypt.hash(u.password, 12);
          }
        }
        await conn.query('INSERT INTO users (id, username, grade, password, password_algo, email, is_verified, verification_token, verification_sent_at, role, join_date, stats) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [u.id, u.username, u.grade || null, passwordToStore, passwordToStore ? 'bcrypt' : null, u.email || null, u.is_verified ? 1 : 0, u.verification_token || null, u.verification_sent_at || null, u.role || 'student', joinDate ? joinDate : null, null]);
        // set role_id based on roles table
        const [rrows] = await conn.query('SELECT id FROM roles WHERE name = ?', [u.role || 'student']);
        if (rrows && rrows[0]) {
          await conn.query('UPDATE users SET role_id = ? WHERE id = ?', [rrows[0].id, u.id]);
        }
        await conn.query('INSERT INTO user_stats (user_id, stats) VALUES (?, ?)', [u.id, JSON.stringify({ total: { correct: 0, incorrect: 0 }, grammarRules: [] })]);
      }
      console.log('Inserted users and user_stats.');

      // Link users to grades by name if present
      await conn.query("UPDATE users u JOIN grades g ON g.name = u.grade SET u.grade_id = g.id");
    }

    await conn.query('SET FOREIGN_KEY_CHECKS=1');
    console.log('Migration finished successfully.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    await conn.end();
  }
}

migrate();
