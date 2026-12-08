# AG Studio — الهيكل والنشر

المستودع فيه موقعان منفصلان يشتركان في قاعدة Supabase واحدة:

| المجلد | الوظيفة | ينشر على |
|---|---|---|
| `public-site/` | الموقع العام (عربي/إنجليزي) + نموذج الطلب | موقع Netlify الأول |
| `admin-site/` | لوحة الإدارة (للأدمن فقط، noindex) | موقع Netlify الثاني |
| `demo/` | عرض تجريبي بدون قاعدة بيانات (لا ينشر) | — |
| `supabase/schema.sql` | بنية القاعدة والحماية (RLS) | يُشغَّل مرة واحدة في Supabase |

## النشر على Netlify (مرتين)
Add new site ▸ Import from GitHub ▸ اختر المستودع، ثم:
- موقع عام: **Base directory** = `public-site` ، Publish directory = `.` ، بلا build command.
- لوحة الإدارة: **Base directory** = `admin-site` ، Publish directory = `.` ، بلا build command.

بعد معرفة رابط الموقع العام ضعه في `SITE_URL` داخل `admin-site/config.js` (يُستخدم لرمز QR في الفاتورة).

## قاعدة البيانات
`config.js` في كل مجلد يحمل مفتاح anon فقط (عام بطبيعته). لا تضع `service_role` في أي ملف.
الأدمن يدخل بالاسم + الرمز (البريد الداخلي `<name>@ag-admin.app`). التسجيل الجديد معطّل.

## أمان
- فعّل MFA لحساب Supabase، ولا تشارك رابط لوحة الإدارة.
- طلبات واتساب تُضاف يدوياً من زر «طلب جديد» في تبويب الطلبيات.
