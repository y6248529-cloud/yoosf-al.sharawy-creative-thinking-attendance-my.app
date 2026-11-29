import { loginStudent, loginAdmin } from "./auth.js";
import { initializeAdmin, adminLogout } from "./admin.js";
import {
  setCurrentStudent,
  getCurrentStudent,
  clearCurrentStudent
} from "./student.js";

// عناصر الصفحة
const loginForm = document.getElementById("loginForm");
const adminForm = document.getElementById("adminLogin");
const app = document.getElementById("app");
const loginSection = document.getElementById("loginSection");
const loginMessage = document.getElementById("loginMessage");
const adminMessage = document.getElementById("adminMessage");
const logoutButton = document.getElementById("logoutButton");
const adminLogoutButton = document.getElementById("adminLogoutButton");

// التنقل بين الشاشات (لازم تتحط على window لأن الأزرار بتناديها من HTML)
function showScreen(screenId) {
  ["accountScreen", "studentScreen", "adminScreen"].forEach((id) => {
    document.getElementById(id)?.classList.add("hidden");
  });
  document.getElementById(screenId)?.classList.remove("hidden");
}
window.showScreen = showScreen;

function showMessage(element, message, type = "error") {
  if (!element) return;
  element.textContent = message;
  element.className = `message ${type}`;
  element.style.display = "block";
}

function hideMessage(element) {
  if (!element) return;
  element.textContent = "";
  element.style.display = "none";
}

function showLogin() {
  if (loginSection) loginSection.style.display = "block";
  if (app) app.style.display = "none";
}

function showApp() {
  if (loginSection) loginSection.style.display = "none";
  if (app) app.style.display = "block";
}

function renderStudent(student) {
  const name = document.getElementById("studentName");
  const code = document.getElementById("studentCodeDisplay");
  const nid = document.getElementById("studentNationalId");

  if (name) name.textContent = student.full_name || student.name || "";
  if (code) code.textContent = student.student_code || "";
  if (nid) nid.textContent = student.national_id || "";
}

// تسجيل دخول الطالب
async function handleLogin(event) {
  event.preventDefault();
  hideMessage(loginMessage);

  const nationalId = document.getElementById("nationalId")?.value.trim();
  const studentCode = document.getElementById("studentCode")?.value.trim();

  if (!nationalId || !studentCode) {
    showMessage(loginMessage, "من فضلك أدخل الرقم القومي وكود الطالب");
    return;
  }

  if (!/^\d{14}$/.test(nationalId)) {
    showMessage(loginMessage, "الرقم القومي يجب أن يتكون من 14 رقمًا");
    return;
  }

  const btn = loginForm.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = "جاري تسجيل الدخول...";

  try {
    const result = await loginStudent(nationalId, studentCode);

    if (!result.success || !result.student) {
      showMessage(loginMessage, result.message || "بيانات تسجيل الدخول غير صحيحة");
      return;
    }

    setCurrentStudent(result.student);
    renderStudent(result.student);
    showApp();

  } catch (error) {
    console.error("Login error:", error);
    showMessage(loginMessage, "حدث خطأ أثناء تسجيل الدخول. حاول مرة أخرى.");
  } finally {
    btn.disabled = false;
    btn.textContent = "تسجيل الدخول";
  }
}

// تسجيل دخول الأدمن
async function handleAdminLogin(event) {
  event.preventDefault();
  hideMessage(adminMessage);

  const username = document.getElementById("adminUsername").value;
  const password = document.getElementById("adminPassword").value;

  const btn = adminForm.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = "جاري التحقق...";

  try {
    const result = await loginAdmin(username, password);

    if (!result.success) {
      showMessage(adminMessage, result.message);
      return;
    }

    // نخفي شاشات الدخول ونعرض لوحة الأدمن اللي جوه index.html
    hideMessage(adminMessage);
    if (loginSection) loginSection.style.display = "none";
    if (app) app.style.display = "none";
    document.querySelector(".container")?.classList.add("wide");

    const opened = await initializeAdmin();

    if (!opened) {
      // لو اللوحة معرفتش تفتح نرجّع شاشة الدخول مع رسالة
      if (loginSection) loginSection.style.display = "block";
      document.querySelector(".container")?.classList.remove("wide");
      showMessage(adminMessage, "تعذر فتح لوحة الأدمن، راجع الصلاحيات.");
    }

  } catch (error) {
    console.error(error);
    showMessage(adminMessage, "حدث خطأ أثناء تسجيل الدخول. حاول مرة أخرى.");
  } finally {
    btn.disabled = false;
    btn.textContent = "دخول الأدمن";
  }
}

function handleLogout() {
  clearCurrentStudent();
  showLogin();
  showScreen("accountScreen");
  loginForm?.reset();
}

function checkStudentSession() {
  const student = getCurrentStudent();

  if (student) {
    renderStudent(student);
    showApp();
  } else {
    showLogin();
  }
}

loginForm?.addEventListener("submit", handleLogin);
adminForm?.addEventListener("submit", handleAdminLogin);
logoutButton?.addEventListener("click", handleLogout);
adminLogoutButton?.addEventListener("click", adminLogout);

document.addEventListener("DOMContentLoaded", checkStudentSession);