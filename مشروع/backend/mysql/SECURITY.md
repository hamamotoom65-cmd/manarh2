Database Security Recommendations

Priority: High

1) Password Hashing
- Use Argon2id (memory-hard) for all user passwords. We've added `argon2` to the project and a migration script (`hash-passwords.js`) that will migrate base64-plaintext seeded passwords to Argon2id.
- For existing bcrypt-hashed passwords, require password reset (or rehash on next successful login after verifying password) to complete migration to Argon2id.

2) Principle of Least Privilege
- Create separate DB users with minimal privileges. Example SQL (run as DBA):

```sql
CREATE USER 'app_readonly'@'127.0.0.1' IDENTIFIED BY 'strong-password';
GRANT SELECT ON education_app.* TO 'app_readonly'@'127.0.0.1';

CREATE USER 'app_writer'@'127.0.0.1' IDENTIFIED BY 'strong-password';
GRANT SELECT, INSERT ON education_app.* TO 'app_writer'@'127.0.0.1';
GRANT UPDATE (last_login) ON education_app.users TO 'app_writer'@'127.0.0.1';
-- limit UPDATE/DELETE privileges for app_writer; prefer stored procedures for sensitive DDL.

CREATE USER 'app_admin'@'127.0.0.1' IDENTIFIED BY 'strong-password';
GRANT ALL PRIVILEGES ON education_app.* TO 'app_admin'@'127.0.0.1';
```

- Do not run the application as root DB user.


3) Immutable Submissions
- Submissions are immutable: `exam_submissions` and `lesson_submissions` are rejected on UPDATE by triggers.
- Use admin stored procedures to correct or revert if necessary (audit log records changes).

4) Server-side Scoring
- The server now computes correctness, score, points and percentage from a submitted `answers` array; do not trust client-supplied computed values.

5) Audit & Aggregates
- `audit_log` has JSON validity checks and content versioning stored by triggers.
- Added `rule_aggregates` and `v_admin_rule_stats` view for robust per-rule/per-grade statistics; these are updated by server-side inserts + DB procedures.

6) Backups
- Automate encrypted backups (AES-256) stored off-host and to an immutable archive if possible.
- Encrypt the backup key using KMS (cloud) or an HSM.
- Store a retention policy and test restores regularly.

7) Misc
- Use TLS for DB connections in production.
- Keep separate environments for prod/test/dev.
- Limit access to `admin.sql` migration procedures and use roles for DDL.

See the repository README for notes on migrating and running the updated scripts.
