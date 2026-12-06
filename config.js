"use strict";
// إعدادات الاتصال بقاعدة البيانات (Supabase).
// القيمتان هنا عامّتان بطبيعتهما (مفتاح anon): الحماية الحقيقية في قواعد RLS داخل قاعدة البيانات.
// لا تضع هنا أبدًا مفتاح service_role.
window.AG_CONFIG = {
  SUPABASE_URL: "",       // مثال: https://abcdxyz.supabase.co
  SUPABASE_ANON_KEY: "",  // من Project Settings ▸ API ▸ anon public
  SITE_URL: ""            // رابط موقعكم للـ QR في الفواتير (اتركه فارغًا لاستخدام رابط الصفحة الحالي)
};
