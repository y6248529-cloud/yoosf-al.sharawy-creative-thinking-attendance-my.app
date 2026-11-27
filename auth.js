import { supabase } from "./config.js";
import { verifyAdmin } from "./admin.js";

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

    const { data, error } = await supabase.rpc("student_login", {
      p_national_id: nationalId,
      p_student_code: studentCode
    });

    if (error) {
      console.error("Login error:", error);
      throw new Error("تعذر التحقق من بيانات الدخول");
    }

    if (!data || data.success !== true) {
      throw new Error("الرقم القومي أو كود الطالب غير صحيح");
    }

    return { success: true, student: data.student };

  } catch (error) {
    console.error(error);
    return {
      success: false,
      message: error.message || "حدث خطأ أثناء تسجيل الدخول"
    };
  }
}

// تسجيل دخول الأدمن
export async function loginAdmin(username, password) {
  try {
    username = username.trim();

    if (!username || !password) {
      throw new Error("من فضلك أدخل اسم المستخدم وكلمة المرور");
    }

    // نجيب الإيميل المربوط باسم المستخدم
    const { data: email, error: emailError } = await supabase.rpc(
      "get_admin_email",
      { p_username: username }
    );

    if (emailError) {
      console.error("get_admin_email error:", emailError);
      throw new Error("تعذر التحقق من بيانات الدخول");
    }

    if (!email) {
      throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة");
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (signInError) {
      console.error("signIn error:", signInError);
      throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة");
    }

    // نتأكد إن الحساب له صلاحية في admin_profiles
    const admin = await verifyAdmin();

    if (!admin) {
      await supabase.auth.signOut();
      throw new Error("هذا الحساب غير مفعّل كأدمن في جدول admin_profiles");
    }

    return { success: true, admin };

  } catch (error) {
    console.error(error);
    return {
      success: false,
      message: error.message || "حدث خطأ أثناء تسجيل الدخول"
    };
  }
}