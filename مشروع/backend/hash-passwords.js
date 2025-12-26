require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const DB = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'education_app'
};

const argon2 = require('argon2');

(async function() {
  const conn = await mysql.createConnection(DB);
  try {
    console.log('Scanning for users with weak/base64 passwords to migrate to Argon2id...');
    const [rows] = await conn.query("SELECT id, password, password_algo FROM users WHERE password IS NOT NULL");
    for (const r of rows) {
      const pw = r.password;
      const algo = r.password_algo || '';

      // Case A: stored as base64 plaintext (legacy seeding)
      if (/^[A-Za-z0-9+\/]+=*$/.test(pw) && pw.length >= 8 && !pw.startsWith('$2a$') && algo !== 'argon2') {
        try {
          const decoded = Buffer.from(pw, 'base64').toString('utf8');
          if (decoded && decoded.length > 0) {
            const hash = await argon2.hash(decoded, { type: argon2.argon2id });
            await conn.query('UPDATE users SET password = ?, password_algo = ? WHERE id = ?', [hash, 'argon2', r.id]);
            console.log('Migrated user', r.id, 'to Argon2');
          }
        } catch (e) {
          console.warn('Could not decode/migrate user', r.id, e.message);
        }

      // Case B: already bcrypt hashed - mark algorithm but cannot rehash without plaintext.
      } else if (pw && pw.startsWith('$2a$') && algo !== 'argon2') {
        try {
          // mark as bcrypt so admin can plan migration (force reset or rehash on next login)
          if (algo !== 'bcrypt') {
            await conn.query('UPDATE users SET password_algo = ? WHERE id = ?', ['bcrypt', r.id]);
            console.log('Marked user', r.id, 'as bcrypt');
          }
        } catch (e) {
          console.warn('Could not mark user', r.id, e.message);
        }

      } else {
        // unknown or already Argon2
        if (algo === 'argon2') console.log('User', r.id, 'already using Argon2');
      }
    }
    console.log('Done.\nNote: bcrypt-hashed accounts require password reset or rehash on next login to fully migrate.');
  } catch (err) {
    console.error(err);
  } finally {
    await conn.end();
  }
})();
