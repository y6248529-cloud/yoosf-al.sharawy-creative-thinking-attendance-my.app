import { supabase } from "./config.js";

export async function exportAttendance(lectureId) {
  try {
    if (!lectureId) {
      throw new Error("من فضلك اختر المحاضرة أولاً.");
    }

    const { data, error } = await supabase
      .from("attendance")
      .select(`
        created_at,
        students (
          full_name,
          student_code,
          national_id,
          phone
        ),
        lectures (
          title,
          semester
        )
      `)
      .eq("lecture_id", lectureId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    if (!data || data.length === 0) {
      alert("لا توجد سجلات حضور لهذه المحاضرة.");
      return;
    }

    const rows = [
      [
        "م",
        "اسم الطالب",
        "كود الطالب",
        "الرقم القومي",
        "رقم الهاتف",
        "المحاضرة",
        "الفصل الدراسي",
        "وقت تسجيل الحضور"
      ]
    ];

    data.forEach((record, index) => {
      rows.push([
        index + 1,
        record.students?.full_name || "",
        record.students?.student_code || "",
        record.students?.national_id || "",
        record.students?.phone || "",
        record.lectures?.title || "",
        record.lectures?.semester || "",
        record.created_at
          ? new Date(record.created_at).toLocaleString("ar-EG")
          : ""
      ]);
    });

    const csv = "\uFEFF" + rows
      .map(row =>
        row.map(value =>
          `"${String(value).replace(/"/g, '""')}"`
        ).join(",")
      )
      .join("\r\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `attendance-${lectureId}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

  } catch (error) {
    console.error("Export error:", error);
    alert("حدث خطأ أثناء تصدير الحضور: " + error.message);
  }
}