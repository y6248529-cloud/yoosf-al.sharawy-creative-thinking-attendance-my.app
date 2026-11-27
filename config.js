import { createClient } from
  "https://esm.sh/@supabase/supabase-js@2";

// بيانات مشروع Supabase
const SUPABASE_URL = "https://nvflzphkrsbugzhoungz.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_OiUFARH1GDsE0cmNcGHing_qXXqLiLk";

// إنشاء الاتصال بقاعدة البيانات
export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);