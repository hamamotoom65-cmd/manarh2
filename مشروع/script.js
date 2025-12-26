
// بيانات القواعد النحوية (قابلة للاستبدال بواسطة الخادم)
let grammarRules = [
    { id: 1, name: "المضارع البسيط" },
    { id: 2, name: "المضارع المستمر" },
    { id: 3, name: "الماضي البسيط" },
    { id: 4, name: "الماضي المستمر" },
    { id: 5, name: "أدوات التعريف" },
    { id: 6, name: "الصفات والظروف" },
    { id: 7, name: "ضمائر الملكية" },
    { id: 8, name: "أزمنة المضارع التام" },
    { id: 9, name: "الجمل الشرطية" },
    { id: 10, name: "المبني للمجهول" }
];

// بيانات الإحصائيات للغة الإنجليزية
let englishStats = {
    total: {
        correct: 0,
        incorrect: 0
    },
    grammarRules: grammarRules.map(rule => ({
        id: rule.id,
        name: rule.name,
        correct: 0,
        incorrect: 0
    }))
};

// بيانات الامتحانات — تُجلب من الخادم عبر `/api/content`
let examsData = [];

// بيانات الحصص (قابلة للاستبدال بواسطة الخادم)
let lessonsData = [];

// حاول الحصول على المحتوى من الخادم (الخادم هو مصدر الحقيقة)
async function loadContentFromServer() {
    try {
        const res = await fetch('/api/content');
        if (!res.ok) throw new Error('الخادم أعاد خطأ عند جلب المحتوى');
        const data = await res.json();
        if (data) {
            if (Array.isArray(data.grammarRules)) grammarRules = data.grammarRules;
            if (Array.isArray(data.exams)) examsData = data.exams;
            if (Array.isArray(data.lessons)) lessonsData = data.lessons;
        }
    } catch (err) {
        // فشل الاتصال أو خطأ الخادم — استخدم بيانات الـ seed إن وُجدت
        console.error('تعذر جلب المحتوى من الخادم. استخدام بيانات seed إن وُجدت:', err.message);
        if (window.SEED) {
            if (Array.isArray(window.SEED.grammarRules)) grammarRules = window.SEED.grammarRules;
            if (Array.isArray(window.SEED.exams)) examsData = window.SEED.exams;
            if (Array.isArray(window.SEED.lessons)) lessonsData = window.SEED.lessons;
        } else {
            // إذا لا توجد بيانات seed، افرغ المحتوى لنعرض حالة فارغة
            grammarRules = [];
            examsData = [];
            lessonsData = [];
        }
    }
}

// المتغيرات العامة
let currentExam = null;
let currentLesson = null;

// إدارة التخزين للإحصائيات
const StatsManager = {
    // تحميل إحصائيات المستخدم من الخادم
    loadUserStats: async () => {
        try {
            const currentUser = AuthManager.checkAuth();
            if (!currentUser) return false;

            // حاول جلب الإحصائيات من الخادم فقط
            try {
                const res = await fetch(`/api/users/${currentUser.id}/stats`, { headers: { 'X-User-Id': currentUser.id } });
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.success && data.stats) {
                        englishStats = data.stats;
                        return true;
                    }
                } else {
                    console.warn('الخادم رد بحالة غير متوقعة عند جلب الإحصائيات:', res.status);
                }
            } catch (err) {
                console.error('تعذر جلب إحصائيات المستخدم من الخادم:', err.message);
            }

            // لا نستخدم التخزين المحلي كـ fallback — نترك الإحصائيات فارغة
            return false;
        } catch (error) {
            console.error('خطأ في تحميل إحصائيات المستخدم:', error);
            return false;
        }
    },

    // حفظ إحصائيات المستخدم على الخادم
    saveUserStats: async () => {
        try {
            const currentUser = AuthManager.checkAuth();
            if (!currentUser) return false;
            const res = await fetch(`/api/users/${currentUser.id}/stats`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-User-Id': currentUser.id },
                body: JSON.stringify({ stats: englishStats })
            });
            if (!res.ok) throw new Error('failed to save stats');
            const data = await res.json();
            return data && data.success;
        } catch (error) {
            console.error('خطأ في حفظ إحصائيات المستخدم على الخادم:', error);
            return false;
        }
    }
};

// تهيئة التطبيق
document.addEventListener('DOMContentLoaded', async function() {
    // التحقق من المصادقة
    if (!AuthManager.checkAuth()) {
        window.location.href = 'login.html';
        return;
    }

    // حاول جلب المحتوى من الخادم أولاً
    await loadContentFromServer();

    // تحميل إحصائيات المستخدم
    await StatsManager.loadUserStats();

    // إعداد التطبيق
    setupNavigation();
    renderExams();
    renderLessons();
    updateStatsDisplay();
    displayUserInfo();
});

// إعداد التنقل بين الأقسام
function setupNavigation() {
    const navLinks = document.querySelectorAll('.nav-link');
    const sections = document.querySelectorAll('.section');
    
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            
            // إزالة النشاط من جميع الروابط والأقسام
            navLinks.forEach(l => l.classList.remove('active'));
            sections.forEach(s => s.classList.remove('active'));
            
            // إضافة النشاط للرابط والقسم المحدد
            this.classList.add('active');
            const sectionId = this.getAttribute('data-section');
            document.getElementById(sectionId).classList.add('active');
        });
    });
}

// عرض معلومات المستخدم
function displayUserInfo() {
    const currentUser = AuthManager.checkAuth();
    const userBar = document.getElementById('userBar');
    const userName = document.getElementById('userName');
    
    const adminLink = document.getElementById('adminLink');
    if (currentUser) {
        if (userBar) userBar.style.display = 'flex';
        if (userName) userName.textContent = `مرحباً، ${currentUser.username} (${currentUser.grade})`;
        if (adminLink) adminLink.style.display = (currentUser.role === 'admin') ? 'inline-block' : 'none';
    } else {
        if (userBar) userBar.style.display = 'none';
        if (adminLink) adminLink.style.display = 'none';
    }
}

// عرض الامتحانات
function renderExams() {
    const container = document.getElementById('examsContainer');
    if (!container) return;
    
    container.innerHTML = '';
    
    examsData.forEach(exam => {
        const card = document.createElement('div');
        card.className = 'card';
        card.setAttribute('data-exam-id', exam.id);
        
        const lessonLink = exam.lesson_id || exam.lessonId || null;
        const linkedLesson = lessonLink ? lessonsData.find(l => l.id === lessonLink) : null;
        card.innerHTML = `
            <div class="card-content">
                <h3 class="card-title">${exam.title}</h3>
                <p class="card-desc">${exam.subject}</p>
                ${linkedLesson ? `<div class="meta-badge"><i class="fas fa-link"></i><span>مرتبط بالحصة: ${linkedLesson.title}</span></div>` : ''}
                <div class="card-meta">
                    <div class="meta-badge">
                        <i class="fas fa-calendar"></i>
                        <span>${exam.date}</span>
                    </div>
                    <div class="meta-badge">
                        <i class="fas fa-clock"></i>
                        <span>${exam.duration}</span>
                    </div>
                    <div class="meta-badge">
                        <i class="fas fa-question-circle"></i>
                        <span>${exam.questions.length} أسئلة</span>
                    </div>
                </div>
            </div>
        `;
        
        card.addEventListener('click', () => {
            openExam(exam);
        });
        
        container.appendChild(card);
    });
}

// فتح صفحة الامتحان
function openExam(exam) {
    currentExam = exam;
    const examsContainer = document.getElementById('examsContainer');
    const examDetailPage = document.getElementById('examDetailPage');
    
    if (!examsContainer || !examDetailPage) return;
    
    examsContainer.style.display = 'none';
    examDetailPage.style.display = 'block';
    
    let examHTML = `
        <button class="back-button" onclick="goBackToExams()">
            <i class="fas fa-arrow-right"></i> العودة إلى الامتحانات
        </button>
        
        <div class="exam-header">
            <h1 class="exam-title">${exam.title}</h1>
            <div class="exam-meta">
                <div class="meta-badge">
                    <i class="fas fa-book"></i>
                    <span>${exam.subject}</span>
                </div>
                <div class="meta-badge">
                    <i class="fas fa-calendar"></i>
                    <span>${exam.date}</span>
                </div>
                <div class="meta-badge">
                    <i class="fas fa-clock"></i>
                    <span>${exam.duration}</span>
                </div>
                <div class="meta-badge">
                    <i class="fas fa-question-circle"></i>
                    <span>${exam.questions.length} أسئلة</span>
                </div>
            </div>
        </div>
        
        <div class="exam-instructions">
            <h3>تعليمات الامتحان:</h3>
            <ul>
                <li>اقرأ كل سؤال بعناية قبل الإجابة</li>
                <li>يحتوي الامتحان على ${exam.questions.length} أسئلة</li>
                <li>مدة الامتحان: ${exam.duration}</li>
                <li>اضغط على زر "تسليم الإجابات" عند الانتهاء</li>
            </ul>
        </div>
        
        <div class="exam-questions-container">
    `;
    
    // إضافة الأسئلة
    exam.questions.forEach((q, index) => {
        const ruleName = q.ruleId ? grammarRules.find(r => r.id === q.ruleId)?.name : "غير مصنف";
        
        examHTML += `<div class="question">`;
        examHTML += `<span class="question-type">${ruleName}</span>`;
        examHTML += `<h3>${index + 1}. ${q.question}</h3>`;
        
        if (q.type === "multiple-choice") {
            examHTML += `<div class="options">`;
            q.options.forEach(opt => {
                examHTML += `
                    <div class="option">
                        <input type="radio" name="q${index}" id="q${index}_${opt}" value="${opt}">
                        <label for="q${index}_${opt}">${opt}</label>
                    </div>
                `;
            });
            examHTML += `</div>`;
        }
        else if (q.type === "true-false") {
            examHTML += `<div class="true-false-options">`;
            q.options.forEach(opt => {
                examHTML += `
                    <button type="button" class="true-false-btn" data-question="${index}" data-value="${opt}">${opt}</button>
                `;
            });
            examHTML += `</div>`;
        }
        else if (q.type === "multiple-answer") {
            examHTML += `<div class="options">`;
            q.options.forEach(opt => {
                examHTML += `
                    <div class="option">
                        <input type="checkbox" name="q${index}" id="q${index}_${opt}" value="${opt}">
                        <label for="q${index}_${opt}">${opt}</label>
                    </div>
                `;
            });
            examHTML += `</div>`;
        }
        else if (q.type === "matching") {
            examHTML += `<div class="matching-question">`;
            q.pairs.forEach((pair, pairIndex) => {
                examHTML += `
                    <div class="matching-item">
                        <span>${pair.left}</span>
                        <select name="q${index}_${pairIndex}">
                            <option value="">-- اختر --</option>
                            ${q.options.map(opt => `<option value="${opt}">${opt}</option>`).join('')}
                        </select>
                    </div>
                `;
            });
            examHTML += `</div>`;
        }
        
        examHTML += `</div>`;
    });
    
    examHTML += `
        </div>
        
        <div class="exam-actions">
            <button class="exam-btn exam-btn-primary" onclick="submitExam(${exam.id})">
                <i class="fas fa-paper-plane"></i> تسليم الإجابات
            </button>
            <button class="exam-btn exam-btn-secondary" onclick="goBackToExams()">
                <i class="fas fa-times"></i> إلغاء
            </button>
        </div>
        
        <div class="result" id="examResult"></div>
    `;
    
    examDetailPage.innerHTML = examHTML;
    
    // إضافة مستمعي الأحداث لأزرار الصح/خطأ
    const trueFalseButtons = examDetailPage.querySelectorAll('.true-false-btn');
    trueFalseButtons.forEach(btn => {
        btn.addEventListener('click', function() {
            const questionIndex = this.getAttribute('data-question');
            const allButtons = examDetailPage.querySelectorAll(`.true-false-btn[data-question="${questionIndex}"]`);
            
            allButtons.forEach(b => b.classList.remove('selected'));
            this.classList.add('selected');
        });
    });
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// العودة إلى قائمة الامتحانات
function goBackToExams() {
    const examsContainer = document.getElementById('examsContainer');
    const examDetailPage = document.getElementById('examDetailPage');
    
    if (!examsContainer || !examDetailPage) return;
    
    examDetailPage.style.display = 'none';
    examsContainer.style.display = 'grid';
    
    examsContainer.scrollIntoView({ behavior: 'smooth' });
}

// تسليم إجابات الامتحان
async function submitExam(examId) {
    const exam = examsData.find(e => e.id === examId);
    if (!exam) return;
    
    let score = 0;
    let resultsHTML = '';
    
    exam.questions.forEach((q, index) => {
        let userAnswer;
        let isCorrect = false;
        
        if (q.type === "multiple-choice") {
            const selected = document.querySelector(`input[name="q${index}"]:checked`);
            userAnswer = selected ? selected.value : '';
            isCorrect = userAnswer === q.answer;
        }
        else if (q.type === "true-false") {
            const selectedBtn = document.querySelector(`.true-false-btn[data-question="${index}"].selected`);
            userAnswer = selectedBtn ? selectedBtn.getAttribute('data-value') : '';
            isCorrect = userAnswer === q.answer;
        }
        else if (q.type === "multiple-answer") {
            const selected = Array.from(document.querySelectorAll(`input[name="q${index}"]:checked`))
                                .map(input => input.value);
            userAnswer = selected.join(', ');
            isCorrect = arraysEqual(selected.sort(), q.answers.sort());
        }
        else if (q.type === "matching") {
            // هذا النوع يحتاج إلى معالجة خاصة
            isCorrect = true; // لنقم بتخطي التقييم للمطابقة في هذا المثال
        }
        
        if (isCorrect) {
            score++;
            if (q.ruleId) {
                const rule = englishStats.grammarRules.find(r => r.id === q.ruleId);
                if (rule) {
                    rule.correct++;
                    englishStats.total.correct++;
                }
            }
            resultsHTML += `<p><i class="fas fa-check" style="color: #2ecc71;"></i> سؤال ${index + 1}: إجابة صحيحة!</p>`;
        } else {
            if (q.ruleId) {
                const rule = englishStats.grammarRules.find(r => r.id === q.ruleId);
                if (rule) {
                    rule.incorrect++;
                    englishStats.total.incorrect++;
                }
            }
            resultsHTML += `<p><i class="fas fa-times" style="color: #f50057;"></i> سؤال ${index + 1}: الإجابة الصحيحة هي: ${q.type === "multiple-answer" ? q.answers.join(', ') : q.answer}</p>`;
        }
    });
    
    const percentage = Math.round((score / exam.questions.length) * 100);
    const resultDiv = document.getElementById('examResult');
    
    if (!resultDiv) return;
    
    resultDiv.className = percentage >= 70 ? 'result success' : 'result warning';
    resultDiv.innerHTML = percentage >= 70 ? 
        `<i class="fas fa-trophy"></i> مبروك! لقد أجبت بشكل صحيح على ${score} من ${exam.questions.length} أسئلة.` :
        `<i class="fas fa-redo"></i> لقد أجبت بشكل صحيح على ${score} من ${exam.questions.length} أسئلة. حاول مرة أخرى!`;
    
    // تحديث الإحصائيات
    updateStatsDisplay();
    await StatsManager.saveUserStats();
    
    // حاول إرسال بيانات التسليم إلى الخادم ليتم تسجيلها في قاعدة البيانات
    try {
        const currentUser = AuthManager.checkAuth();
        if (currentUser) {
            const submissionBody = {
                correct_count: score,
                incorrect_count: (exam.questions.length - score),
                score: score,
                percentage: percentage,
                points: calculatePoints(score, exam.questions.length - score)
            };

            const res = await fetch(`/api/exams/${examId}/submit`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-User-Id': currentUser.id },
                body: JSON.stringify(submissionBody)
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                console.warn('فشل تسجيل تسليم الامتحان على الخادم', err);
            }
        }
    } catch (err) {
        console.error('خطأ أثناء إرسال تسليم الامتحان للخادم:', err);
    }
    
    // إضافة النتائج المفصلة
    const detailedResults = document.createElement('div');
    detailedResults.innerHTML = resultsHTML;
    detailedResults.style.marginTop = '20px';
    detailedResults.style.padding = '15px';
    detailedResults.style.backgroundColor = '#f8f9fa';
    detailedResults.style.borderRadius = '8px';
    
    resultDiv.appendChild(detailedResults);
    
    resultDiv.scrollIntoView({ behavior: 'smooth' });
}

// عرض الحصص
function renderLessons() {
    const container = document.getElementById('lessonsContainer');
    if (!container) return;
    
    container.innerHTML = '';
    
    lessonsData.forEach(lesson => {
        const card = document.createElement('div');
        card.className = 'card';
        card.setAttribute('data-lesson-id', lesson.id);
        
        card.innerHTML = `
            <div class="card-content">
                <div class="video-thumbnail" style="background-image: url('https://img.youtube.com/vi/${lesson.videoId}/maxresdefault.jpg');">
                    <div class="video-overlay">
                        <div class="play-btn">
                            <i class="fas fa-play"></i>
                        </div>
                    </div>
                </div>
                <div class="card-details">
                    <h3 class="card-title">${lesson.title}</h3>
                    <p class="card-desc">${lesson.description}</p>
                    ${ruleObj ? `<div class="meta-badge"><i class="fas fa-bookmark"></i><span>قاعدة: ${ruleObj.name}</span></div>` : ''}
                    <div class="card-meta">
                        <div class="meta-badge">
                            <i class="fas fa-book"></i>
                            <span>${lesson.subject}</span>
                        </div>
                        <div class="meta-badge">
                            <i class="fas fa-clock"></i>
                            <span>${lesson.duration}</span>
                        </div>
                        <div class="meta-badge">
                            <i class="fas fa-user-graduate"></i>
                            <span>${lesson.level}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        card.addEventListener('click', () => {
            openLesson(lesson);
        });
        
        container.appendChild(card);
    });
}

// فتح صفحة الحصة
function openLesson(lesson) {
    currentLesson = lesson;
    const lessonsContainer = document.getElementById('lessonsContainer');
    const lessonDetailPage = document.getElementById('lessonDetailPage');
    
    if (!lessonsContainer || !lessonDetailPage) return;
    
    lessonsContainer.style.display = 'none';
    lessonDetailPage.style.display = 'block';
    
    let lessonHTML = `
        <button class="back-button" onclick="goBackToLessons()">
            <i class="fas fa-arrow-right"></i> العودة إلى الحصص
        </button>
        
        <div class="lesson-header">
            <h1 class="lesson-title">${lesson.title}</h1>
            <div class="lesson-meta">
                <div class="meta-badge">
                    <i class="fas fa-book"></i>
                    <span>${lesson.subject}</span>
                </div>
                <div class="meta-badge">
                    <i class="fas fa-clock"></i>
                    <span>${lesson.duration}</span>
                </div>
                <div class="meta-badge">
                    <i class="fas fa-user-graduate"></i>
                    <span>${lesson.level}</span>
                </div>
                <div class="meta-badge">
                    <i class="fas fa-chalkboard-teacher"></i>
                    <span>${lesson.teacher}</span>
                </div>
            </div>
        </div>
        
        <div class="video-container">
            <iframe class="youtube-video" src="https://www.youtube.com/embed/${lesson.videoId}?rel=0" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        </div>
        
        <div class="questions-section">
            <h2>أسئلة التقييم</h2>
            <div class="question-counter">0/${lesson.questions.length} إجابة</div>
            <div class="progress-container">
                <div class="progress-bar" id="progressBar"></div>
            </div>
            <div id="lessonQuestionsContainer"></div>
            
            <div class="btn-group">
                <button class="submit-btn" onclick="checkLessonAnswers()">
                    <i class="fas fa-paper-plane"></i>
                    إرسال الإجابات
                </button>
                <button class="submit-btn retry-btn" onclick="resetQuiz()">
                    <i class="fas fa-redo"></i>
                    إعادة المحاولة
                </button>
            </div>
            
            <div class="result" id="lessonResult"></div>
        </div>
    `;
    
    lessonDetailPage.innerHTML = lessonHTML;
    renderLessonQuestions();
    updateLessonProgress();
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// عرض أسئلة الحصة
function renderLessonQuestions() {
    const questionsContainer = document.getElementById('lessonQuestionsContainer');
    if (!questionsContainer) return;
    
    questionsContainer.innerHTML = '';
    
    currentLesson.questions.forEach((item, index) => {
        const ruleName = item.ruleId ? grammarRules.find(r => r.id === item.ruleId)?.name : "غير مصنف";
        
        const questionDiv = document.createElement('div');
        questionDiv.className = 'question';
        
        let optionsHTML = '';
        item.options.forEach(opt => {
            optionsHTML += `
                <div class="option">
                    <input type="radio" name="q${index}" id="q${index}_${opt}" value="${opt}" onchange="updateLessonProgress()">
                    <label for="q${index}_${opt}">${opt}</label>
                </div>
            `;
        });
        
        questionDiv.innerHTML = `
            <span class="question-type">${ruleName}</span>
            <h3><span class="question-number">${index + 1}</span> ${item.q}</h3>
            <div class="options">
                ${optionsHTML}
            </div>
        `;
        questionsContainer.appendChild(questionDiv);
    });
}

// تحديث تقدم الحصة
function updateLessonProgress() {
    if (!currentLesson) return;
    
    const qList = currentLesson.questions;
    let answered = 0;
    
    qList.forEach((item, index) => {
        const selected = document.querySelector(`input[name="q${index}"]:checked`);
        if (selected) {
            answered++;
        }
    });
    
    const percentage = (answered / qList.length) * 100;
    const progressBar = document.getElementById('progressBar');
    const questionCounter = document.querySelector('.question-counter');
    
    if (progressBar) {
        progressBar.style.width = `${percentage}%`;
    }
    
    if (questionCounter) {
        questionCounter.textContent = `${answered}/${qList.length} إجابة`;
    }
}

// العودة إلى قائمة الحصص
function goBackToLessons() {
    const lessonsContainer = document.getElementById('lessonsContainer');
    const lessonDetailPage = document.getElementById('lessonDetailPage');
    
    if (!lessonsContainer || !lessonDetailPage) return;
    
    lessonDetailPage.style.display = 'none';
    lessonsContainer.style.display = 'grid';
    
    lessonsContainer.scrollIntoView({ behavior: 'smooth' });
}

// التحقق من إجابات الحصة
async function checkLessonAnswers() {
    if (!currentLesson) return;
    
    const qList = currentLesson.questions;
    let score = 0;
    let resultsHTML = '';
    
    qList.forEach((item, index) => {
        const selected = document.querySelector(`input[name="q${index}"]:checked`);
        if (selected && selected.value === item.answer) {
            score++;
            if (item.ruleId) {
                const rule = englishStats.grammarRules.find(r => r.id === item.ruleId);
                if (rule) {
                    rule.correct++;
                    englishStats.total.correct++;
                }
            }
            resultsHTML += `<p><i class="fas fa-check" style="color: #2ecc71;"></i> سؤال ${index + 1}: إجابة صحيحة!</p>`;
        } else {
            if (item.ruleId) {
                const rule = englishStats.grammarRules.find(r => r.id === item.ruleId);
                if (rule) {
                    rule.incorrect++;
                    englishStats.total.incorrect++;
                }
            }
            resultsHTML += `<p><i class="fas fa-times" style="color: #f50057;"></i> سؤال ${index + 1}: الإجابة الصحيحة هي: ${item.answer}</p>`;
        }
    });
    
    const percentage = Math.round((score / qList.length) * 100);
    const resultDiv = document.getElementById('lessonResult');
    
    if (!resultDiv) return;
    
    resultDiv.className = percentage >= 70 ? 'result success' : 'result warning';
    resultDiv.innerHTML = `
        <h3>نتيجة الاختبار</h3>
        ${percentage >= 70 ? 
            `<p><i class="fas fa-trophy"></i> مبروك! لقد أجبت بشكل صحيح على ${score} من ${qList.length} أسئلة.</p>` :
            `<p><i class="fas fa-redo"></i> لقد أجبت بشكل صحيح على ${score} من ${qList.length} أسئلة. حاول مرة أخرى!</p>`
        }
        <p>نسبة النجاح: ${percentage}%</p>
        <div class="detailed-results">
            ${resultsHTML}
        </div>
    `;
    
    // تحديث الإحصائيات
    updateStatsDisplay();
    await StatsManager.saveUserStats();

    // حاول إرسال بيانات تسليم الحصة إلى الخادم
    try {
        const currentUser = AuthManager.checkAuth();
        if (currentUser) {
            const submissionBody = {
                correct_count: score,
                incorrect_count: (qList.length - score),
                score: score,
                percentage: percentage,
                points: calculatePoints(score, qList.length - score)
            };

            const res = await fetch(`/api/lessons/${currentLesson.id}/submit`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-User-Id': currentUser.id },
                body: JSON.stringify(submissionBody)
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                console.warn('فشل تسجيل تسليم الحصة على الخادم', err);
            }
        }
    } catch (err) {
        console.error('خطأ أثناء إرسال تسليم الحصة للخادم:', err);
    }
    
    resultDiv.scrollIntoView({ behavior: 'smooth' });
}

// إعادة تعيين اختبار الحصة
function resetQuiz() {
    if (!currentLesson) return;
    
    const qList = currentLesson.questions;
    qList.forEach((item, index) => {
        const selected = document.querySelector(`input[name="q${index}"]:checked`);
        if (selected) {
            selected.checked = false;
        }
    });
    
    const resultDiv = document.getElementById('lessonResult');
    if (resultDiv) {
        resultDiv.innerHTML = '';
        resultDiv.className = 'result';
    }
    
    updateLessonProgress();
}

// حساب النقاط (الصحيحة - الخاطئة) مع التأكد من عدم كونها سالبة
function calculatePoints(correct, incorrect) {
    return Math.max(0, correct - incorrect);
}

// تحديث الإحصائيات العامة
function updateGeneralStats() {
    const totalCorrect = englishStats.total.correct;
    const totalIncorrect = englishStats.total.incorrect;
    const totalPoints = calculatePoints(totalCorrect, totalIncorrect);
    
    const totalPointsElement = document.getElementById('totalPoints');
    const totalCorrectElement = document.getElementById('totalCorrect');
    const totalIncorrectElement = document.getElementById('totalIncorrect');
    
    if (totalPointsElement) totalPointsElement.textContent = totalPoints;
    if (totalCorrectElement) totalCorrectElement.textContent = totalCorrect;
    if (totalIncorrectElement) totalIncorrectElement.textContent = totalIncorrect;
}

// تحديث جدول القواعد النحوية
function updateGrammarRulesTable() {
    const tableBody = document.getElementById('grammarRulesTable');
    if (!tableBody) return;
    
    tableBody.innerHTML = '';
    
    englishStats.grammarRules.forEach(rule => {
        const points = calculatePoints(rule.correct, rule.incorrect);
        const total = rule.correct + rule.incorrect;
        const correctPercentage = total > 0 ? Math.round((rule.correct / total) * 100) : 0;
        const incorrectPercentage = total > 0 ? Math.round((rule.incorrect / total) * 100) : 0;
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${rule.name}</td>
            <td>
                <div class="progress-cell">
                    <span>${rule.correct}</span>
                    <div class="progress-bar">
                        <div class="progress-fill correct-fill" style="width: ${correctPercentage}%"></div>
                    </div>
                    <span>${correctPercentage}%</span>
                </div>
            </td>
            <td>
                <div class="progress-cell">
                    <span>${rule.incorrect}</span>
                    <div class="progress-bar">
                        <div class="progress-fill incorrect-fill" style="width: ${incorrectPercentage}%"></div>
                    </div>
                    <span>${incorrectPercentage}%</span>
                </div>
            </td>
            <td><span class="points-badge">${points}</span></td>
        `;
        tableBody.appendChild(row);
    });
}

// تحديث جميع الإحصائيات
function updateStatsDisplay() {
    updateGeneralStats();
    updateGrammarRulesTable();
}

// دالة مساعدة لمقارنة المصفوفات
function arraysEqual(a, b) {
    if (!a || !b) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

// دالة تسجيل الخروج
function logout() {
    if (confirm('هل أنت متأكد من تسجيل الخروج؟')) {
        AuthManager.logout();
    }
}
