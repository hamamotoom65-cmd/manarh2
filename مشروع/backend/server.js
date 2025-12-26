const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const cors = require('cors');
app.use(cors());
app.use(express.json());

const DB_PATH = path.join(__dirname, 'db.json');

function readDb() {
  try {
    const data = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return { users: [] };
  }
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

const bcrypt = require('bcryptjs');

function hashPasswordSync(pw) {
  return bcrypt.hashSync(pw, 12);
}

function checkPasswordSync(candidate, hashed) {
  return bcrypt.compareSync(candidate, hashed);
}

function hidePassword(user) {
  const u = { ...user };
  delete u.password;
  return u;
}

// Health
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// List users (without passwords)
app.get('/api/users', (req, res) => {
  const db = readDb();
  res.json(db.users.map(hidePassword));
});

// Get content (exams, lessons, grammar rules)
app.get('/api/content', (req, res) => {
  const db = readDb();
  res.json(db.content || {});
});

// Register
app.post('/api/register', (req, res) => {
  const { username, password, grade } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'username and password required' });
  }
  if (String(username).length < 3 || String(username).length > 100) return res.status(400).json({ success: false, message: 'username length invalid' });
  if (String(password).length < 8) return res.status(400).json({ success: false, message: 'password must be at least 8 chars' });

  const db = readDb();
  const exists = db.users.find(u => u.username === username);
  if (exists) {
    return res.status(409).json({ success: false, message: 'اسم المستخدم موجود مسبقاً' });
  }

  const newUser = {
    id: Date.now(),
    username,
    grade,
    password: hashPasswordSync(password),
    role: 'student',
    joinDate: new Date().toISOString()
  };

  db.users.push(newUser);
  writeDb(db);

  res.json({ success: true, message: 'تم إنشاء الحساب بنجاح', user: hidePassword(newUser) });
});

// Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'الحقول مطلوبة' });
  }

  const db = readDb();
  const user = db.users.find(u => u.username === username);
  if (!user) return res.status(404).json({ success: false, message: 'اسم المستخدم غير موجود' });

  const stored = user.password || '';
  if (checkPasswordSync(password, stored)) {
    return res.json({ success: true, message: 'تم تسجيل الدخول بنجاح', user: hidePassword(user) });
  }

  return res.status(401).json({ success: false, message: 'كلمة المرور غير صحيحة' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Simple backend running on http://localhost:${PORT}`);
});
