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

## 3.5) منشئ القوائم الذاتي (`/create` و`/m/<الرابط>`)
الزبون يكتب أصنافه ويدفع، فتُنشر قائمته برابط ورمز QR تلقائيًا بلا تدخل منك.
1. أعد تشغيل `supabase/schema.sql` كاملًا (آمن للتكرار) ليُضاف جدول `menus`.
2. أنشئ منتجًا بسعر ثابت عند مزوّد دفع يدعم بلدك (الكود مهيّأ لـ Lemon Squeezy)، واجعل رابط ما بعد الدفع: `https://موقعك/create?paid=1`.
3. ضع رابط الشراء في `config.js` ← `CHECKOUT_URL` (والسعر للعرض في `MENU_PRICE_LABEL`).
4. انشر الدالة وأضف الأسرار (لا تضعها في أي ملف):
   ```
   supabase functions deploy payment-webhook --no-verify-jwt
   supabase secrets set WEBHOOK_SECRET=سر_طويل_عشوائي MIN_AMOUNT_CENTS=500 EXPECTED_VARIANT_ID=رقم_المنتج
   ```
   الأسرار الثلاثة **إلزامية**: الدالة ترفض تأكيد أي دفعة إن غاب أحدها (حتى لا تُفعَّل قائمة بطلب مجاني أو بمنتج آخر).
   `MIN_AMOUNT_CENTS` بالسنت (500 = 5$)، و`EXPECTED_VARIANT_ID` رقم نسخة المنتج عند المزوّد.
   ثم سجّل رابط الدالة كـ Webhook لحدث `order_created` عند المزوّد بنفس السر.
5. اختبر بوضع الاختبار (Test mode) قبل التفعيل الحقيقي. حتى يُضبط `CHECKOUT_URL` يعرض الموقع «الدفع غير مفعّل بعد» ولا يقبل شيئًا.
القوائم المدفوعة وإيراداتها تظهر في جدول `menus` داخل Supabase (أعمدة `status`, `amount`, `paid_at`).

## 4) نصائح أمان
- فعّل MFA لحسابك في Supabase.
- لا تشارك رابط `/admin`، ولا تعد استخدام كلمة المرور.
- طلبات واتساب تُضاف يدوياً من زر «طلب جديد» في تبويب الطلبيات.
