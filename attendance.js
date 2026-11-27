import { supabase } from "./config.js";
import { getCurrentStudent } from "./student.js";

// تسجيل حضور الطالب في المحاضرة
export async function registerAttendance(lectureId, latitude, longitude) {
  try {
    const student = getCurrentStudent();

    if (!student || !student.id) {
      throw new Error("يجب تسجيل دخول الطالب أولاً.");
    }

    if (!lectureId) {
      throw new Error("لم يتم تحديد المحاضرة.");
    }

    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      throw new Error("يجب السماح بالوصول إلى موقعك لتسجيل الحضور.");
    }

    const { data, error } = await supabase.rpc(
      "register_student_attendance",
      {
        p_lecture_id: lectureId,
        p_latitude: latitude,
        p_longitude: longitude
      }
    );

    if (error) throw error;

    return {
      success: true,
      data
    };

  } catch (error) {
    console.error("Attendance error:", error);

    return {
      success: false,
      message: error.message || "حدث خطأ أثناء تسجيل الحضور."
    };
  }
}

// الحصول على موقع الطالب
export function getStudentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("جهازك لا يدعم تحديد الموقع."));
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
      (error) => {
        let message = "تعذر تحديد موقعك.";

        if (error.code === error.PERMISSION_DENIED) {
          message = "يجب السماح بالوصول إلى الموقع لتسجيل الحضور.";
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          message = "معلومات الموقع غير متاحة حالياً.";
        } else if (error.code === error.TIMEOUT) {
          message = "انتهى وقت انتظار تحديد الموقع. حاول مرة أخرى.";
        }

        reject(new Error(message));
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  });
}

// تحديد الموقع ثم تسجيل الحضور
export async function registerAttendanceWithLocation(lectureId) {
  try {
    const position = await getStudentPosition();

    return await registerAttendance(
      lectureId,
      position.latitude,
      position.longitude
    );

  } catch (error) {
    console.error("Location error:", error);

    return {
      success: false,
      message: error.message
    };
  }
}