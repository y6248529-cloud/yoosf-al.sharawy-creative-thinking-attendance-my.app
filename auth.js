import { supabase } from "./config.js";

// تسجيل دخول الطالب
export async function loginStudent(nationalId, studentCode) {
  try {
    nationalId = nationalId.trim();
    studentCode = studentCode.trim();

    if (!/^\d{14}$/.test(nationalId)) {
      throw new Error("الرقم القومي يجب أن يتكون من 14 رقماً");
    }

    if (!studentCode) {
      throw new Error("من فضلك أدخل كود الطالب");
    }

    // التحقق من بيانات الطالب من خلال قاعدة البيانات
    const { data, error } = await supabase.rpc(
      "student_login",
      {
        p_national_id: nationalId,
        p_student_code: studentCode
      }
    );

    if (error) {
      console.error("Login error:", error);
      throw new Error("تعذر التحقق من بيانات الدخول");
    }

    if (!data || data.success !== true) {
      throw new Error("الرقم القومي أو كود الطالب غير صحيح");
    }

    // بيانات الطالب المعتمدة
    return {
      success: true,
      student: data.student
    };

  } catch (error) {
    console.error(error);

    return {
      success: false,
      message: error.message || "حدث خطأ أثناء تسجيل الدخول"
    };
  }
}