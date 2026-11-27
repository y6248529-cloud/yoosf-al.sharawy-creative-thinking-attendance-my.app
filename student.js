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

// الحصول على بيانات الطالب الحالي
export function getCurrentStudent() {
  return currentStudent;
}

// عرض اسم الطالب
export function getStudentName() {
  return currentStudent?.full_name || "";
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
        reject(
          new Error("يجب السماح بالوصول إلى موقعك لتسجيل الحضور")
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  });
}

// تسجيل حضور الطالب
export async function registerStudentAttendance(lectureId) {
  try {
    if (!currentStudent) {
      throw new Error("يجب تسجيل الدخول أولاً");
    }

    if (!lectureId) {
      throw new Error("لم يتم تحديد المحاضرة");
    }

    // الحصول على موقع الطالب
    const location = await getStudentLocation();

    // إرسال بيانات الحضور إلى قاعدة البيانات
    const { data, error } = await supabase.rpc(
      "register_student_attendance",
      {
        p_student_id: currentStudent.id,
        p_lecture_id: lectureId,
        p_latitude: location.latitude,
        p_longitude: location.longitude,
        p_accuracy: location.accuracy
      }
    );

    if (error) {
      console.error(error);
      throw new Error("تعذر تسجيل الحضور حالياً");
    }

    if (!data || data.success !== true) {
      throw new Error(
        data?.message || "لم يتم تسجيل الحضور"
      );
    }

    return {
      success: true,
      message: "تم تسجيل حضورك بنجاح"
    };

  } catch (error) {
    return {
      success: false,
      message: error.message
    };
  }
}

// جلب إشعارات الطالب
export async function getStudentNotifications() {
  try {
    if (!currentStudent) {
      throw new Error("يجب تسجيل الدخول أولاً");
    }

    const { data, error } = await supabase.rpc(
      "get_student_notifications",
      {
        p_student_id: currentStudent.id
      }
    );

    if (error) throw error;

    return {
      success: true,
      notifications: data || [],
      unreadCount: (data || []).filter(
        item => !item.is_read
      ).length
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

    const { data, error } = await supabase.rpc(
      "mark_student_notification_read",
      {
        p_notification_id: notificationId,
        p_student_id: currentStudent.id
      }
    );

    if (error) throw error;

    return {
      success: true,
      data
    };

  } catch (error) {
    console.error(error);

    return {
      success: false,
      message: "تعذر تحديث الإشعار"
    };
  }
}

// تسجيل الخروج من واجهة الطالب
export function clearCurrentStudent() {
  currentStudent = null;
}