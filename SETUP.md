# إعداد لوحة التحكم (AG Studio)

## 1) قاعدة البيانات (Supabase – مجاني)
1. أنشئ مشروعاً على supabase.com.
2. **SQL Editor** ← الصق محتوى `supabase/schema.sql` ← Run.
3. **Authentication ▸ Sign In / Providers ▸ Email**: أوقف **Allow new users to sign up**.
4. **Authentication ▸ Users ▸ Add user**: البريد `اسمك@ag-admin.app` + كلمة مرور قوية (16 حرفاً فأكثر)، وفعّل Auto Confirm.
5. في SQL Editor شغّل (بدّل الاسم):
   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'اسمك@ag-admin.app' on conflict do nothing;
   ```
6. **Project Settings ▸ API**: انسخ `Project URL` و `anon public key` إلى `config.js` (واكتب رابط موقعك في `SITE_URL`).
   لا تضع مفتاح `service_role` في أي ملف أبداً.

## 2) الدخول
افتح `/admin` ← الاسم هو الجزء قبل `@` ورمز الدخول هو كلمة المرور.

## 3) النشر (Vercel)
ارفع المجلد كما هو (لا يحتاج build). الإعدادات الأمنية في `vercel.json`.

## 4) نصائح أمان
- فعّل MFA لحسابك في Supabase.
- لا تشارك رابط `/admin`، ولا تعد استخدام كلمة المرور.
- طلبات واتساب تُضاف يدوياً من زر «طلب جديد» في تبويب الطلبيات.
