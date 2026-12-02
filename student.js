import {
  getCurrentStudent,
  getOpenLecture,
  hasStudentAttended,
  registerStudentAttendance
} from "./student.js";

const appBox = document.getElementById("app");
const lectureInfo = document.getElementById("lectureInfo");
const attendBtn = document.getElementById("attendBtn");
const attendMessage = document.getElementById("attendMessage");

let currentLectureId = null;
let timer = null;

function showMessage(text, type) {
  attendMessage.textContent = text;
  attendMessage.dataset.type = type || "";
  attendMessage.style.display = text ? "block" : "none";
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

async function refreshLecture() {
  if (!getCurrentStudent()) {
    lectureInfo.textContent = "تعذر تحديد حسابك، سجّل الخروج وادخل مرة أخرى";
    attendBtn.classList.add("hidden");
    return;
  }

  const result = await getOpenLecture();

  if (!result.success) {
    lectureInfo.textContent = result.message;
    attendBtn.classList.add("hidden");
    return;
  }

  if (!result.lecture) {
    currentLectureId = null;
    lectureInfo.textContent = "لا توجد محاضرة مفتوحة الآن";
    attendBtn.classList.add("hidden");
    return;
  }

  const lec = result.lecture;
  currentLectureId = lec.id;

  const number = lec.lecture_number ? "المحاضرة " + lec.lecture_number + " - " : "";
  lectureInfo.innerHTML =
    "<strong>" + number + lec.title + "</strong><br>" +
    "الفصل الدراسي " + lec.semester + "<br>" +
    formatDate(lec.opens_at) + "<br>" +
    "من " + formatTime(lec.opens_at) + " إلى " + formatTime(lec.closes_at);

  const attended = await hasStudentAttended(lec.id);

  if (attended) {
    attendBtn.classList.add("hidden");
    showMessage("تم تسجيل حضورك في هذه المحاضرة", "success");
  } else {
    attendBtn.classList.remove("hidden");
    attendBtn.disabled = false;
    showMessage("", "");
  }
}

attendBtn.addEventListener("click", async () => {
  if (!currentLectureId) return;

  attendBtn.disabled = true;
  showMessage("جاري تسجيل الحضور...", "");

  const result = await registerStudentAttendance(currentLectureId);

  if (result.success) {
    attendBtn.classList.add("hidden");
    showMessage(result.message, "success");
  } else {
    attendBtn.disabled = false;
    showMessage(result.message, "");
  }
});

function start() {
  refreshLecture();
  if (!timer) timer = setInterval(refreshLecture, 30000);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  currentLectureId = null;
  showMessage("", "");
}

// نشتغل أول ما لوحة الطالب تظهر، ونوقف لما تختفي
new MutationObserver(() => {
  if (appBox.style.display !== "none") start();
  else stop();
}).observe(appBox, { attributes: true, attributeFilter: ["style"] });