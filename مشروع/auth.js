
// نظام تشفير بسيط
const SimpleCrypto = {
    encrypt: (text) => {
        return btoa(unescape(encodeURIComponent(text)));
    },
    decrypt: (encryptedText) => {
        try {
            return decodeURIComponent(escape(atob(encryptedText)));
        } catch (e) {
            console.error('خطأ في فك التشفير:', e);
            return '';
        }
    }
};

// إدارة الجلسة (تخزين مؤقت للمستخدم الحالي فقط)
const StorageManager = {
    getCurrentUser: () => {
        try {
            const user = sessionStorage.getItem('currentUser');
            return user ? JSON.parse(user) : null;
        } catch (error) {
            console.error('خطأ في قراءة بيانات المستخدم الحالي:', error);
            return null;
        }
    },
    
    saveCurrentUser: (user) => {
        try {
            const userWithoutPassword = { ...user };
            delete userWithoutPassword.password;
            sessionStorage.setItem('currentUser', JSON.stringify(userWithoutPassword));
            return true;
        } catch (error) {
            console.error('خطأ في حفظ بيانات المستخدم الحالي:', error);
            return false;
        }
    },
    
    clearCurrentUser: () => {
        try {
            sessionStorage.removeItem('currentUser');
            return true;
        } catch (error) {
            console.error('خطأ في مسح بيانات المستخدم الحالي:', error);
            return false;
        }
    }
};

// إدارة المصادقة
const AuthManager = {


    // تسجيل الدخول عبر الباكـاند
    login: async (username, password) => {
        // حاول الاتصال بالباكـاند أولاً
        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                // حفظ المستخدم بدون كلمة المرور
                const user = data.user;
                StorageManager.saveCurrentUser(user);
                return { success: true, message: data.message || 'تم تسجيل الدخول بنجاح', user };
            }
            // إذا الخادم أرجع خطأ، سنستخدم رسالة الخطأ إن وُجدت
            return { success: false, message: data && data.message ? data.message : 'فشل تسجيل الدخول (الخادم)' };
        } catch (err) {
            // فشل الاتصال بالباكـاند
            return { success: false, message: 'تعذر الاتصال بالخادم' };
        }
    },

    // تسجيل الخروج
    logout: () => {
        const cleared = StorageManager.clearCurrentUser();
        if (cleared) {
            window.location.href = 'login.html';
        }
    },

    // التسجيل عبر الباكـاند
    register: async (userData) => {
        // تحقق تماثل كلمات المرور مبكراً
        if (userData.password !== userData.confirmPassword) return { success: false, message: "كلمات المرور غير متطابقة" };
        // حاول التسجيل عبر API
        try {
            const res = await fetch('/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: userData.username, password: userData.password, grade: userData.grade })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                return { success: true, message: data.message || 'تم إنشاء الحساب بنجاح' };
            }
            return { success: false, message: data && data.message ? data.message : 'فشل التسجيل (الخادم)' };
        } catch (err) {
            // فشل الاتصال بالباكـاند
            return { success: false, message: 'تعذر الاتصال بالخادم' };
        }
    },

    // التحقق من حالة تسجيل الدخول
    checkAuth: () => {
        return StorageManager.getCurrentUser();
    },

    // التحقق من الصلاحيات
    hasPermission: (requiredRole) => {
        const user = StorageManager.getCurrentUser();
        if (!user) return false;
        
        const roles = { 'student': 1, 'teacher': 2, 'admin': 3 };
        return roles[user.role] >= roles[requiredRole];
    }
};

// تهيئة الصفحة
document.addEventListener('DOMContentLoaded', function() {
    // إعداد مستمعي الأحداث
    setupEventListeners();
    
    // التحقق من المصادقة وإعادة التوجيه إذا لزم الأمر
    checkAuthAndRedirect();
});

// إعداد مستمعي الأحداث
function setupEventListeners() {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const passwordToggle = document.getElementById('passwordToggle');
    const confirmPasswordToggle = document.getElementById('confirmPasswordToggle');
    
    // تبديل عرض كلمة المرور
    if (passwordToggle) {
        passwordToggle.addEventListener('click', function() {
            togglePasswordVisibility('password', this);
        });
    }
    
    if (confirmPasswordToggle) {
        confirmPasswordToggle.addEventListener('click', function() {
            togglePasswordVisibility('confirmPassword', this);
        });
    }
    
    // نموذج تسجيل الدخول
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleLogin();
        });
    }
    
    // نموذج التسجيل
    if (registerForm) {
        registerForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleRegister();
        });
    }
}

// تبديل عرض كلمة المرور
function togglePasswordVisibility(inputId, button) {
    const passwordInput = document.getElementById(inputId);
    const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
    passwordInput.setAttribute('type', type);
    button.innerHTML = type === 'password' ? '<i class="fas fa-eye"></i>' : '<i class="fas fa-eye-slash"></i>';
}

// معالجة تسجيل الدخول
async function handleLogin() {
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const errorMessage = document.getElementById('errorMessage');
    const successMessage = document.getElementById('successMessage');
    
    if (!username || !password) {
        showMessage(errorMessage, 'يرجى ملء جميع الحقول');
        return;
    }
    
    const result = await AuthManager.login(username, password);
    
    if (result.success) {
        showMessage(successMessage, result.message);
        errorMessage.style.display = 'none';
        
        // إعادة التوجيه بعد ثانية واحدة
        setTimeout(() => {
            window.location.href = 'indks.html';
        }, 1000);
    } else {
        showMessage(errorMessage, result.message);
        successMessage.style.display = 'none';
    }
}

// معالجة التسجيل
async function handleRegister() {
    const username = document.getElementById('username').value.trim();
    const grade = document.getElementById('grade').value;
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    const errorMessage = document.getElementById('errorMessage');
    const successMessage = document.getElementById('successMessage');
    
    if (!username || !grade || !password || !confirmPassword) {
        showMessage(errorMessage, 'يرجى ملء جميع الحقول');
        return;
    }
    
    const userData = {
        username: username,
        grade: grade,
        password: password,
        confirmPassword: confirmPassword
    };
    
    const result = await AuthManager.register(userData);
    
    if (result.success) {
        showMessage(successMessage, result.message);
        errorMessage.style.display = 'none';
        
        // إعادة التوجيه بعد ثانيتين
        setTimeout(() => {
            window.location.href = 'login.html';
        }, 2000);
    } else {
        showMessage(errorMessage, result.message);
        successMessage.style.display = 'none';
    }
}

// عرض الرسائل
function showMessage(element, message) {
    if (element) {
        element.textContent = message;
        element.style.display = 'block';
    }
}

// التحقق من المصادقة وإعادة التوجيه
function checkAuthAndRedirect() {
    const currentUser = AuthManager.checkAuth();
    const currentPage = window.location.pathname.split('/').pop();
    
    // إذا كان المستخدم مسجل الدخول وهو في صفحات التسجيل، إعادة التوجيه
    if (currentUser && (currentPage === 'login.html' || currentPage === 'register.html')) {
        window.location.href = 'indks.html';
        return;
    }
    
    // إذا لم يكن المستخدم مسجل الدخول وهو في الصفحة الرئيسية، إعادة التوجيه
    if (!currentUser && currentPage === 'indks.html') {
        window.location.href = 'login.html';
        return;
    }
}

// convenience global function used by admin page
function logout() { AuthManager.logout(); }
