import { supabase } from "./config.js";

// ======================================
// إعدادات لوحة الإدارة
// ======================================

const ADMIN_NAMES = {
  primary: "يوسف طاهر الشعراوي",
  secondary: "د. السيد حراز"
};

const LECTURES_PER_SEMESTER = 10;
const AUTO_REFRESH_MS = 30000;

let currentAdmin = null;
let refreshTimer = null;
let messageTimer = null;
let uiBound = false;

const state = {
  semester: 1,
  view: "attendance",
  filter: "",
  students: [],
  lectures: [],
  attendance: []
};

// ======================================
// عناصر واجهة الإدارة
// ======================================

const $ = (id) => document.getElementById(id);

const elements = {
  name: $("adminName"),
  dashboard: $("adminDashboard"),
  message: $("adminDashMessage")
};

// ======================================
// أدوات مساعدة
// ======================================

// إنشاء عنصر HTML بشكل آمن (من غير innerHTML)
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;

    if (key === "class") {
      node.className = value;
    } else if (key === "text") {
      node.textContent = value;
    } else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else {
      node.setAttribute(key, value === true ? "" : value);
    }
  }

  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }

  return node;
}

function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" });
}

// جلب كل الصفوف على دفعات (Supabase بيرجّع 1000 صف بس في المرة)
async function fetchAll(buildQuery) {
  const pageSize = 1000;
  const rows = [];
  let from = 0;

  while (true) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) throw error;

    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

// ======================================
// رسائل لوحة الإدارة
// ======================================

function clearMessage() {
  if (!elements.message) return;
  elements.message.textContent = "";
  elements.message.style.display = "none";
}

function showMessage(message, type = "info") {
  if (!elements.message) {
    console.log(message);
    return;
  }

  elements.message.textContent = message;
  elements.message.dataset.type = type;
  elements.message.style.display = "block";

  clearTimeout(messageTimer);
  if (type === "success") {
    messageTimer = setTimeout(clearMessage, 4000);
  }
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
      .select("id, user_id, full_name, role, permissions, is_active")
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
    // أما الصلاحيات الحقيقية فمفروضة في Supabase RLS.
    const allowedNames = [ADMIN_NAMES.primary, ADMIN_NAMES.secondary];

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

export function hasPermission(admin, permission) {
  if (!admin) return false;
  if (admin.role === "super_admin") return true;
  if (!Array.isArray(admin.permissions)) return false;
  return admin.permissions.includes(permission);
}

// ======================================
// تحميل البيانات
// ======================================

async function loadStudents() {
  state.students = await fetchAll(() =>
    supabase
      .from("students")
      .select("id, full_name, student_code, national_id, phone, is_active")
      .order("full_name", { ascending: true })
      .order("id", { ascending: true })
  );
}

async function loadLectures() {
  state.lectures = await fetchAll(() =>
    supabase
      .from("lectures")
      .select("id, title, semester, lecture_number, opens_at, closes_at, is_open")
      .order("semester", { ascending: true })
      .order("lecture_number", { ascending: true })
      .order("id", { ascending: true })
  );
}

async function loadAttendance() {
  const ids = state.lectures.map((lecture) => lecture.id);

  if (!ids.length) {
    state.attendance = [];
    return;
  }

  state.attendance = await fetchAll(() =>
    supabase
      .from("attendance")
      .select("student_id, lecture_id, status")
      .in("lecture_id", ids)
      .order("id", { ascending: true })
  );
}

async function refreshLecturesAndAttendance() {
  await loadLectures();
  await loadAttendance();
}

// ======================================
// بيانات مشتقة
// ======================================

// خانات المحاضرات 1..10 للفصل الحالي
function getSlots(semester) {
  const byNumber = new Map();

  state.lectures.forEach((lecture) => {
    const n = Number(lecture.lecture_number);
    if (
      Number(lecture.semester) === semester &&
      n >= 1 &&
      n <= LECTURES_PER_SEMESTER &&
      !byNumber.has(n)
    ) {
      byNumber.set(n, lecture);
    }
  });

  return Array.from({ length: LECTURES_PER_SEMESTER }, (_, i) => ({
    number: i + 1,
    lecture: byNumber.get(i + 1) || null
  }));
}

function getAttendedSet() {
  return new Set(
    state.attendance
      .filter((row) => row.status !== "absent")
      .map((row) => `${row.student_id}|${row.lecture_id}`)
  );
}

// present = حضر | absent = المحاضرة خلصت وما حضرش | pending = لسه | empty = مفيش محاضرة
function cellState(lecture, attended, now) {
  if (!lecture) return "empty";
  if (attended) return "present";
  if (lecture.closes_at && new Date(lecture.closes_at) <= now) return "absent";
  return "pending";
}

function getFilteredStudents() {
  const q = state.filter;
  if (!q) return state.students;

  return state.students.filter((s) =>
    [s.full_name, s.student_code, s.national_id, s.phone]
      .some((v) => String(v ?? "").toLowerCase().includes(q))
  );
}

// ======================================
// عرض سجل الحضور
// ======================================

const CELL_LABELS = {
  present: "✓",
  absent: "✗",
  pending: "·",
  empty: "—"
};

function renderAttendance() {
  const table = $("attendanceTable");
  if (!table) return;

  const slots = getSlots(state.semester);
  const attended = getAttendedSet();
  const students = getFilteredStudents();
  const now = new Date();

  const headRow = el(
    "tr",
    {},
    el("th", { text: "الاسم" }),
    el("th", { text: "الكود" }),
    el("th", { text: "الرقم القومي" }),
    el("th", { text: "الهاتف" }),
    slots.map(({ number, lecture }) =>
      el(
        "th",
        { class: "lec-head", title: lecture?.title || "لم تُحدد بعد" },
        el("div", { class: "lec-no", text: `م${number}` }),
        el("div", { class: "lec-title", text: lecture?.title || "—" })
      )
    )
  );

  const bodyRows = students.map((student) =>
    el(
      "tr",
      {},
      el("td", { class: "name-cell", text: student.full_name ?? "-" }),
      el("td", { text: student.student_code ?? "-" }),
      el("td", { text: student.national_id ?? "-" }),
      el("td", { text: student.phone ?? "-" }),
      slots.map(({ lecture }) => {
        const key = lecture ? `${student.id}|${lecture.id}` : "";
        const status = cellState(lecture, attended.has(key), now);
        return el("td", { class: `cell c-${status}`, text: CELL_LABELS[status] });
      })
    )
  );

  table.replaceChildren(
    el("thead", {}, headRow),
    el("tbody", {}, bodyRows)
  );

  const summary = $("attendanceSummary");
  if (summary) {
    summary.textContent =
      `عدد الطلاب: ${students.length}` +
      (state.filter ? ` (من ${state.students.length})` : "");
  }
}

// ======================================
// إدارة المحاضرات (الخانات من 1 إلى 10)
// ======================================

function slotCard(number, lecture) {
  const titleInput = el("input", {
    type: "text",
    maxlength: "120",
    placeholder: "اسم المحاضرة",
    value: lecture?.title || ""
  });

  const opensInput = el("input", {
    type: "datetime-local",
    value: toLocalInput(lecture?.opens_at)
  });

  const closesInput = el("input", {
    type: "datetime-local",
    value: toLocalInput(lecture?.closes_at)
  });

  const saveButton = el("button", {
    type: "button",
    class: "small-btn",
    text: lecture ? "حفظ التعديل" : "إضافة المحاضرة"
  });

  saveButton.addEventListener("click", () =>
    saveSlot(number, lecture, titleInput, opensInput, closesInput, saveButton)
  );

  const actions = [saveButton];

  if (lecture) {
    const toggleButton = el("button", {
      type: "button",
      class: "small-btn",
      text: lecture.is_open ? "إغلاق الحضور" : "فتح الحضور"
    });
    toggleButton.addEventListener("click", () =>
      toggleLectureOpen(lecture, toggleButton)
    );

    const deleteButton = el("button", {
      type: "button",
      class: "small-btn danger",
      text: "حذف"
    });
    deleteButton.addEventListener("click", () =>
      deleteLecture(lecture, deleteButton)
    );

    actions.push(toggleButton, deleteButton);
  }

  return el(
    "div",
    { class: "slot" },
    el(
      "div",
      { class: "slot-head" },
      el("strong", { text: `المحاضرة ${number}` }),
      lecture
        ? el("span", {
            class: `badge ${lecture.is_open ? "on" : "off"}`,
            text: lecture.is_open ? "الحضور مفتوح" : "الحضور مغلق"
          })
        : el("span", { class: "badge", text: "فارغة" })
    ),
    el("label", { text: "اسم المحاضرة" }),
    titleInput,
    el("label", { text: "وقت الفتح" }),
    opensInput,
    el("label", { text: "وقت الغلق" }),
    closesInput,
    el("div", { class: "slot-actions" }, actions)
  );
}

function renderSlots() {
  const container = $("lectureSlots");
  if (!container) return;

  container.replaceChildren(
    ...getSlots(state.semester).map(({ number, lecture }) =>
      slotCard(number, lecture)
    )
  );
}

async function saveSlot(number, lecture, titleInput, opensInput, closesInput, button) {
  const title = titleInput.value.trim();
  const opensAt = new Date(opensInput.value);
  const closesAt = new Date(closesInput.value);

  if (!title) {
    showMessage("اكتب اسم المحاضرة أولاً", "error");
    return;
  }

  if (
    !opensInput.value ||
    !closesInput.value ||
    Number.isNaN(opensAt.getTime()) ||
    Number.isNaN(closesAt.getTime())
  ) {
    showMessage("حدد وقت فتح ووقت غلق المحاضرة", "error");
    return;
  }

  if (closesAt <= opensAt) {
    showMessage("وقت الغلق لازم يكون بعد وقت الفتح", "error");
    return;
  }

  button.disabled = true;

  try {
    const values = {
      title,
      opens_at: opensAt.toISOString(),
      closes_at: closesAt.toISOString()
    };

    let result;

    if (lecture) {
      result = await supabase
        .from("lectures")
        .update(values)
        .eq("id", lecture.id)
        .select("id");
    } else {
      result = await supabase
        .from("lectures")
        .insert({
          ...values,
          semester: state.semester,
          lecture_number: number,
          is_open: false
        })
        .select("id");
    }

    if (result.error) throw result.error;
    if (!result.data || result.data.length === 0) {
      throw new Error("لم يتم الحفظ (راجع الصلاحيات)");
    }

    await refreshLecturesAndAttendance();
    render();
    showMessage("تم حفظ المحاضرة", "success");

  } catch (error) {
    console.error("Save lecture error:", error);
    showMessage("تعذر حفظ المحاضرة", "error");
  } finally {
    button.disabled = false;
  }
}

async function toggleLectureOpen(lecture, button) {
  button.disabled = true;

  try {
    const { data, error } = await supabase
      .from("lectures")
      .update({ is_open: !lecture.is_open })
      .eq("id", lecture.id)
      .select("id");

    if (error) throw error;
    if (!data || data.length === 0) throw new Error("لم يتم التحديث");

    await refreshLecturesAndAttendance();
    render();
    showMessage(
      lecture.is_open ? "تم إغلاق الحضور" : "تم فتح الحضور",
      "success"
    );

  } catch (error) {
    console.error("Toggle lecture error:", error);
    showMessage("تعذر تغيير حالة الحضور", "error");
  } finally {
    button.disabled = false;
  }
}

async function deleteLecture(lecture, button) {
  const ok = window.confirm(
    `حذف المحاضرة "${lecture.title}"؟\nالعملية دي مش بترجع.`
  );
  if (!ok) return;

  button.disabled = true;

  try {
    const { data, error } = await supabase
      .from("lectures")
      .delete()
      .eq("id", lecture.id)
      .select("id");

    if (error) throw error;
    if (!data || data.length === 0) throw new Error("لم يتم الحذف");

    await refreshLecturesAndAttendance();
    render();
    showMessage("تم حذف المحاضرة", "success");

  } catch (error) {
    console.error("Delete lecture error:", error);
    showMessage("تعذر حذف المحاضرة (ممكن يكون لها سجل حضور)", "error");
  } finally {
    button.disabled = false;
  }
}

// ======================================
// إدارة الطلاب
// ======================================

function renderStudents() {
  const body = $("studentsTable");
  if (!body) return;

  const students = getFilteredStudents();

  body.replaceChildren(
    ...students.map((student) => {
      const deleteButton = el("button", {
        type: "button",
        class: "small-btn danger",
        text: "حذف"
      });
      deleteButton.addEventListener("click", () =>
        deleteStudent(student, deleteButton)
      );

      return el(
        "tr",
        {},
        el("td", { text: student.full_name ?? "-" }),
        el("td", { text: student.student_code ?? "-" }),
        el("td", { text: student.national_id ?? "-" }),
        el("td", { text: student.phone ?? "-" }),
        el("td", {}, deleteButton)
      );
    })
  );
}

async function addStudent(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const fullName = $("newStudentName").value.trim();
  const code = $("newStudentCode").value.trim();
  const nationalId = $("newStudentNationalId").value.trim();
  const phone = $("newStudentPhone").value.trim();

  if (!fullName || !code) {
    showMessage("اكتب اسم الطالب وكوده", "error");
    return;
  }

  if (!/^\d{14}$/.test(nationalId)) {
    showMessage("الرقم القومي لازم يكون 14 رقم", "error");
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;

  try {
    const { data, error } = await supabase
      .from("students")
      .insert({
        full_name: fullName,
        student_code: code,
        national_id: nationalId,
        phone: phone || null,
        is_active: true
      })
      .select("id");

    if (error) throw error;
    if (!data || data.length === 0) throw new Error("لم تتم الإضافة");

    form.reset();
    await loadStudents();
    render();
    showMessage("تمت إضافة الطالب", "success");

  } catch (error) {
    console.error("Add student error:", error);
    showMessage("تعذرت إضافة الطالب (راجع إن الكود أو الرقم القومي مش مكرر)", "error");
  } finally {
    button.disabled = false;
  }
}

async function deleteStudent(student, button) {
  const ok = window.confirm(
    `حذف الطالب "${student.full_name}"؟\nالعملية دي مش بترجع.`
  );
  if (!ok) return;

  button.disabled = true;

  try {
    const { data, error } = await supabase
      .from("students")
      .delete()
      .eq("id", student.id)
      .select("id");

    if (error) throw error;
    if (!data || data.length === 0) throw new Error("لم يتم الحذف");

    await loadStudents();
    await loadAttendance();
    render();
    showMessage("تم حذف الطالب", "success");

  } catch (error) {
    console.error("Delete student error:", error);
    showMessage("تعذر حذف الطالب (ممكن يكون له سجل حضور)", "error");
  } finally {
    button.disabled = false;
  }
}

// ======================================
// تصدير الحضور (ملف يفتح في إكسل)
// ======================================

function csvCell(value) {
  let text = String(value ?? "");

  // أرقام فقط: نخليها نص عشان إكسل ما يحوّلهاش لرقم علمي أو يشيل الأصفار
  if (/^\d+$/.test(text)) {
    return `="${text}"`;
  }

  // منع تنفيذ معادلات من داخل الخلايا
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function exportAttendance() {
  const slots = getSlots(state.semester);
  const attended = getAttendedSet();
  const now = new Date();

  const labels = { present: "حضر", absent: "غاب", pending: "", empty: "" };

  const header = [
    "الاسم",
    "الكود",
    "الرقم القومي",
    "الهاتف",
    ...slots.map(({ number, lecture }) =>
      lecture ? `م${number} - ${lecture.title}` : `م${number}`
    )
  ];

  const rows = state.students.map((student) => [
    student.full_name,
    student.student_code,
    student.national_id,
    student.phone,
    ...slots.map(({ lecture }) => {
      const key = lecture ? `${student.id}|${lecture.id}` : "";
      return labels[cellState(lecture, attended.has(key), now)];
    })
  ]);

  const csv =
    "\uFEFF" +
    [header, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `attendance-semester-${state.semester}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ======================================
// التبويبات والعرض
// ======================================

function updateTabs() {
  document.querySelectorAll("#semesterTabs [data-semester]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      Number(btn.dataset.semester) === state.semester
    );
  });

  document.querySelectorAll("#viewTabs [data-view]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === state.view);
  });

  ["attendance", "lectures", "students"].forEach((view) => {
    const section = $(`view-${view}`);
    if (section) section.style.display = state.view === view ? "block" : "none";
  });

  // الفصل الدراسي مالوش لازمة في تبويب الطلاب
  const semesterTabs = $("semesterTabs");
  if (semesterTabs) {
    semesterTabs.style.display = state.view === "students" ? "none" : "flex";
  }

  const search = $("adminSearch");
  if (search) {
    search.style.display = state.view === "lectures" ? "none" : "block";
  }
}

function render() {
  updateTabs();

  if (state.view === "attendance") renderAttendance();
  else if (state.view === "lectures") renderSlots();
  else renderStudents();
}

function bindUi() {
  if (uiBound) return;
  uiBound = true;

  document.querySelectorAll("#semesterTabs [data-semester]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.semester = Number(btn.dataset.semester);
      render();
    });
  });

  document.querySelectorAll("#viewTabs [data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.view;
      render();
    });
  });

  $("adminSearch")?.addEventListener("input", (event) => {
    state.filter = event.target.value.trim().toLowerCase();
    render();
  });

  $("refreshAttendanceBtn")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await refreshLecturesAndAttendance();
      render();
    } catch (error) {
      console.error("Refresh error:", error);
      showMessage("تعذر تحديث البيانات", "error");
    } finally {
      button.disabled = false;
    }
  });

  $("exportAttendanceBtn")?.addEventListener("click", exportAttendance);
  $("addStudentForm")?.addEventListener("submit", addStudent);
}

// ======================================
// تحديث تلقائي لسجل الحضور
// ======================================

function startAutoRefresh() {
  stopAutoRefresh();

  refreshTimer = setInterval(async () => {
    if (document.hidden || state.view !== "attendance") return;

    try {
      await refreshLecturesAndAttendance();
      render();
    } catch (error) {
      console.error("Auto refresh error:", error);
    }
  }, AUTO_REFRESH_MS);
}

function stopAutoRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

// ======================================
// تشغيل لوحة الإدارة (بيناديها app.js بعد تسجيل الدخول)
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

  bindUi();

  try {
    await Promise.all([loadStudents(), loadLectures()]);
    await loadAttendance();
    render();
  } catch (error) {
    console.error("Load admin data error:", error);
    showMessage("تعذر تحميل البيانات، راجع الصلاحيات", "error");
  }

  startAutoRefresh();
  return true;
}

// ======================================
// تسجيل الخروج من لوحة الإدارة
// ======================================

export async function adminLogout() {
  stopAutoRefresh();

  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error("Admin logout error:", error);
    showMessage("تعذر تسجيل الخروج", "error");
    startAutoRefresh();
    return false;
  }

  currentAdmin = null;
  window.location.reload();
  return true;
}

console.log("Admin module initialized");