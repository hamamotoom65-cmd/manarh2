require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
const cors = require('cors');
app.use(cors());
app.use(express.json());

const { attachUser, requirePermission } = require('./lib/auth');
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'education_app',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// attach user if `X-User-Id` header or query is present
app.use(attachUser(pool));

const bcrypt = require('bcryptjs');

async function hashPassword(pw) {
  return await bcrypt.hash(pw, 12);
}

async function checkPassword(candidate, hashed) {
  try {
    return await bcrypt.compare(candidate, hashed);
  } catch (e) { return false; }
}

function genToken() {
  return Math.random().toString(36).slice(2,10) + Date.now().toString(36);
}

function hidePassword(user) {
  const u = { ...user };
  delete u.password;
  return u;
}

app.get('/api/health', async (req, res) => {
  res.json({ status: 'ok', backend: 'mysql' });
});

app.get('/api/users', async (req, res) => {
  const gradeId = req.query.gradeId ? parseInt(req.query.gradeId, 10) : null;
  const sql = gradeId ? 'SELECT id, username, grade, grade_id, email, is_verified, role, join_date FROM users WHERE grade_id = ?' : 'SELECT id, username, grade, grade_id, email, is_verified, role, join_date FROM users';
  const [rows] = gradeId ? await pool.query(sql, [gradeId]) : await pool.query(sql);
  res.json(rows);
});

// Grades endpoints
app.get('/api/grades', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM grades ORDER BY id');
  res.json(rows);
});

app.post('/api/grades', requirePermission(pool, 'manage_content'), async (req, res) => {
  const { name, code, description } = req.body || {};
  if (!name) return res.status(400).json({ success: false, message: 'name required' });
  try {
    const [r] = await pool.query('INSERT INTO grades (name, code, description) VALUES (?, ?, ?)', [name, code || null, description || null]);
    res.json({ success: true, id: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Update a grade
app.put('/api/grades/:id', requirePermission(pool, 'manage_content'), async (req, res) => {
  const id = req.params.id; const { name, code, description } = req.body || {};
  if (!name) return res.status(400).json({ success: false, message: 'name required' });
  try {
    const [rows] = await pool.query('SELECT id FROM grades WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Grade not found' });
    await pool.query('UPDATE grades SET name = ?, code = ?, description = ? WHERE id = ?', [name, code || null, description || null, id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Delete a grade
app.delete('/api/grades/:id', requirePermission(pool, 'manage_content'), async (req, res) => {
  const id = req.params.id;
  try {
    const [rows] = await pool.query('SELECT id FROM grades WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Grade not found' });
    await pool.query('DELETE FROM grades WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

app.get('/api/content', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const gradeId = req.query.gradeId ? parseInt(req.query.gradeId, 10) : null;
    const gradeName = req.query.grade || null;
    let gid = gradeId;
    if (!gid && gradeName) {
      const [grows] = await conn.query('SELECT id FROM grades WHERE name = ?', [gradeName]);
      if (grows && grows[0]) gid = grows[0].id;
    }

    const [grammar] = await conn.query('SELECT id, name FROM grammar_rules ORDER BY id');
    const examsQ = gid ? 'SELECT id, title, subject, date, duration FROM exams WHERE grade_id = ? ORDER BY id' : 'SELECT id, title, subject, date, duration FROM exams ORDER BY id';
      const examsQ2 = gid ? 'SELECT id, title, subject, date, duration, lesson_id FROM exams WHERE grade_id = ? ORDER BY id' : 'SELECT id, title, subject, date, duration, lesson_id FROM exams ORDER BY id';
      const [exams] = gid ? await conn.query(examsQ2, [gid]) : await conn.query(examsQ2);
    for (const e of exams) {
      const [qs] = await conn.query('SELECT q_index, type, question, options, answer, rule_id FROM exam_questions WHERE exam_id = ? ORDER BY q_index', [e.id]);
      e.questions = qs.map(q => ({ type: q.type, question: q.question, options: q.options ? JSON.parse(q.options) : null, answer: q.answer ? (typeof q.answer === 'string' ? JSON.parse(q.answer) : q.answer) : null, ruleId: q.rule_id }));
    }

    const lessonsQ = gid ? 'SELECT id, title, subject, level, duration, teacher, video_id, description, rule_id FROM lessons WHERE grade_id = ? ORDER BY id' : 'SELECT id, title, subject, level, duration, teacher, video_id, description, rule_id FROM lessons ORDER BY id';
    const [lessons] = gid ? await conn.query(lessonsQ, [gid]) : await conn.query(lessonsQ);
    for (const l of lessons) {
      const [qs] = await conn.query('SELECT q_index, q, options, answer, rule_id FROM lesson_questions WHERE lesson_id = ? ORDER BY q_index', [l.id]);
      l.questions = qs.map(q => ({ q: q.q, options: q.options ? JSON.parse(q.options) : null, answer: q.answer ? (typeof q.answer === 'string' ? JSON.parse(q.answer) : q.answer) : null, ruleId: q.rule_id }));
    }

    res.json({ grammarRules: grammar, exams, lessons });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

// Public: list grammar rules (for UI selects etc.)
app.get('/api/grammar', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name FROM grammar_rules WHERE deleted_at IS NULL ORDER BY id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Submit lesson results (authenticated user required)
app.post('/api/lessons/:id/submit', async (req, res) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized (set X-User-Id)' });
  if (!req.user.is_verified) return res.status(403).json({ success: false, message: 'Account not verified' });
  const lessonId = req.params.id;
  const { correct_count = 0, incorrect_count = 0, score = 0, percentage = 0, points = 0 } = req.body || {};
  // validate values
  if (typeof correct_count !== 'number' || typeof incorrect_count !== 'number') return res.status(400).json({ success: false, message: 'Invalid counts' });
  if (percentage < 0 || percentage > 100) return res.status(400).json({ success: false, message: 'percentage out of range' });
  const detailsJSON = JSON.stringify({ raw: req.body });
  if (detailsJSON.length > 2000) return res.status(400).json({ success: false, message: 'details too large' });
  const conn = await pool.getConnection();
  try {
    await conn.query('SET @current_user = ?', [req.user.id]);
    const [r] = await conn.query('INSERT INTO lesson_submissions (user_id, lesson_id, correct_count, incorrect_count, score, percentage, passed, points, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [req.user.id, lessonId, correct_count, incorrect_count, score, percentage, (percentage >= 70 ? 1 : 0), points, detailsJSON]);
    res.json({ success: true, submissionId: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

// CRUD for lessons (admin)
app.post('/api/lessons', requirePermission(pool, 'manage_content'), async (req, res) => {
  const { title, subject, level, duration, teacher, video_id, description, grade_id, rule_id } = req.body || {};
  if (!title) return res.status(400).json({ success: false, message: 'title required' });
  if (video_id && !/^[A-Za-z0-9_-]{5,20}$/.test(video_id)) return res.status(400).json({ success: false, message: 'invalid video_id' });
  const conn = await pool.getConnection();
  try {
    // set current user for triggers
    await conn.query('CALL set_current_user(?)', [req.user.id]);
    const [result] = await conn.query('INSERT INTO lessons (title, subject, level, duration, teacher, video_id, description, grade_id, rule_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [title, subject || null, level || null, duration || null, teacher || null, video_id || null, description || null, grade_id || null, rule_id || null]);
    const insertedId = result.insertId;
    // insert questions if provided
    if (Array.isArray(req.body.questions)) {
      for (let i = 0; i < req.body.questions.length; i++) {
        const q = req.body.questions[i];
        const options = q.options ? JSON.stringify(q.options) : null;
        const answer = q.answers ? JSON.stringify(q.answers) : (q.answer ? JSON.stringify(q.answer) : null);
        const [lq] = await conn.query('INSERT INTO lesson_questions (lesson_id, q_index, q, options, answer, rule_id) VALUES (?, ?, ?, ?, ?, ?)', [insertedId, i+1, q.q || q.question || '', options, answer, q.ruleId || null]);
        const qId = lq.insertId;
        if (Array.isArray(q.options)) {
          for (const opt of q.options) {
            let isCorrect = false;
            if (q.type === 'multiple-choice' || q.type === 'true-false') isCorrect = (opt === q.answer);
            else if (q.type === 'multiple-answer') isCorrect = Array.isArray(q.answers) && q.answers.includes(opt);
            await conn.query('INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES (?, ?, ?, ?)', ['lesson', qId, opt, isCorrect ? 1 : 0]);
          }
        }
      }
    }
    // call add_content_version if exists
    try { await conn.query("CALL add_content_version('lesson', ?, JSON_OBJECT('id', ?, 'title', ?), @current_user)", [insertedId, insertedId, title]); } catch (e) {/* optional */}
    res.json({ success: true, lessonId: insertedId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  } finally { conn.release(); }
});

app.put('/api/lessons/:id', requirePermission(pool, 'manage_content'), async (req, res) => {
  const id = req.params.id;
  const updates = req.body || {};
  const conn = await pool.getConnection();
  try {
    await conn.query('CALL set_current_user(?)', [req.user.id]);
    const [oldRows] = await conn.query('SELECT * FROM lessons WHERE id = ?', [id]);
    if (!oldRows.length) return res.status(404).json({ success: false, message: 'Lesson not found' });
    const old = oldRows[0];
    await conn.query('UPDATE lessons SET title = ?, subject = ?, level = ?, duration = ?, teacher = ?, video_id = ?, description = ?, grade_id = ?, rule_id = ? WHERE id = ?', [updates.title || old.title, updates.subject || old.subject, updates.level || old.level, updates.duration || old.duration, updates.teacher || old.teacher, updates.video_id || old.video_id, updates.description || old.description, (typeof updates.grade_id !== 'undefined' ? updates.grade_id : old.grade_id), (typeof updates.rule_id !== 'undefined' ? updates.rule_id : old.rule_id), id]);
    // if questions provided, replace existing questions
    if (Array.isArray(updates.questions)) {
      // remove existing questions and options
      await conn.query('DELETE FROM question_options WHERE question_type = ? AND question_ref IN (SELECT id FROM lesson_questions WHERE lesson_id = ?)', ['lesson', id]);
      await conn.query('DELETE FROM lesson_questions WHERE lesson_id = ?', [id]);
      for (let i = 0; i < updates.questions.length; i++) {
        const q = updates.questions[i];
        const options = q.options ? JSON.stringify(q.options) : null;
        const answer = q.answers ? JSON.stringify(q.answers) : (q.answer ? JSON.stringify(q.answer) : null);
        const [lq] = await conn.query('INSERT INTO lesson_questions (lesson_id, q_index, q, options, answer, rule_id) VALUES (?, ?, ?, ?, ?, ?)', [id, i+1, q.q || q.question || '', options, answer, q.ruleId || null]);
        const qId = lq.insertId;
        if (Array.isArray(q.options)) {
          for (const opt of q.options) {
            let isCorrect = false;
            if (q.type === 'multiple-choice' || q.type === 'true-false') isCorrect = (opt === q.answer);
            else if (q.type === 'multiple-answer') isCorrect = Array.isArray(q.answers) && q.answers.includes(opt);
            await conn.query('INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES (?, ?, ?, ?)', ['lesson', qId, opt, isCorrect ? 1 : 0]);
          }
        }
      }
    }
    try { await conn.query("CALL add_content_version('lesson', ?, JSON_OBJECT('id', ?, 'title', ?), @current_user)", [id, id, updates.title || old.title]); } catch (e) {/* optional */}
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

app.delete('/api/lessons/:id', requirePermission(pool, 'manage_content'), async (req, res) => {
  const id = req.params.id;
  const conn = await pool.getConnection();
  try {
    await conn.query('CALL set_current_user(?)', [req.user.id]);
    const [rows] = await conn.query('SELECT * FROM lessons WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Lesson not found' });
    await conn.query('UPDATE lessons SET deleted_at = ? WHERE id = ?', [new Date(), id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

// CRUD for exams
app.post('/api/exams', requirePermission(pool, 'manage_content'), async (req, res) => {
  const { title, subject, date, duration, questions, grade_id, lesson_id } = req.body || {};
  if (!title) return res.status(400).json({ success: false, message: 'title required' });
  const conn = await pool.getConnection();
  try {
    await conn.query('CALL set_current_user(?)', [req.user.id]);
    const [result] = await conn.query('INSERT INTO exams (title, subject, date, duration, grade_id, lesson_id) VALUES (?, ?, ?, ?, ?, ?)', [title, subject || null, date || null, duration || null, grade_id || null, lesson_id || null]);
    const examId = result.insertId;
    if (Array.isArray(questions)) {
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const options = q.options ? JSON.stringify(q.options) : null;
        const answer = q.answers ? JSON.stringify(q.answers) : (q.answer ? JSON.stringify(q.answer) : null);
        const [qr] = await conn.query('INSERT INTO exam_questions (exam_id, q_index, type, question, options, answer, rule_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [examId, i+1, q.type, q.question, options, answer, q.ruleId || null]);
        const questionId = qr.insertId;
        if (Array.isArray(q.options)) {
          for (const opt of q.options) {
            let isCorrect = false;
            if (q.type === 'multiple-choice' || q.type === 'true-false') isCorrect = (opt === q.answer);
            else if (q.type === 'multiple-answer') isCorrect = Array.isArray(q.answers) && q.answers.includes(opt);
            await conn.query('INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES (?, ?, ?, ?)', ['exam', questionId, opt, isCorrect ? 1 : 0]);
          }
        }
      }
    }
    try { await conn.query("CALL add_content_version('exam', ?, JSON_OBJECT('id', ?, 'title', ?), @current_user)", [examId, examId, title]); } catch (e) {}
    res.json({ success: true, examId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

app.put('/api/exams/:id', requirePermission(pool, 'manage_content'), async (req, res) => {
  const id = req.params.id; const updates = req.body || {};
  const conn = await pool.getConnection();
  try {
    await conn.query('SET @current_user = ?', [req.user.id]);
    const [old] = await conn.query('SELECT * FROM exams WHERE id = ?', [id]); if (!old.length) return res.status(404).json({ success: false, message: 'Exam not found' });
    await conn.query('UPDATE exams SET title = ?, subject = ?, date = ?, duration = ?, grade_id = ?, lesson_id = ? WHERE id = ?', [updates.title || old[0].title, updates.subject || old[0].subject, updates.date || old[0].date, updates.duration || old[0].duration, (typeof updates.grade_id !== 'undefined' ? updates.grade_id : old[0].grade_id), (typeof updates.lesson_id !== 'undefined' ? updates.lesson_id : old[0].lesson_id), id]);
    // if questions provided, replace existing questions and options
    if (Array.isArray(updates.questions)) {
      await conn.query('DELETE FROM question_options WHERE question_type = ? AND question_ref IN (SELECT id FROM exam_questions WHERE exam_id = ?)', ['exam', id]);
      await conn.query('DELETE FROM exam_questions WHERE exam_id = ?', [id]);
      for (let i = 0; i < updates.questions.length; i++) {
        const q = updates.questions[i];
        const options = q.options ? JSON.stringify(q.options) : null;
        const answer = q.answers ? JSON.stringify(q.answers) : (q.answer ? JSON.stringify(q.answer) : null);
        const [qr] = await conn.query('INSERT INTO exam_questions (exam_id, q_index, type, question, options, answer, rule_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, i+1, q.type, q.question, options, answer, q.ruleId || null]);
        const questionId = qr.insertId;
        if (Array.isArray(q.options)) {
          for (const opt of q.options) {
            let isCorrect = false;
            if (q.type === 'multiple-choice' || q.type === 'true-false') isCorrect = (opt === q.answer);
            else if (q.type === 'multiple-answer') isCorrect = Array.isArray(q.answers) && q.answers.includes(opt);
            await conn.query('INSERT INTO question_options (question_type, question_ref, option_text, is_correct) VALUES (?, ?, ?, ?)', ['exam', questionId, opt, isCorrect ? 1 : 0]);
          }
        }
      }
    }
    try { await conn.query("CALL add_content_version('exam', ?, JSON_OBJECT('id', ?, 'title', ?), @current_user)", [id, id, updates.title || old[0].title]); } catch (e) {}
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

app.delete('/api/exams/:id', requirePermission(pool, 'manage_content'), async (req, res) => {
  const id = req.params.id; const conn = await pool.getConnection();
  try { await conn.query('CALL set_current_user(?)', [req.user.id]); const [rows] = await conn.query('SELECT * FROM exams WHERE id = ?', [id]); if (!rows.length) return res.status(404).json({ success: false, message: 'Exam not found' }); await conn.query('UPDATE exams SET deleted_at = ? WHERE id = ?', [new Date(), id]); res.json({ success: true }); } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

// Submit exam results (authenticated user required)
app.post('/api/exams/:id/submit', async (req, res) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized (set X-User-Id)' });
  if (!req.user.is_verified) return res.status(403).json({ success: false, message: 'Account not verified' });
  const examId = req.params.id;
  const answers = req.body && Array.isArray(req.body.answers) ? req.body.answers : null;
  if (!answers) return res.status(400).json({ success: false, message: 'answers array required' });
  if (JSON.stringify(answers).length > 8000) return res.status(400).json({ success: false, message: 'answers too large' });
  const conn = await pool.getConnection();
  try {
    // load canonical questions
    const [qs] = await conn.query('SELECT id, q_index, type, answer, rule_id FROM exam_questions WHERE exam_id = ? ORDER BY q_index', [examId]);
    if (!qs || qs.length === 0) return res.status(404).json({ success: false, message: 'Exam not found or has no questions' });

    // compute per-question correctness server-side
    let correct = 0;
    let incorrect = 0;
    const details = [];
    // answers can be [{question_id, answer}] or [{q_index, answer}] or simple array by index
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      let submitted = null;
      // try to find by question id
      const byId = answers.find(a => a && (a.question_id === q.id || a.id === q.id));
      if (byId) submitted = byId.answer ?? byId.value ?? null;
      else if (Array.isArray(answers) && answers[i] !== undefined && (typeof answers[i] !== 'object' || answers[i].question_id === undefined)) submitted = answers[i];
      else {
        const byIndex = answers.find(a => a && (a.q_index === q.q_index || a.index === q.q_index));
        if (byIndex) submitted = byIndex.answer ?? byIndex.value ?? null;
      }

      const expected = q.answer;
      let isCorrect = false;
      try {
        if (q.type === 'multiple-choice' || q.type === 'true-false') {
          // compare primitive answers as strings case-insensitive
          const s = (submitted || '').toString().trim().toLowerCase();
          const e = (expected == null ? '' : (typeof expected === 'string' ? expected : JSON.stringify(expected))).toString().trim().toLowerCase();
          isCorrect = (s === e);
        } else if (q.type === 'short') {
          const s = (submitted || '').toString().trim().toLowerCase();
          const e = (expected == null ? '' : (typeof expected === 'string' ? expected : JSON.stringify(expected))).toString().trim().toLowerCase();
          isCorrect = (s === e);
        } else {
          // fallback to stringify comparison
          isCorrect = JSON.stringify(submitted) === JSON.stringify(expected);
        }
      } catch (e) {
        isCorrect = false;
      }

      if (isCorrect) correct++; else incorrect++;
      details.push({ question_id: q.id, q_index: q.q_index, rule_id: q.rule_id, correct: isCorrect ? 1 : 0, submitted: submitted, expected: expected, grade_id: req.user.grade_id || null });
    }

    const total = correct + incorrect;
    const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
    const points = correct; // simple point-per-correct logic (server authoritative)
    const passed = percentage >= 70 ? 1 : 0;

    // set current user for audit triggers then insert server-computed values
    await conn.query('SET @current_user = ?', [req.user.id]);
    const [r] = await conn.query('INSERT INTO exam_submissions (user_id, exam_id, correct_count, incorrect_count, score, percentage, passed, points, details, answers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [req.user.id, examId, correct, incorrect, points, percentage, passed, points, JSON.stringify(details), JSON.stringify(answers)]);
    res.json({ success: true, submissionId: r.insertId, correct, incorrect, percentage, points });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

// Manage grammar rules
app.post('/api/grammar', requirePermission(pool, 'manage_content'), async (req, res) => {
  const { id, name } = req.body || {};
  if (!name) return res.status(400).json({ success: false, message: 'name required' });
  const conn = await pool.getConnection();
  try { await conn.query('SET @current_user = ?', [req.user.id]); const [r] = await conn.query('INSERT INTO grammar_rules (id, name) VALUES (?, ?)', [id || null, name]); res.json({ success: true, id: r.insertId || id }); } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

app.put('/api/grammar/:id', requirePermission(pool, 'manage_content'), async (req, res) => {
  const id = req.params.id; const { name } = req.body || {}; if (!name) return res.status(400).json({ success: false, message: 'name required' });
  const conn = await pool.getConnection();
  try { await conn.query('SET @current_user = ?', [req.user.id]); await conn.query('UPDATE grammar_rules SET name = ? WHERE id = ?', [name, id]); res.json({ success: true }); } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

app.delete('/api/grammar/:id', requirePermission(pool, 'manage_content'), async (req, res) => { const id = req.params.id; const conn = await pool.getConnection(); try { await conn.query('SET @current_user = ?', [req.user.id]); await conn.query('UPDATE grammar_rules SET deleted_at = ? WHERE id = ?', [new Date(), id]); res.json({ success: true }); } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); } });

// Roles and permissions endpoints (admin/readable)
app.get('/api/roles', async (req, res) => { const [rows] = await pool.query('SELECT * FROM roles'); res.json(rows); });
app.get('/api/permissions', async (req, res) => { const [rows] = await pool.query('SELECT * FROM permissions'); res.json(rows); });

// Admin-only: aggregated stats
app.get('/api/admin/aggregated-stats', requirePermission(pool, 'view_stats'), async (req, res) => {
  try {
    const [userAggs] = await pool.query('SELECT * FROM user_aggregates');
    const [globals] = await pool.query('SELECT * FROM global_aggregates');
    res.json({ userAggregates: userAggs, globalAggregates: globals });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: grade-level aggregated stats by grammar rule
app.get('/api/admin/grade-stats', requirePermission(pool, 'view_stats'), async (req, res) => {
  const gradeId = parseInt(req.query.gradeId, 10);
  if (!gradeId) return res.status(400).json({ success: false, message: 'gradeId required' });
  try {
    const [rules] = await pool.query('SELECT id, name FROM grammar_rules WHERE deleted_at IS NULL ORDER BY id');
    const [rows] = await pool.query('SELECT s.user_id, s.stats FROM user_stats s JOIN users u ON s.user_id = u.id WHERE u.grade_id = ?', [gradeId]);
    const map = new Map();
    // initialize
    for (const r of rules) map.set(r.id, { id: r.id, name: r.name, total_correct: 0, total_incorrect: 0, users_correct: 0, users_incorrect: 0 });
    const totalUsers = new Set();
    for (const row of rows) {
      totalUsers.add(row.user_id);
      let stats;
      try { stats = typeof row.stats === 'string' ? JSON.parse(row.stats) : row.stats; } catch (e) { stats = null; }
      if (!stats || !Array.isArray(stats.grammarRules)) continue;
      for (const gr of stats.grammarRules) {
        if (!map.has(gr.id)) continue;
        const entry = map.get(gr.id);
        const c = typeof gr.correct === 'number' ? gr.correct : 0;
        const ic = typeof gr.incorrect === 'number' ? gr.incorrect : 0;
        entry.total_correct += c;
        entry.total_incorrect += ic;
        if (c > 0) entry.users_correct += 1;
        if (ic > 0) entry.users_incorrect += 1;
      }
    }
    // compute percentages
    const out = Array.from(map.values()).map(e => {
      const attempts = e.total_correct + e.total_incorrect;
      const correct_pct = attempts > 0 ? Math.round((e.total_correct / attempts) * 100) : 0;
      const incorrect_pct = attempts > 0 ? Math.round((e.total_incorrect / attempts) * 100) : 0;
      return { ...e, total_attempts: attempts, correct_pct, incorrect_pct };
    });
    res.json({ success: true, gradeId, totalUsers: totalUsers.size, rules: out });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: global aggregated rule stats
app.get('/api/admin/global-rule-stats', requirePermission(pool, 'view_stats'), async (req, res) => {
  try {
    // Prefer DB-driven aggregates when available (rule_aggregates + view)
    const [rows] = await pool.query('SELECT rule_id AS id, rule_name AS name, grade_id, grade_name, correct_count, incorrect_count, attempts, pct_correct FROM v_admin_rule_stats');
    res.json({ success: true, rules: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: update a user's aggregates (manage_users required)
app.put('/api/admin/user-aggregates/:userId', requirePermission(pool, 'manage_users'), async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const updates = req.body || {};
  if (!userId) return res.status(400).json({ success: false, message: 'invalid user id' });
  try {
    const [rows] = await pool.query('SELECT * FROM user_aggregates WHERE user_id = ?', [userId]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'user aggregates not found' });
    const cur = rows[0];
    const total_correct = typeof updates.total_correct === 'number' ? updates.total_correct : cur.total_correct;
    const total_incorrect = typeof updates.total_incorrect === 'number' ? updates.total_incorrect : cur.total_incorrect;
    const total_points = typeof updates.total_points === 'number' ? updates.total_points : cur.total_points;
    await pool.query('UPDATE user_aggregates SET total_correct = ?, total_incorrect = ?, total_points = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?', [total_correct, total_incorrect, total_points, userId]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Admin: list users needing password migration to Argon2
app.get('/api/admin/users-to-migrate', requirePermission(pool, 'manage_users'), async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT id, username, email, password_algo FROM users WHERE password_algo IS NULL OR password_algo != 'argon2'");
    res.json({ success: true, users: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: update global aggregates (manage_settings required)
app.put('/api/admin/global-aggregates', requirePermission(pool, 'manage_settings'), async (req, res) => {
  const updates = req.body || {};
  try {
    // Accept an object mapping key -> JSON value
    for (const k of Object.keys(updates)) {
      const v = updates[k];
      await pool.query('UPDATE global_aggregates SET value = ? WHERE `key` = ?', [JSON.stringify(v), k]);
    }
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Admin-only: recent activity log
app.get('/api/admin/activity', requirePermission(pool, 'view_stats'), async (req, res) => {
  const limit = parseInt(req.query.limit || '100', 10);
  try {
    const [rows] = await pool.query('SELECT * FROM user_activity ORDER BY created_at DESC LIMIT ?', [limit]);
    res.json(rows);
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Assign role to user
app.patch('/api/users/:id/role', requirePermission(pool, 'manage_roles'), async (req, res) => {
  const userId = req.params.id; const { role_id } = req.body || {};
  if (!role_id) return res.status(400).json({ success: false, message: 'role_id required' });
  const conn = await pool.getConnection();
  try { await conn.query('UPDATE users SET role_id = ? WHERE id = ?', [role_id, userId]); res.json({ success: true }); } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

// Soft-delete user (admin)
app.delete('/api/users/:id', requirePermission(pool, 'manage_users'), async (req, res) => {
  const userId = req.params.id;
  const conn = await pool.getConnection();
  try {
    await conn.query('CALL set_current_user(?)', [req.user.id]);
    const [rows] = await conn.query('SELECT * FROM users WHERE id = ?', [userId]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'User not found' });
    await conn.query('UPDATE users SET deleted_at = ? WHERE id = ?', [new Date(), userId]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

app.post('/api/register', async (req, res) => {
  const { username, password, grade, email } = req.body || {};
  if (!username || !password) return res.status(400).json({ success: false, message: 'username and password required' });
  if (String(username).length < 3 || String(username).length > 100) return res.status(400).json({ success: false, message: 'username length invalid' });
  if (String(password).length < 8) return res.status(400).json({ success: false, message: 'password must be at least 8 chars' });
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ success: false, message: 'invalid email' });

  const conn = await pool.getConnection();
  try {
    const [exists] = await conn.query('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
    if (exists.length) return res.status(409).json({ success: false, message: 'اسم المستخدم أو البريد موجود مسبقاً' });

    const pw = await hashPassword(password);
    const id = Date.now();
    const token = email ? genToken() : null;
    const isVerified = email ? 0 : 0;
    await conn.query('INSERT INTO users (id, username, grade, password, password_algo, email, is_verified, verification_token, verification_sent_at, role, join_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, username, grade || null, pw, 'bcrypt', email || null, isVerified, token, token ? new Date() : null, 'student', new Date()]);
    await conn.query('INSERT INTO user_stats (user_id, stats) VALUES (?, ?)', [id, JSON.stringify({ total: { correct: 0, incorrect: 0 }, grammarRules: [] })]);
    // Link to grade if exists
    if (grade) {
      const [grows] = await conn.query('SELECT id FROM grades WHERE name = ?', [grade]);
      if (grows && grows[0]) await conn.query('UPDATE users SET grade_id = ? WHERE id = ?', [grows[0].id, id]);
    }

    // In development return token so it can be used to verify without email
    res.json({ success: true, message: 'تم إنشاء الحساب بنجاح', user: { id, username, grade, role: 'student' }, verificationToken: token });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ success: false, message: 'الحقول مطلوبة' });

  const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
  const user = rows[0];
  if (!user) return res.status(404).json({ success: false, message: 'اسم المستخدم غير موجود' });

  if (await checkPassword(password, user.password)) {
    await pool.query('UPDATE users SET last_login = ? WHERE id = ?', [new Date(), user.id]);
    res.json({ success: true, message: 'تم تسجيل الدخول بنجاح', user: hidePassword(user) });
  } else {
    res.status(401).json({ success: false, message: 'كلمة المرور غير صحيحة' });
  }
});

// Send verification token (admin or owner)
app.post('/api/users/:id/send-verification', async (req, res) => {
  const userId = parseInt(req.params.id, 10);
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  // owner or admin/manage_users
  if (req.user.id !== userId) {
    // check permission
    const permCheck = await (async () => {
      try {
        const [rows] = await pool.query("SELECT p.name FROM permissions p JOIN role_permissions rp ON rp.permission_id = p.id WHERE rp.role_id = ? AND p.name = 'manage_users'", [req.user.role_id]);
        return rows && rows.length > 0;
      } catch (e) { return false; }
    })();
    if (!permCheck && req.user.role !== 'admin') return res.status(403).json({ success: false, message: 'Forbidden' });
  }

  const conn = await pool.getConnection();
  try {
    const token = genToken();
    await conn.query('UPDATE users SET verification_token = ?, verification_sent_at = ? WHERE id = ?', [token, new Date(), userId]);
    // In a real app we'd send an email. Return token for dev/testing.
    res.json({ success: true, verificationToken: token });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

// Get user stats (returns stats JSON)
app.get('/api/users/:id/stats', async (req, res) => {
  const userId = parseInt(req.params.id, 10);
  if (!userId) return res.status(400).json({ success: false, message: 'invalid user id' });
  try {
    const [rows] = await pool.query('SELECT stats FROM user_stats WHERE user_id = ?', [userId]);
    if (!rows || !rows.length) return res.status(404).json({ success: false, message: 'stats not found' });
    return res.json({ success: true, stats: rows[0].stats });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Upsert user stats (replace or update stats JSON)
app.post('/api/users/:id/stats', async (req, res) => {
  const userId = parseInt(req.params.id, 10);
  const stats = req.body && req.body.stats ? req.body.stats : null;
  if (!userId || !stats) return res.status(400).json({ success: false, message: 'invalid request' });
  const conn = await pool.getConnection();
  try {
    // try update first
    const [u] = await conn.query('UPDATE user_stats SET stats = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?', [JSON.stringify(stats), userId]);
    if (u && u.affectedRows && u.affectedRows > 0) {
      return res.json({ success: true });
    }
    // insert if no row existed
    await conn.query('INSERT INTO user_stats (user_id, stats) VALUES (?, ?)', [userId, JSON.stringify(stats)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally { conn.release(); }
});

// Verify account via token
app.post('/api/users/verify', async (req, res) => {
  const { token } = req.body || {};
  if (!token) return res.status(400).json({ success: false, message: 'token required' });
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT id FROM users WHERE verification_token = ?', [token]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Invalid token' });
    const userId = rows[0].id;
    await conn.query('UPDATE users SET is_verified = 1, verification_token = NULL, verification_sent_at = NULL WHERE id = ?', [userId]);
    res.json({ success: true, userId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); } finally { conn.release(); }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`MySQL-backed server running on http://localhost:${PORT}`));
