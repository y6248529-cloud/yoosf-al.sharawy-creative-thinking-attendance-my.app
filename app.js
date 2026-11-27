import { supabase } from "./config.js";
import { loginStudent } from "./auth.js";
import {
  setCurrentStudent,
  getCurrentStudent,
  clearCurrentStudent
} from "./student.js";

// عناصر الصفحة
const loginForm = document.getElementById("loginForm");
const app = document.getElementById("app");
const loginSection = document.getElementById("loginSection");
const loginMessage = document.getElementById("loginMessage");
const logoutButton = document.getElementById("logoutButton");

// عرض رسالة
function showMessage(element, message, type = "error") {
  if (!element) return;

  element.textContent = message;
  element.className = `message ${type}`;
  element.style.display = "block";
}

// إخفاء رسالة
function hideMessage(element) {
  if (!element) return;

  element.textContent = "";
  element.style.display = "none";
}

// إظهار شاشة تسجيل الدخول
function showLogin() {
  if (loginSection) loginSection.style.display = "block";
  if (app) app.style.display = "none";
}

// إظهار التطبيق
function showApp() {
  if (loginSection) loginSection.style.display = "none";
  if (app) app.style.display = "block";
}

// تحديث بيانات الطالب
function renderStudent(student) {
  const studentName = document.getElementById("studentName");
  const studentCode = document.getElementById("studentCodeDisplay");
  const studentNationalId = document.getElementById("studentNationalId");

  if (studentName) {
    studentName.textContent = student.full_name || student.name || "";
  }

  if (studentCode) {
    studentCode.textContent = student.student_code || "";
  }

  if (studentNationalId) {
    studentNationalId.textContent =
      student.national_id || "";
  }
}

// تسجيل الدخول
async function handleLogin(event) {
  event.preventDefault();

  hideMessage(loginMessage);

  const nationalId =
    document.getElementById("nationalId")?.value.trim();

  const studentCode =
    document.getElementById("studentCode")?.value.trim();

  if (!nationalId || !studentCode) {
    showMessage(
      loginMessage,
      "من فضلك أدخل الرقم القومي وكود الطالب"
    );
    return;
  }

  if (!/^\d{14}$/.test(nationalId)) {
    showMessage(
      loginMessage,
      "الرقم القومي يجب أن يتكون من 14 رقمًا"
    );
    return;
  }

  const submitButton = loginForm?.querySelector(
    'button[type="submit"]'
  );

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "جاري تسجيل الدخول...";
  }

  try {
    const result = await loginStudent(
      nationalId,
      studentCode
    );

    if (!result || !result.success || !result.student) {
      showMessage(
        loginMessage,
        result?.message || "بيانات تسجيل الدخول غير صحيحة"
      );
      return;
    }

    setCurrentStudent(result.student);

    renderStudent(result.student);
    showApp();

  } catch (error) {
    console.error("Login error:", error);

    showMessage(
      loginMessage,
      "حدث خطأ أثناء تسجيل الدخول. حاول مرة أخرى."
    );

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "تسجيل الدخول";
    }
  }
}

// تسجيل الخروج
function handleLogout() {
  clearCurrentStudent();
  showLogin();

  if (loginForm) {
    loginForm.reset();
  }
}

// التأكد من وجود جلسة طالب
function checkStudentSession() {
  const student = getCurrentStudent();

  if (student) {
    renderStudent(student);
    showApp();
  } else {
    showLogin();
  }
}

// ربط الأحداث
if (loginForm) {
  loginForm.addEventListener("submit", handleLogin);
}

if (logoutButton) {
  logoutButton.addEventListener("click", handleLogout);
}

// تشغيل التطبيق
document.addEventListener("DOMContentLoaded", () => {
  checkStudentSession();
});

console.log("Application initialized");