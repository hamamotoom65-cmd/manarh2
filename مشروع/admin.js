// Admin frontend logic for managing grades and content
document.addEventListener('DOMContentLoaded', async () => {
  const user = AuthManager.checkAuth();
  if (!user || user.role !== 'admin') {
    alert('تحتاج لصلاحية المسؤول للوصول إلى لوحة الإدارة');
    window.location.href = 'indks.html';
    return;
  }
  document.getElementById('userName').textContent = `${user.username} (${user.role})`;
  await loadGrades();

  document.getElementById('addGradeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('gradeName').value.trim();
    const code = document.getElementById('gradeCode').value.trim();
    const desc = document.getElementById('gradeDesc').value.trim();
    if (!name) return alert('الاسم مطلوب');
    const res = await fetch('/api/grades', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User-Id': user.id }, body: JSON.stringify({ name, code, description: desc }) });
    if (res.ok) {
      alert('تمت إضافة الصف');
      document.getElementById('addGradeForm').reset();
      await loadGrades();
    } else {
      const e = await res.json().catch(() => ({}));
      alert('خطأ: ' + (e.message || res.statusText));
    }
  });

  // tabs
  document.getElementById('tab-grades').addEventListener('click', () => showTab('grades'));
  document.getElementById('tab-stats').addEventListener('click', () => showTab('stats'));
  document.getElementById('tab-users').addEventListener('click', () => showTab('users'));
  // preload stats/users if admin
  await loadAggregatedStats();
  await loadRecentActivity();
  await loadUsers();
  await loadGrammarRules();
  await loadGlobalRuleStats();

  // grammar create form
  document.getElementById('addGrammarForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('grammarName').value.trim();
    if (!name) return alert('الاسم مطلوب');
    const res = await fetch('/api/grammar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User-Id': AuthManager.checkAuth().id }, body: JSON.stringify({ name }) });
    if (res.ok) { alert('تمت الإضافة'); document.getElementById('grammarName').value = ''; await loadGrammarRules(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
  });

});

async function loadGrades() {
  const res = await fetch('/api/grades');
  const list = document.getElementById('gradesList');
  list.innerHTML = '';
  let grades;
  if (res.ok) {
    grades = await res.json();
  } else {
    // استخدم seed كـ fallback إن لم يكن الخادم متاحاً
    grades = window.SEED && Array.isArray(window.SEED.grades) ? window.SEED.grades : [];
  }
  if (!grades.length) return list.textContent = 'لا توجد صفوف بعد';
  grades.forEach(g => {
    const div = document.createElement('div');
    div.className = 'admin-grade';
    div.innerHTML = `<strong>${g.name}</strong> <small>${g.code || ''}</small>
      <div class="admin-actions">
        <button onclick="editGrade(${g.id}, '${escapeHtml(g.name)}', '${escapeHtml(g.code||'')}', '${escapeHtml(g.description||'')}')">تعديل</button>
        <button onclick="deleteGrade(${g.id})">حذف</button>
        <button onclick="viewGradeContent(${g.id})">عرض المحتوى</button>
      </div>`;
    list.appendChild(div);
  });
}

function escapeHtml(s) { return String(s).replace(/'/g, "\\'").replace(/\"/g, '\\"'); }

// helper to extract youtube id
function parseYouTubeId(url) {
  if (!url) return null;
  const m = url.match(/(?:v=|\/embed\/|youtu\.be\/|\/v\/)([A-Za-z0-9_-]{5,})/);
  return m ? m[1] : null;
}

async function editGrade(id, name, code, desc) {
  const newName = prompt('الاسم', name) || name;
  const newCode = prompt('الكود', code) || code;
  const newDesc = prompt('الوصف', desc) || desc;
  const user = AuthManager.checkAuth();
  const res = await fetch(`/api/grades/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-User-Id': user.id }, body: JSON.stringify({ name: newName, code: newCode, description: newDesc }) });
  if (res.ok) { alert('تم التحديث'); await loadGrades(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function deleteGrade(id) {
  if (!confirm('هل أنت متأكد من حذف هذا الصف؟')) return;
  const user = AuthManager.checkAuth();
  const res = await fetch(`/api/grades/${id}`, { method: 'DELETE', headers: { 'X-User-Id': user.id } });
  if (res.ok) { alert('تم الحذف'); await loadGrades(); document.getElementById('gradeContentArea').innerHTML = ''; } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function viewGradeContent(gradeId) {
  const res = await fetch(`/api/content?gradeId=${gradeId}`);
  const area = document.getElementById('gradeContentArea');
  if (!res.ok) return area.textContent = 'خطأ في جلب المحتوى';
  const data = await res.json();
  let html = `<h3>محتوى الصف</h3>`;
  html += `<h4>الامتحانات <button onclick="openExamEditor(null, ${gradeId})">إضافة امتحان</button></h4>`;
  if (data.exams && data.exams.length) {
    html += '<ul>' + data.exams.map(e => {
      const linkedLesson = (data.lessons||[]).find(l => l.id === e.lesson_id);
      return `<li>${e.title} (${e.subject}) ${linkedLesson?`<em>مرتبط بالحصة: ${linkedLesson.title}</em>`:''} <button onclick="openExamEditor(${e.id}, ${gradeId})">تعديل</button> <button onclick="deleteExam(${e.id})">حذف</button></li>`;
    }).join('') + '</ul>';
  } else html += '<p>لا توجد امتحانات</p>';
  html += `<h4>الحصص <button onclick="openLessonEditor(null, ${gradeId})">إضافة حصة</button></h4>`;
  html += `<div style="margin-top:10px"><button onclick="viewGradeStats(${gradeId})">عرض إحصاءات الصف</button></div>`;
  if (data.lessons && data.lessons.length) {
    html += '<ul>' + data.lessons.map(l => {
      const rule = (data.grammarRules||[]).find(r => r.id === l.rule_id);
      return `<li>${l.title} (${l.subject}) ${rule?`<em>قاعدة الحصة: ${rule.name}</em>`:''} <button onclick="openLessonEditor(${l.id}, ${gradeId})">تعديل</button> <button onclick="deleteLesson(${l.id})">حذف</button></li>`;
    }).join('') + '</ul>';
  } else html += '<p>لا توجد حصص</p>';
  area.innerHTML = html;
}

// Show aggregated stats for a specific grade
async function viewGradeStats(gradeId) {
  const area = document.getElementById('gradeContentArea');
  area.innerHTML = 'جارٍ جلب الإحصاءات...';
  const res = await fetch(`/api/admin/grade-stats?gradeId=${gradeId}`, { headers: { 'X-User-Id': AuthManager.checkAuth().id } });
  if (!res.ok) return area.textContent = 'خطأ في جلب الإحصاءات';
  const data = await res.json();
  if (!data.success) return area.textContent = 'تعذر الحصول على الإحصاءات';
  let html = `<h3>إحصاءات الصف (المعرف: ${gradeId}) - عدد المستخدمين: ${data.totalUsers}</h3>`;
  html += '<table class="admin-table"><thead><tr><th>القاعدة</th><th>محاولات صحيحة</th><th>محاولات خاطئة</th><th>النسبة الصحيحة</th><th>أشخاص حلوا صح</th><th>أشخاص حلوا خطأ</th></tr></thead><tbody>';
  (data.rules || []).forEach(r => {
    html += `<tr><td>${r.name}</td><td>${r.total_correct}</td><td>${r.total_incorrect}</td><td>${r.correct_pct}%</td><td>${r.users_correct}</td><td>${r.users_incorrect}</td></tr>`;
  });
  html += '</tbody></table>';
  area.innerHTML = html;
}

// Grammar list management UI
async function loadGrammarRules() {
  const area = document.getElementById('grammarList');
  const res = await fetch('/api/grammar');
  let rules = [];
  if (res.ok) {
    rules = await res.json();
  } else {
    rules = window.SEED && Array.isArray(window.SEED.grammarRules) ? window.SEED.grammarRules : [];
  }
  if (!rules.length) return area.textContent = 'لا توجد تصنيفات';
  const list = document.createElement('div');
  list.className = 'grammar-list';
  rules.forEach(r => {
    const row = document.createElement('div');
    row.className = 'grammar-row';
    row.innerHTML = `<strong>${r.name}</strong> <div class="admin-actions"><button onclick="editGrammar(${r.id}, '${escapeHtml(r.name)}')">تعديل</button> <button onclick="deleteGrammar(${r.id})">حذف</button></div>`;
    list.appendChild(row);
  });
  area.innerHTML = '';
  area.appendChild(list);
}

async function editGrammar(id, currentName) {
  const name = prompt('اسم التصنيف', currentName) || currentName;
  if (!name) return alert('الاسم مطلوب');
  const res = await fetch(`/api/grammar/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-User-Id': AuthManager.checkAuth().id }, body: JSON.stringify({ name }) });
  if (res.ok) { alert('تم التحديث'); await loadGrammarRules(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function deleteGrammar(id) {
  if (!confirm('هل تريد حذف التصنيف؟')) return;
  const res = await fetch(`/api/grammar/${id}`, { method: 'DELETE', headers: { 'X-User-Id': AuthManager.checkAuth().id } });
  if (res.ok) { alert('تم الحذف'); await loadGrammarRules(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

// Lesson editor
async function openLessonEditor(lessonId, gradeId) {
  const grRes = await fetch('/api/grammar');
  const grammar = grRes.ok ? await grRes.json() : (window.SEED ? window.SEED.grammarRules : []);
  let initial = { title: '', subject: '', level: '', duration: '', teacher: '', videoId: '', description: '', questions: [] };
  if (lessonId) {
    const res = await fetch('/api/content');
    const data = await res.json();
    const l = (data.lessons || []).find(x => x.id === lessonId);
    if (l) initial = l;
  }

  const formHtml = `
    <div class="editor">
      <label>العنوان: <input id="editorTitle" value="${(initial.title||'').replace(/"/g,'&quot;')}"></label>
      <label>المادة: <input id="editorSubject" value="${(initial.subject||'').replace(/"/g,'&quot;')}"></label>
      <label>المستوى: <input id="editorLevel" value="${(initial.level||'').replace(/"/g,'&quot;')}"></label>
      <label>المدة: <input id="editorDuration" value="${initial.duration||''}"></label>
      <label>المدرس: <input id="editorTeacher" value="${(initial.teacher||'').replace(/"/g,'&quot;')}"></label>
      <label>قاعدة الحصة: <select id="editorRule"><option value="">--لا توجد--</option></select></label>
      <label>رابط YouTube أو videoId: <input id="editorVideo" value="${initial.videoId||initial.video_id||''}"></label>
      <label>الوصف: <textarea id="editorDesc">${(initial.description||'').replace(/</g,'&lt;')}</textarea></label>
      <div id="questionsWrapper">${buildQuestionsEditor(initial.questions)}</div>
      <div style="margin-top:10px"><button id="saveLessonBtn">حفظ</button> <button id="cancelLessonBtn">إلغاء</button></div>
    </div>`;

  const area = document.getElementById('gradeContentArea');
  area.innerHTML = formHtml;
  // populate rule selects
  document.querySelectorAll('.q-rule').forEach(sel => {
    sel.innerHTML = grammar.map(g => `<option value="${g.id}">${g.name}</option>`).join('');
  });
  // populate lesson-level rule select
  const lessonRuleSelect = document.getElementById('editorRule');
  if (lessonRuleSelect) lessonRuleSelect.innerHTML = '<option value="">--لا توجد--</option>' + grammar.map(g=>`<option value="${g.id}">${g.name}</option>`).join('');
  if (initial.rule_id || initial.ruleId) lessonRuleSelect.value = initial.rule_id || initial.ruleId;

  document.querySelectorAll('.q-item').forEach((el, idx) => {
    const q = initial.questions[idx] || {};
    el.querySelector('.q-type').value = q.type || 'multiple-choice';
    // set rule select to current rule for this question
    const ruleSel = el.querySelector('.q-rule'); if (ruleSel) ruleSel.value = q.ruleId || q.rule_id || '';
    el.querySelector('.q-remove').addEventListener('click', () => { el.remove(); });
  });

  document.getElementById('addQuestionBtn').addEventListener('click', () => {
    const wrapper = document.getElementById('questionsEditor');
    const idx = wrapper.children.length;
    const div = document.createElement('div');
    div.className = 'q-item';
    div.setAttribute('data-idx', idx);
    div.innerHTML = `<label>السؤال: <input class="q-text"></label><label>النوع: <select class="q-type"><option value="multiple-choice">Multiple Choice</option><option value="true-false">True/False</option><option value="multiple-answer">Multiple Answer</option><option value="matching">Matching</option></select></label><label>الاختيارات (مفصولة بـ ,): <input class="q-options"></label><label>الإجابة (أو الإجابات مفصولة بـ ,): <input class="q-answer"></label><label>تصنيف القاعدة: <select class="q-rule">${grammar.map(g=>`<option value="${g.id}">${g.name}</option>`).join('')}</select></label><button type="button" class="q-remove">إزالة السؤال</button>`;
    div.querySelector('.q-remove').addEventListener('click', () => div.remove());
    wrapper.appendChild(div);
  });

  document.getElementById('cancelLessonBtn').addEventListener('click', () => viewGradeContent(gradeId));
  document.getElementById('saveLessonBtn').addEventListener('click', async () => {
    const title = document.getElementById('editorTitle').value.trim();
    const subject = document.getElementById('editorSubject').value.trim();
    const level = document.getElementById('editorLevel').value.trim();
    const duration = document.getElementById('editorDuration').value.trim();
    const teacher = document.getElementById('editorTeacher').value.trim();
    const videoRaw = document.getElementById('editorVideo').value.trim();
    const videoId = parseYouTubeId(videoRaw) || videoRaw;
    const description = document.getElementById('editorDesc').value.trim();

    const qEls = Array.from(document.querySelectorAll('.q-item'));
    const questions = qEls.map(el => {
      const text = el.querySelector('.q-text').value.trim();
      const type = el.querySelector('.q-type').value;
      const options = (el.querySelector('.q-options').value || '').split(',').map(s=>s.trim()).filter(Boolean);
      const answerRaw = el.querySelector('.q-answer').value || '';
      const answer = type === 'multiple-answer' ? answerRaw.split(',').map(s=>s.trim()).filter(Boolean) : answerRaw.trim();
      const ruleId = parseInt(el.querySelector('.q-rule').value,10) || null;
      return { q: text, options: options.length?options:null, answer: Array.isArray(answer)?answer:(answer||null), ruleId };
    }).filter(q=>q.q);

    const lessonRule = parseInt(document.getElementById('editorRule').value,10) || null;

    const body = { title, subject, level, duration, teacher, video_id: videoId, description, grade_id: gradeId, rule_id: lessonRule, questions };
    const method = lessonId ? 'PUT' : 'POST';
    const url = lessonId ? `/api/lessons/${lessonId}` : '/api/lessons';
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-User-Id': AuthManager.checkAuth().id }, body: JSON.stringify(body) });
    if (res.ok) { alert('تم حفظ الحصة'); viewGradeContent(gradeId); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
  });
}

async function deleteLesson(id) {
  if (!confirm('هل تريد حذف الحصة؟')) return;
  const res = await fetch(`/api/lessons/${id}`, { method: 'DELETE', headers: { 'X-User-Id': AuthManager.checkAuth().id } });
  if (res.ok) { alert('تم الحذف'); location.reload(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

// Exam/Lesson editor modal (simple inline form)
function buildQuestionsEditor(questions = []) {
  let html = '<div id="questionsEditor">';
  questions.forEach((q, idx) => {
    html += `<div class="q-item" data-idx="${idx}">`;
    html += `<label>السؤال: <input class="q-text" value="${(q.question||q.q||'').replace(/"/g,'&quot;')}"></label>`;
    html += `<label>النوع: <select class="q-type"><option value="multiple-choice">Multiple Choice</option><option value="true-false">True/False</option><option value="multiple-answer">Multiple Answer</option><option value="matching">Matching</option></select></label>`;
    html += `<label>الاختيارات (مفصولة بـ ,): <input class="q-options" value="${q.options ? q.options.join(',') : ''}"></label>`;
    html += `<label>الإجابة (أو الإجابات مفصولة بـ ,): <input class="q-answer" value="${Array.isArray(q.answer) ? q.answer.join(',') : (q.answer||q.answers||'')}"></label>`;
    html += `<label>تصنيف القاعدة: <select class="q-rule"></select></label>`;
    html += `<button type="button" class="q-remove">إزالة السؤال</button>`;
    html += `</div>`;
  });
  html += '</div>';
  html += '<button type="button" id="addQuestionBtn">إضافة سؤال</button>';
  return html;
}

async function openExamEditor(examId, gradeId) {
  // fetch grammar list
  const grRes = await fetch('/api/grammar');
  const grammar = grRes.ok ? await grRes.json() : (window.SEED ? window.SEED.grammarRules : []);

  let initial = { title: '', subject: '', date: '', duration: '', questions: [] };
  if (examId) {
    const res = await fetch('/api/content'); // heavy but simple: we'll search exam
    const data = await res.json();
    const ex = (data.exams || []).find(e => e.id === examId);
    if (ex) initial = ex;
  }

  const formHtml = `
    <div class="editor">
      <label>ربط بالحصة: <select id="editorLesson"><option value="">--لا ربط--</option></select></label>
      <label>العنوان: <input id="editorTitle" value="${(initial.title||'').replace(/"/g,'&quot;')}"></label>
      <label>المادة: <input id="editorSubject" value="${(initial.subject||'').replace(/"/g,'&quot;')}"></label>
      <label>التاريخ: <input id="editorDate" type="date" value="${initial.date||''}"></label>
      <label>المدة: <input id="editorDuration" value="${initial.duration||''}"></label>
      <div id="questionsWrapper">${buildQuestionsEditor(initial.questions)}</div>
      <div style="margin-top:10px"><button id="saveExamBtn">حفظ</button> <button id="cancelExamBtn">إلغاء</button></div>
    </div>`;

  const area = document.getElementById('gradeContentArea');
  area.innerHTML = formHtml;

  // populate lesson select (in same grade)
  const content = await fetch(`/api/content?gradeId=${gradeId}`).then(r=>r.ok?r.json():{lessons:[]}).catch(()=>({lessons:[] }));
  const lessonSelect = document.getElementById('editorLesson');
  if (lessonSelect) {
    lessonSelect.innerHTML = '<option value="">--لا ربط--</option>' + (content.lessons||[]).map(l => `<option value="${l.id}">${l.title}</option>`).join('');
    if (initial.lesson_id || initial.lessonId) lessonSelect.value = initial.lesson_id || initial.lessonId;
  }

  // populate rule selects
  document.querySelectorAll('.q-rule').forEach(sel => {
    sel.innerHTML = grammar.map(g => `<option value="${g.id}">${g.name}</option>`).join('');
  });

  // set types and remove handlers
  document.querySelectorAll('.q-item').forEach((el, idx) => {
    const q = initial.questions[idx] || {};
    el.querySelector('.q-type').value = q.type || (q.type||'multiple-choice');
    const ruleSel = el.querySelector('.q-rule'); if (ruleSel) ruleSel.value = q.ruleId || q.rule_id || '';
    el.querySelector('.q-remove').addEventListener('click', () => { el.remove(); });
  });

  document.getElementById('addQuestionBtn').addEventListener('click', () => {
    const wrapper = document.getElementById('questionsEditor');
    const idx = wrapper.children.length;
    const div = document.createElement('div');
    div.className = 'q-item';
    div.setAttribute('data-idx', idx);
    div.innerHTML = `<label>السؤال: <input class="q-text"></label><label>النوع: <select class="q-type"><option value="multiple-choice">Multiple Choice</option><option value="true-false">True/False</option><option value="multiple-answer">Multiple Answer</option><option value="matching">Matching</option></select></label><label>الاختيارات (مفصولة بـ ,): <input class="q-options"></label><label>الإجابة (أو الإجابات مفصولة بـ ,): <input class="q-answer"></label><label>تصنيف القاعدة: <select class="q-rule">${grammar.map(g=>`<option value="${g.id}">${g.name}</option>`).join('')}</select></label><button type="button" class="q-remove">إزالة السؤال</button>`;
    div.querySelector('.q-remove').addEventListener('click', () => div.remove());
    wrapper.appendChild(div);
  });

  document.getElementById('cancelExamBtn').addEventListener('click', () => viewGradeContent(gradeId));
  document.getElementById('saveExamBtn').addEventListener('click', async () => {
    const title = document.getElementById('editorTitle').value.trim();
    const subject = document.getElementById('editorSubject').value.trim();
    const date = document.getElementById('editorDate').value || null;
    const duration = document.getElementById('editorDuration').value.trim();
    const qEls = Array.from(document.querySelectorAll('.q-item'));
    const questions = qEls.map(el => {
      const text = el.querySelector('.q-text').value.trim();
      const type = el.querySelector('.q-type').value;
      const options = (el.querySelector('.q-options').value || '').split(',').map(s=>s.trim()).filter(Boolean);
      const answerRaw = el.querySelector('.q-answer').value || '';
      const answer = type === 'multiple-answer' ? answerRaw.split(',').map(s=>s.trim()).filter(Boolean) : answerRaw.trim();
      const ruleId = parseInt(el.querySelector('.q-rule').value,10) || null;
      return { type, question: text, options: options.length?options:null, answer: Array.isArray(answer)?answer:(answer||null), ruleId };
    }).filter(q=>q.question);

    const body = { title, subject, date, duration, grade_id: gradeId, questions };
    const lessonSel = document.getElementById('editorLesson'); if (lessonSel) body.lesson_id = lessonSel.value ? parseInt(lessonSel.value,10) : null;
    const method = examId ? 'PUT' : 'POST';
    const url = examId ? `/api/exams/${examId}` : '/api/exams';
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-User-Id': AuthManager.checkAuth().id }, body: JSON.stringify(body) });
    if (res.ok) { alert('تم حفظ الامتحان'); viewGradeContent(gradeId); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
  });
}


// Admin stats and users
async function loadAggregatedStats() {
  const res = await fetch('/api/admin/aggregated-stats', { headers: { 'X-User-Id': AuthManager.checkAuth().id } });
  const area = document.getElementById('aggregatedArea');
  if (!res.ok) return area.textContent = 'تعذر جلب الإحصائيات';
  const data = await res.json();
  let html = '<h3>Global Aggregates</h3>';
  html += '<ul>' + (data.globalAggregates || []).map(g => `<li>${g.key}: ${JSON.stringify(g.value)}</li>`).join('') + '</ul>';
  html += '<h3>User Aggregates</h3>';
  html += '<table class="admin-table"><thead><tr><th>User ID</th><th>Correct</th><th>Incorrect</th><th>Points</th><th>Actions</th></tr></thead><tbody>';
  (data.userAggregates || []).forEach(u => {
    html += `<tr><td>${u.user_id}</td><td>${u.total_correct}</td><td>${u.total_incorrect}</td><td>${u.total_points}</td><td><button onclick="editUserAggregates(${u.user_id})">تعديل</button></td></tr>`;
  });
  html += '</tbody></table>';
  area.innerHTML = html;
}

async function loadGlobalRuleStats() {
  const area = document.getElementById('globalRuleStatsArea');
  const res = await fetch('/api/admin/global-rule-stats', { headers: { 'X-User-Id': AuthManager.checkAuth().id } });
  if (!res.ok) return area.textContent = 'تعذر جلب إحصاءات القواعد العامة';
  const data = await res.json();
  if (!data.success) return area.textContent = 'تعذر جلب الإحصاءات';
  let html = '<h3>إحصاءات القواعد (عالمية)</h3>';
  html += '<table class="admin-table"><thead><tr><th>القاعدة</th><th>محاولات صحيحة</th><th>محاولات خاطئة</th><th>النسبة الصحيحة</th><th>أشخاص حلوا صح</th><th>أشخاص حلوا خطأ</th></tr></thead><tbody>';
  (data.rules || []).forEach(r => {
    html += `<tr><td>${r.name}</td><td>${r.total_correct}</td><td>${r.total_incorrect}</td><td>${r.correct_pct}%</td><td>${r.users_correct}</td><td>${r.users_incorrect}</td></tr>`;
  });
  html += '</tbody></table>';
  area.innerHTML = html;
}

async function loadRecentActivity() {
  const res = await fetch('/api/admin/activity?limit=100', { headers: { 'X-User-Id': AuthManager.checkAuth().id } });
  const area = document.getElementById('activityArea');
  if (!res.ok) return area.textContent = 'تعذر جلب السجل';
  const rows = await res.json();
  let html = '<ul>' + rows.map(r => `<li>[${r.created_at}] User:${r.user_id} ${r.action} ${r.table_name} id=${r.row_id}</li>`).join('') + '</ul>';
  area.innerHTML = html;
}

async function editUserAggregates(userId) {
  const correct = parseInt(prompt('إجمالي الإجابات الصحيحة (current):'), 10);
  const incorrect = parseInt(prompt('إجمالي الإجابات الخاطئة (current):'), 10);
  const points = parseInt(prompt('إجمالي النقاط:'), 10);
  if (isNaN(correct) || isNaN(incorrect) || isNaN(points)) return alert('قيمة غير صحيحة');
  const res = await fetch(`/api/admin/user-aggregates/${userId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-User-Id': AuthManager.checkAuth().id }, body: JSON.stringify({ total_correct: correct, total_incorrect: incorrect, total_points: points }) });
  if (res.ok) { alert('تم التحديث'); await loadAggregatedStats(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function loadUsers() {
  const res = await fetch('/api/users');
  const area = document.getElementById('usersArea');
  if (!res.ok) return area.textContent = 'تعذر جلب المستخدمين';
  const users = await res.json();
  let html = '<table class="admin-table"><thead><tr><th>ID</th><th>Username</th><th>Grade</th><th>Role</th><th>Actions</th></tr></thead><tbody>';
  users.forEach(u => {
    html += `<tr><td>${u.id}</td><td>${u.username}</td><td>${u.grade || ''}</td><td>${u.role}</td><td><button onclick="changeRole(${u.id})">تغيير صلاحية</button> <button onclick="deleteUser(${u.id})">حذف</button></td></tr>`;
  });
  html += '</tbody></table>';
  area.innerHTML = html;
}

async function changeRole(userId) {
  const roleId = parseInt(prompt('أدخل role_id الجديد:'), 10);
  if (isNaN(roleId)) return alert('قيمة غير صحيحة');
  const res = await fetch(`/api/users/${userId}/role`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-User-Id': AuthManager.checkAuth().id }, body: JSON.stringify({ role_id: roleId }) });
  if (res.ok) { alert('تم التحديث'); await loadUsers(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function deleteUser(userId) {
  if (!confirm('هل أنت متأكد من حذف المستخدم (soft-delete)؟')) return;
  const res = await fetch(`/api/users/${userId}`, { method: 'DELETE', headers: { 'X-User-Id': AuthManager.checkAuth().id } });
  if (res.ok) { alert('تم الحذف'); await loadUsers(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function createExam(gradeId) {
  const title = prompt('عنوان الامتحان') || '';
  if (!title) return;
  const subject = prompt('المادة') || '';
  const date = prompt('التاريخ (YYYY-MM-DD)', '') || null;
  const duration = prompt('المدة (مثال: 30 دقيقة)', '') || null;
  const user = AuthManager.checkAuth();
  const res = await fetch('/api/exams', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User-Id': user.id }, body: JSON.stringify({ title, subject, date, duration, grade_id: gradeId }) });
  if (res.ok) { alert('تم إنشاء الامتحان'); viewGradeContent(gradeId); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function editExam(id) {
  const title = prompt('عنوان الامتحان الجديد') || null;
  if (!title) return;
  const subject = prompt('المادة') || null;
  const date = prompt('التاريخ (YYYY-MM-DD)') || null;
  const duration = prompt('المدة') || null;
  const grade_id = prompt('رقم الصف (grade_id) (اتركه فارغًا لعدم التغيير)') || undefined;
  const user = AuthManager.checkAuth();
  const body = { title, subject, date, duration };
  if (grade_id) body.grade_id = parseInt(grade_id, 10);
  const res = await fetch(`/api/exams/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-User-Id': user.id }, body: JSON.stringify(body) });
  if (res.ok) { alert('تم التحديث'); location.reload(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function deleteExam(id) {
  if (!confirm('هل تريد حذف هذا الامتحان؟')) return;
  const user = AuthManager.checkAuth();
  const res = await fetch(`/api/exams/${id}`, { method: 'DELETE', headers: { 'X-User-Id': user.id } });
  if (res.ok) { alert('تم الحذف'); location.reload(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function createLesson(gradeId) {
  const title = prompt('عنوان الحصة') || '';
  if (!title) return;
  const subject = prompt('المادة') || '';
  const level = prompt('المستوى') || '';
  const duration = prompt('المدة') || '';
  const teacher = prompt('اسم المدرس') || '';
  const video_id = prompt('معرف الفيديو (YouTube)') || '';
  const description = prompt('الوصف') || '';
  const user = AuthManager.checkAuth();
  const res = await fetch('/api/lessons', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User-Id': user.id }, body: JSON.stringify({ title, subject, level, duration, teacher, video_id, description, grade_id: gradeId }) });
  if (res.ok) { alert('تم إنشاء الحصة'); viewGradeContent(gradeId); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function editLesson(id) {
  const title = prompt('عنوان الحصة الجديد') || null;
  if (!title) return;
  const subject = prompt('المادة') || null;
  const level = prompt('المستوى') || null;
  const duration = prompt('المدة') || null;
  const teacher = prompt('اسم المدرس') || null;
  const video_id = prompt('معرف الفيديو') || null;
  const description = prompt('الوصف') || null;
  const grade_id = prompt('رقم الصف (grade_id) (اتركه فارغًا لعدم التغيير)') || undefined;
  const user = AuthManager.checkAuth();
  const body = { title, subject, level, duration, teacher, video_id, description };
  if (grade_id) body.grade_id = parseInt(grade_id, 10);
  const res = await fetch(`/api/lessons/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-User-Id': user.id }, body: JSON.stringify(body) });
  if (res.ok) { alert('تم التحديث'); location.reload(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

async function deleteLesson(id) {
  if (!confirm('هل تريد حذف هذه الحصة؟')) return;
  const user = AuthManager.checkAuth();
  const res = await fetch(`/api/lessons/${id}`, { method: 'DELETE', headers: { 'X-User-Id': user.id } });
  if (res.ok) { alert('تم الحذف'); location.reload(); } else { const e = await res.json().catch(()=>({})); alert('خطأ: '+(e.message||res.statusText)); }
}

