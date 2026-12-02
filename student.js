import { supabase } from "./config.js";

// بيانات الطالب الحالي
let currentStudent = null;

// حفظ بيانات الطالب بعد تسجيل الدخول
export function setCurrentStudent(student) {
  if (!student || !student.id) {
    throw new Error("بيانات الطالب غير صحيحة");
  }
  currentStudent = student;
  return currentStudent;
}

export function getCurrentStudent() {
  return currentStudent;
}

export function getStudentName() {
  return currentStudent?.full_name || "";
}

export function clearCurrentStudent() {
  currentStudent = null;
}

// الحصول على الموقع الجغرافي
export function getStudentLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("جهازك لا يدعم تحديد الموقع"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        });
      },
      () => {
        reject(new Error("يجب السماح بالوصول إلى موقعك لتسجيل الحضور"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

// جلب المحاضرة المفتوحة الآن (حسب وقت البداية والنهاية)
export async function getOpenLecture() {
  try {
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from("lectures")
      .select("id, title, semester, lecture_number, notes, opens_at, closes_at")
      .lte("opens_at", nowIso)
      .gte("closes_at", nowIso)
      .order("opens_at", { ascending: true })
      .limit(1);

    if (error) throw error;

    const lecture = data && data.length ? data[0] : null;

    return {
      success: true,
      lecture,
      message: lecture ? "" : "لا توجد محاضرة مفتوحة الآن"
    };
  } catch (error) {
    console.error(error);
    return {
      success: false,
      lecture: null,
      message: "تعذر تحميل المحاضرة المفتوحة"
    };
  }
}

// هل الطالب سجّل حضوره في المحاضرة دي قبل كده؟
export async function hasStudentAttended(lectureId) {
  try {
    if (!currentStudent || !lectureId) return false;

    const { data, error } = await supabase
      .from("attendance")
      .select("id, status")
      .eq("student_id", currentStudent.id)
      .eq("lecture_id", lectureId)
      .limit(1);

    if (error) throw error;
    return !!(data && data.length);
  } catch (error) {
    console.error(error);
    return false;
  }
}

// تسجيل حضور الطالب
export async function registerStudentAttendance(lectureId) {
  try {
    if (!currentStudent) throw new Error("يجب تسجيل الدخول أولاً");
    if (!lectureId) throw new Error("لم يتم تحديد المحاضرة");

    const location = await getStudentLocation();

    const { data, error } = await supabase.rpc("register_student_attendance", {
      p_student_id: currentStudent.id,
      p_lecture_id: lectureId,
      p_latitude: location.latitude,
      p_longitude: location.longitude,
      p_accuracy: location.accuracy
    });

    if (error) {
      console.error(error);
      throw new Error("تعذر تسجيل الحضور حالياً");
    }

    if (!data || data.success !== true) {
      throw new Error(data?.message || "لم يتم تسجيل الحضور");
    }

    return { success: true, message: "تم تسجيل حضورك بنجاح" };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

// جلب إشعارات الطالب
export async function getStudentNotifications() {
  try {
    if (!currentStudent) throw new Error("يجب تسجيل الدخول أولاً");

    const { data, error } = await supabase.rpc("get_student_notifications", {
      p_student_id: currentStudent.id
    });

    if (error) throw error;

    const list = data || [];
    return {
      success: true,
      notifications: list,
      unreadCount: list.filter((item) => !item.is_read).length
    };
  } catch (error) {
    console.error(error);
    return {
      success: false,
      notifications: [],
      unreadCount: 0,
      message: "تعذر تحميل الإشعارات"
    };
  }
}

// تحديد الإشعار كمقروء
export async function markNotificationAsRead(notificationId) {
  try {
    if (!currentStudent || !notificationId) {
      throw new Error("بيانات الإشعار غير صحيحة");
    }

    const { data, error } = await supabase.rpc("mark_student_notification_read", {
      p_notification_id: notificationId,
      p_student_id: currentStudent.id
    });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    console.error(error);
    return { success: false, message: "تعذر تحديث الإشعار" };
  }
}