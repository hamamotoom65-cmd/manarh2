# Simple Backend (خلفية بسيطة)

هذا مجلد اختياري يحتوي على باكـاند بسيط يعتمد على ملف JSON كقاعدة بيانات لتجربة نقاط نهاية API محلية.

نقاط النهاية المتاحة:
- `GET /api/health` — اختبار الحالة
- `GET /api/users` — استرجاع قائمة المستخدمين (بدون كلمات المرور)
- `POST /api/register` — إنشاء حساب جديد. جسم الطلب: `{ username, password, grade }`
- `POST /api/login` — تسجيل الدخول. جسم الطلب: `{ username, password }`
 - `GET /api/content` — استرجاع محتوى المنصة (lessons, exams, grammarRules). يمكن تمرير `?gradeId=` أو `?grade=` لتصفية المحتوى حسب الصف/الصف الدراسي. هذا المحتوى محفوظ هنا كنسخة مرجعية ولا يُستخدم تلقائياً في الواجهة ما لم يتم ربطها صراحة.

MySQL (اختياري)
-----------------
إذا أردت تشغيل نسخة MySQL بدلاً من ملف `db.json` كمصدر مرجعي، يوجد ملفان في `backend/mysql`:

- `schema.sql` — مخطط الجداول (users, grammar_rules, exams, exam_questions, lessons, lesson_questions, user_stats) مع توسعات حديثة لدعم المرونة (timestamps, soft delete، جداول `roles`, `media`, `tags`, `content_media`, `question_options`). كما تمت إضافة جداول إدارة وصلاحيات وتدقيق: `permissions`, `role_permissions`, `audit_log`, `content_versions`, `settings`.
- `seed.sql` — بيانات ابتدائية (المستخدمون الافتراضيون، القواعد، الامتحانات، الحصص، خيارات الأسئلة، الوسائط، الصلاحيات وخرائط الوسائط).
- `admin.sql` — triggers وstored procedures لمراقبة التعديلات عبر `audit_log` وتخزين الإصدارات في `content_versions`. ملاحظة: استخدم المتغير الجلسي `@current_user` لتعيين معرف المستخدم الذي يقوم بالإجراء قبل تنفيذ الاستدعاءات الإدارية (مثلاً: `SET @current_user = 1;`).

استيراد:

```bash
mysql -u root -p education_app < backend/mysql/schema.sql
mysql -u root -p education_app < backend/mysql/seed.sql
mysql -u root -p education_app < backend/mysql/admin.sql
```

إذا رغبت بترحيل المحتوى من `db.json` تلقائيًا إلى MySQL، يمكنك استخدام: `npm run migrate` (يقرأ `backend/db.json` ويملأ الجداول).

يوجد أيضاً ملف `backend/.env.mysql.example` لتهيئة اتصال قاعدة البيانات عند كتابة سكربت خادم يستخدم MySQL.

ترحيل محتوى `db.json` إلى MySQL (اختياري):
1. انسخ `backend/.env.mysql.example` إلى `.env` وملأ بيانات الاتصال
2. من داخل مجلد `backend` نفّذ:
```bash
npm install
npm run migrate
```

# Password migration (Argon2id)
To migrate legacy seeded/base64 passwords to Argon2id, run:

```bash
npm run hash:passwords
```

Note: bcrypt-hashed passwords cannot be re-hashed without the plaintext; require password reset or rehash on next login to fully migrate these accounts.

سيقوم السكربت بقراءة `backend/db.json` وإدخال القيم إلى الجداول المعرفة في `schema.sql`.

ملاحظات حول الواجهة و`CORS`
---------------------------
تتواصل واجهة المستخدم الآن مباشرة مع نقاط نهاية الـ API في الباكـاند (`/api/*`). لتجربة محلية سهلة، يُفضَّل تقديم ملفات الواجهة عبر خادم ثابت (مثل `npx http-server`) بدل فتح ملفات `file://` لأن المتصفحات تمنع طلبات `fetch` عبر مصادر مختلفة بدون CORS.

- شغّل الخادم وأداه:

```bash
# من داخل المجلد backend
npm install
npm run start:mysql

# في مجلد المشروع (لتوفير ملفات الواجهة)
npx http-server -p 8080 .
# ثم افتح http://localhost:8080/login.html
```

الخادم يسمح بطلبات CORS لذا يمكن الواجهة استدعاءه من خادم ثابت محلي. الواجهة الآن تجلب المحتوى عبر `GET /api/content` وتطلب إحصائيات المستخدم عبر `GET /api/users/:id/stats` (يُمرّر `X-User-Id` أو يستخدم `currentUser.id`).
ملاحظة حول كلمات المرور:
- إذا استوردت `seed.sql` مباشرة، فقد تحتوي كلمات المرور على قيم Base64 (مثل YWRtaW4xMjM=). لتأمينها، شغّل:

```bash
npm run hash:passwords
```

سيقوم هذا السكربت بتحويل كلمات المرور المشفرة بصيغة Base64 إلى قيم `bcrypt` آمنة.

بدلاً من استخدام `db.json`، يوجد أيضاً خادم بديل يعتمد على MySQL (`server.mysql.js`). لتشغيله بعد تهيئة `.env`:

```bash
npm install
npm run migrate   # يستورد البيانات من db.json إلى MySQL
npm run start:mysql
```

أو تشغيل الخادم الافتراضي الذي يستخدم `db.json`:

```bash
npm install
npm start
```

Admin usage and testing tips:
- For administrative requests use the `X-User-Id` HTTP header or `?userId=` query parameter to identify the acting user during development. For example, to create a lesson as admin:

```bash
curl -X POST http://localhost:3001/api/lessons \
  -H "Content-Type: application/json" \
  -H "X-User-Id: 1" \
  -d '{"title":"New Lesson","description":"..."}'
```

- Triggers and stored procedures in `admin.sql` rely on the session variable `@current_user`. The server sets that automatically on endpoints that modify content (when `X-User-Id` is provided). Use a dedicated DB connection per request and avoid executing user-supplied SQL on the same connection to prevent variable tampering. The server uses parameterized queries (prepared statements) and validates inputs before storing them.

Submission and admin stats endpoints:
- `POST /api/exams/:id/submit` — submit an exam result (authenticated via `X-User-Id`). Requires the user account to be verified. Body: `{ answers: [{ question_id|q_index, answer }] }`. The server computes correct/incorrect/score/percentage server-side (do not send client-computed results).

Notes:
- `POST /api/exams` and `POST /api/lessons` now accept optional `grade_id` to assign content to a specific grade. Similarly, `PUT /api/exams/:id` and `PUT /api/lessons/:id` accept `grade_id` to change assignment.
- `POST /api/lessons/:id/submit` — submit a lesson result. Body: `{ answers: [{ question_id|q_index, answer }] }`. The server computes results server-side.
- `GET /api/admin/aggregated-stats` — admin-only (permission `view_stats`) returns `userAggregates` and `globalAggregates`.
- `GET /api/admin/activity?limit=100` — admin-only returns recent `user_activity` rows.

Grade / class separation endpoints:
- `GET /api/grades` — list grades/classes.
- `POST /api/grades` — admin (permission `manage_content`) create a grade. Body: `{ name, code, description }`.
- `PUT /api/grades/:id` — admin update a grade. Body: `{ name, code, description }`.
- `DELETE /api/grades/:id` — admin delete a grade.

Account verification endpoints:
- `POST /api/register` — now accepts optional `email`. If provided, a `verificationToken` is returned (dev only) and `is_verified` is set to `0` until verified.
- `POST /api/users/:id/send-verification` — send (generate) a verification token for a user (returns token in dev).
- `POST /api/users/verify` — verify account by token. Body: `{ token }`

الملاحظات:
- هذا حل تعليمي وبسيط ولا يُستخدم في الإنتاج. الكلمات السرية الآن مخزّنة باستخدام `bcrypt` (مستحسن). إذا استوردت بيانات تحتوي كلمات سر بصيغة Base64، شغّل `npm run hash:passwords` لتحويلها إلى `bcrypt`.
- لم أعدّل أي ملف من الواجهة؛ الواجهة الحالية تعمل محليًا بدون باكـاند، وتستطيع الاتصال بهذا الخادم اختياريًا.
