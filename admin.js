import { supabase } from "./config.js";

// ======================================
// إعدادات لوحة الإدارة
// ======================================

const ADMIN_NAMES = {
  primary: "يوسف طاهر الشعراوي",
  secondary: "د. السيد حراز"
};

let currentAdmin = null;

// ======================================
// عناصر واجهة الإدارة
// ======================================

const elements = {
  name: document.getElementById("adminName"),
  dashboard: document.getElementById("adminDashboard"),
  message: document.getElementById("adminMessage"),
  students: document.getElementById("studentsTable"),
  lectures: document.getElementById("lecturesList")
};

// ======================================
// رسائل لوحة الإدارة
// ======================================

function showMessage(message, type = "info") {
  if (!elements.message) {
    console.log(message);
    return;
  }

  elements.message.textContent = message;
  elements.message.dataset.type = type;
  elements.message.style.display = "block";
}

function clearMessage() {
  if (!elements.message) return;

  elements.message.textContent = "";
  elements.message.style.display = "none";
}

// ======================================
// التحقق من حساب الأدمن
// ======================================

export async function verifyAdmin() {
  try {
    const {
      data: { user },
      error: authError
    } = await supabase.auth.getUser();

    if (authError || !user) {
      currentAdmin = null;
      showMessage("يجب تسجيل الدخول أولاً", "error");
      return null;
    }

    const { data: admin, error } = await supabase
      .from("admin_profiles")
      .select(
        "id, user_id, full_name, role, permissions, is_active"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      console.error("Admin verification error:", error);
      currentAdmin = null;
      showMessage("تعذر التحقق من صلاحيات الأدمن", "error");
      return null;
    }

    if (!admin) {
      currentAdmin = null;
      showMessage("هذا الحساب ليس لديه صلاحية الإدارة", "error");
      return null;
    }

    const validRoles = ["super_admin", "admin"];

    if (!validRoles.includes(admin.role)) {
      currentAdmin = null;
      showMessage("نوع صلاحية الأدمن غير صحيح", "error");
      return null;
    }

    // الأسماء للتأكد من الحسابات المعتمدة وعرضها،
    // أما الصلاحيات الحقيقية فيجب فرضها في Supabase RLS.

    const allowedNames = [
      ADMIN_NAMES.primary,
      ADMIN_NAMES.secondary
    ];

    if (!allowedNames.includes(admin.full_name)) {
      currentAdmin = null;
      showMessage("حساب الإدارة غير معتمد", "error");
      return null;
    }

    if (
      admin.full_name === ADMIN_NAMES.primary &&
      admin.role !== "super_admin"
    ) {
      currentAdmin = null;
      showMessage("حساب الأدمن الأساسي يحتاج صلاحية super_admin", "error");
      return null;
    }

    currentAdmin = admin;

    if (elements.name) {
      elements.name.textContent = admin.full_name;
    }

    clearMessage();
    return admin;

  } catch (error) {
    console.error("Unexpected admin error:", error);
    currentAdmin = null;
    showMessage("حدث خطأ غير متوقع أثناء التحقق", "error");
    return null;
  }
}

// ======================================
// التحقق من الصلاحيات
// ======================================

export function hasPermission(admin, permission) {
  if (!admin) return false;

  if (admin.role === "super_admin") {
    return true;
  }

  if (!Array.isArray(admin.permissions)) {
    return false;
  }

  return admin.permissions.includes(permission);
}

// ======================================
// تحميل بيانات الطلاب
// ======================================

export async function loadStudents() {
  const admin = await verifyAdmin();

  if (!admin || !hasPermission(admin, "view_students")) {
    showMessage("ليس لديك صلاحية عرض الطلاب", "error");
    return [];
  }

  try {
    const { data, error } = await supabase
      .from("students")
      .select("id, full_name, student_code, phone")
      .order("full_name", { ascending: true });

    if (error) throw error;

    renderStudents(data || []);
    return data || [];

  } catch (error) {
    console.error("Load students error:", error);
    showMessage("تعذر تحميل قائمة الطلاب", "error");
    return [];
  }
}

// ======================================
// عرض الطلاب
// ======================================

function renderStudents(students) {
  if (!elements.students) return;

  elements.students.replaceChildren();

  students.forEach(student => {
    const row = document.createElement("tr");

    const values = [
      student.full_name,
      student.student_code,
      student.phone
    ];

    values.forEach(value => {
      const cell = document.createElement("td");
      cell.textContent = value ?? "-";
      row.appendChild(cell);
    });

    elements.students.appendChild(row);
  });
}

// ======================================
// تحميل المحاضرات
// ======================================

export async function loadLectures() {
  const admin = await verifyAdmin();

  if (!admin || !hasPermission(admin, "view_lectures")) {
    showMessage("ليس لديك صلاحية عرض المحاضرات", "error");
    return [];
  }

  try {
    const { data, error } = await supabase
      .from("lectures")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    renderLectures(data || []);
    return data || [];

  } catch (error) {
    console.error("Load lectures error:", error);
    showMessage("تعذر تحميل المحاضرات", "error");
    return [];
  }
}

// ======================================
// عرض المحاضرات
// ======================================

function renderLectures(lectures) {
  if (!elements.lectures) return;

  elements.lectures.replaceChildren();

  lectures.forEach(lecture => {
    const card = document.createElement("div");
    card.className = "card";

    const title = document.createElement("h3");
    title.textContent = lecture.title || "محاضرة";

    const semester = document.createElement("p");
    semester.textContent =
      `الفصل الدراسي: ${lecture.semester ?? "-"}`;

    const status = document.createElement("p");
    status.textContent = lecture.is_open
      ? "الحضور مفتوح"
      : "الحضور مغلق";

    card.append(title, semester, status);
    elements.lectures.appendChild(card);
  });
}

// ======================================
// إضافة محاضرة
// ======================================

export async function addLecture(lectureData) {
  const admin = await verifyAdmin();

  if (!admin || !hasPermission(admin, "manage_lectures")) {
    showMessage("ليس لديك صلاحية إضافة المحاضرات", "error");
    return false;
  }

  if (
    !lectureData ||
    typeof lectureData.title !== "string" ||
    !lectureData.title.trim() ||
    ![1, 2].includes(Number(lectureData.semester))
  ) {
    showMessage("بيانات المحاضرة غير مكتملة أو غير صحيحة", "error");
    return false;
  }

  const opensAt = new Date(lectureData.opens_at);
  const closesAt = new Date(lectureData.closes_at);

  if (
    Number.isNaN(opensAt.getTime()) ||
    Number.isNaN(closesAt.getTime()) ||
    closesAt <= opensAt
  ) {
    showMessage("راجع تاريخ ووقت فتح وغلق المحاضرة", "error");
    return false;
  }

  try {
    const { error } = await supabase
      .from("lectures")
      .insert({
        title: lectureData.title.trim(),
        semester: Number(lectureData.semester),
        opens_at: opensAt.toISOString(),
        closes_at: closesAt.toISOString(),
        is_open: false
      });

    if (error) throw error;

    showMessage("تمت إضافة المحاضرة بنجاح", "success");
    await loadLectures();
    return true;

  } catch (error) {
    console.error("Add lecture error:", error);
    showMessage("تعذرت إضافة المحاضرة", "error");
    return false;
  }
}

// ======================================
// تشغيل لوحة الإدارة
// ======================================

export async function initializeAdmin() {
  const admin = await verifyAdmin();

  if (!admin) {
    if (elements.dashboard) {
      elements.dashboard.style.display = "none";
    }

    return false;
  }

  if (elements.dashboard) {
    elements.dashboard.style.display = "block";
  }

  await Promise.all([
    loadStudents(),
    loadLectures()
  ]);

  return true;
}

// ======================================
// تسجيل الخروج من لوحة الإدارة
// ======================================

export async function adminLogout() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error("Admin logout error:", error);
    showMessage("تعذر تسجيل الخروج", "error");
    return false;
  }

  currentAdmin = null;
  window.location.reload();
  return true;
}

// ======================================
// بدء تشغيل الملف
// ======================================

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("adminDashboard")) {
    initializeAdmin();
  }
});

console.log("Admin module initialized");