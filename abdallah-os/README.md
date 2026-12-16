# Abdallah OS

لوحة تحكم شخصية لمساعد ذكي (Jarvis) لصانع محتوى. **نسخة تجريبية تعمل بالكامل داخل المتصفح.**

Vite + React + TypeScript + Tailwind CSS v4 + lucide-react. بلا مكتبات رسوم (SVG/Canvas يدوية).

## التشغيل

```bash
cd abdallah-os
npm install
npm run dev        # تطوير: http://localhost:5173
npm run build      # فحص TypeScript + بناء الإنتاج إلى dist/
npm run preview    # معاينة نسخة الإنتاج
```

## الصفحات
Dashboard · Skills · Calendar · Inbox · Chat · Voice · Files · Memory · Knowledge Graph · Settings
(التنقل بالـ hash مثل `#/skills`، فيعمل على أي استضافة ثابتة).

## الملفات المهمة
- `src/App.tsx` — الموجّه والحالة المشتركة (الإعدادات، الوارد، حالة Jarvis).
- `src/components/JarvisOrb.tsx` — دوّامة Canvas بحالات ready / thinking / executing.
- `src/data/seed.ts` — كل البيانات التجريبية.
- `src/lib/storage.ts` — حفظ محلي (`localStorage`، مفاتيح `abdallah-os:v1:*`).
- `public/_headers` و`public/vercel.json` — CSP صارم، مع السماح بالميكروفون لهذا التطبيق فقط.

## ما هو تجريبي (غير حقيقي)
- أرقام الجمهور (Instagram/YouTube/TikTok) عينات وليست متصلة بأي حساب، وعليها شارة «Demo data».
- تشغيل المهارات وردود Chat **محاكاة** محلية؛ لا يوجد نموذج ذكاء اصطناعي ولا طلبات شبكة.
- الملفات والرسم البياني والوارد والتقويم بيانات عيّنة محفوظة في متصفحك فقط.
- مبدّل Claude Code / Codex شكلي.
- Voice: الإملاء عبر Web Speech API في المتصفح إن كان مدعومًا (قد يرسل بعض المتصفحات الصوت لخدمة التعرّف الخاصة بها). لا Whisper ولا TTS موصولان.

## ما يحتاج Backend أو مفاتيح ليصبح حقيقيًا
- مزوّد نماذج (Claude/OpenAI) عبر خادم يخفي المفتاح، مع بثّ الردود وتنفيذ المهارات فعليًا.
- OAuth وAPIs لـ Instagram وYouTube وTikTok لمؤشرات الجمهور.
- تقويم وبريد حقيقيان (Google/Microsoft OAuth).
- تخزين الملفات والذاكرة والرسم المعرفي في قاعدة بيانات أو مخزن متجهات بدل `localStorage`.
- خدمة تحويل كلام إلى نص (مثل Whisper) وتحويل نص إلى كلام للوضع الصوتي الكامل.

## النشر
انشره كموقع **منفصل** (`npm run build` ثم انشر `dist/`)، لا داخل موقع AG Studio: CSP هناك يمنع الميكروفون والأنماط المضمّنة.
