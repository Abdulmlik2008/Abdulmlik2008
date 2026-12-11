"use strict";
/* مركز الموظفين — ثوابت ودوال نقية (بلا DOM) تُستخدم في المكتب والمهام والتقارير.
   لا بيانات أشخاص هنا: الأسماء والتفاصيل تُحفظ في جدول employees ويعدّلها المالك. */
(() => {
  const X = (window.AGX = window.AGX || {});

  /* الطوابق: 4 = البنتهاوس (المالك)، ثم 3 و2 و1. الغرفة الأولى في الصف تظهر في اليمين (RTL). */
  X.ROLES = [
    { key: "owner", floor: 4, icon: "M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8z" },
    { key: "web", floor: 3, icon: "M3 5h18v12H3zM8 21h8M12 17v4M9 9l-2 2 2 2M15 9l2 2-2 2" },
    { key: "cyber", floor: 3, icon: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM9 12l2 2 4-4" },
    { key: "price_lists", floor: 2, icon: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4" },
    { key: "students", floor: 2, icon: "M2 9l10-5 10 5-10 5L2 9zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6" },
    { key: "ops", floor: 1, icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3" },
    { key: "hr", floor: 1, icon: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 100-5M21 19c0-2-1.5-3.5-4-4" }
  ];
  X.ROLE_KEYS = X.ROLES.map((r) => r.key);
  /* الرقم الوظيفي: المالك 01، ثم بقية الأدوار بالترتيب. أي موظف جديد يأخذ الرقم التالي في هذه القائمة. */
  X.EMP_NO = { owner: "01", web: "02", cyber: "03", ops: "04", price_lists: "05", hr: "06", students: "07" };
  X.empNo = (key) => X.EMP_NO[key] || "";
  /* أسماء احتياطية إن لم تُحمَّل الصفوف من القاعدة (المصدر الأصلي هو جدول employees) */
  X.ROLE_TITLES = { owner: "المالك / المدير", web: "تطوير وإدارة المواقع", cyber: "الأمن السيبراني", ops: "العمليات والإدارة",
    price_lists: "قوائم الأسعار", hr: "الموارد البشرية", students: "مشاريع الطلاب" };

  X.STATUS = { new: "جديدة", in_progress: "قيد التنفيذ", waiting_info: "بانتظار معلومات", in_review: "قيد المراجعة", completed: "مكتملة", overdue: "متأخرة" };
  X.STATUS_CHIP = { new: "", in_progress: "navy", waiting_info: "warn", in_review: "review", completed: "good", overdue: "bad" };
  X.PRIORITY = { low: "منخفضة", medium: "متوسطة", high: "عالية", urgent: "عاجلة" };
  X.PRIORITY_CHIP = { low: "", medium: "", high: "warn", urgent: "bad" };
  X.PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };
  X.SEVERITY = { info: "معلومة", low: "منخفضة", medium: "متوسطة", high: "عالية", critical: "حرجة" };
  X.SEVERITY_CHIP = { info: "", low: "", medium: "warn", high: "bad", critical: "bad" };
  X.REMEDIATION = { open: "مفتوحة", in_progress: "قيد المعالجة", fixed: "عولجت", accepted: "مخاطرة مقبولة" };
  X.KIND = { template: "قالب", example: "مثال سابق", policy: "سياسة", other: "ملف" };
  X.ITEM_KIND = { link: "رابط", file: "ملف", deliverable: "تسليم نهائي", milestone: "معلم" };
  X.UPDATE_KIND = { created: "أُنشئت المهمة", status: "تغيّرت الحالة", assignee: "تغيّر المسؤول", priority: "تغيّرت الأولوية", due: "تغيّر الاستحقاق",
    title: "تغيّر العنوان", authorization: "تفويض أمني", note: "ملاحظة", review: "مراجعة المالك", link: "رابط", file: "ملف" };

  /* ───── تواريخ محلية (المشروع كله يعمل بالتاريخ المحلي لا UTC) ───── */
  const p2 = (n) => String(n).padStart(2, "0");
  X.dayOf = (d) => { const x = d instanceof Date ? d : new Date(d); return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`; };
  X.today = () => X.dayOf(new Date());
  X.addDays = (day, n) => { const [y, m, d] = String(day).slice(0, 10).split("-").map(Number); return X.dayOf(new Date(y, m - 1, d + n)); };
  X.daysFrom = (a, b) => { const f = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 864e5); };

  /* ───── حالة المهمة ───── */
  X.isOpen = (t) => t.status !== "completed";
  X.isOverdue = (t, today) => X.isOpen(t) && !!t.due_date && String(t.due_date).slice(0, 10) < (today || X.today());
  /* «متأخرة» حالة محسوبة لا مخزّنة */
  X.effStatus = (t, today) => (X.isOverdue(t, today) ? "overdue" : t.status);
  X.dueText = (t, today) => {
    if (!t.due_date) return "بلا موعد";
    const n = X.daysFrom(today || X.today(), t.due_date);
    if (!X.isOpen(t)) return "";
    if (n < 0) return n === -1 ? "متأخرة منذ يوم" : `متأخرة منذ ${-n} أيام`;
    if (n === 0) return "اليوم";
    if (n === 1) return "غدًا";
    return `بعد ${n} أيام`;
  };
  /* ترتيب القائمة: المتأخرة، فالأقرب موعدًا، فالأعلى أولوية، فالأحدث */
  X.taskSort = (a, b, today) => {
    const oa = X.isOverdue(a, today) ? 0 : 1, ob = X.isOverdue(b, today) ? 0 : 1;
    if (oa !== ob) return oa - ob;
    const ca = a.status === "completed" ? 1 : 0, cb = b.status === "completed" ? 1 : 0;
    if (ca !== cb) return ca - cb;
    const da = a.due_date || "9999-99-99", db = b.due_date || "9999-99-99";
    if (da !== db) return da < db ? -1 : 1;
    const pa = X.PRIORITY_RANK[a.priority], pb = X.PRIORITY_RANK[b.priority];
    if (pa !== pb) return pa - pb;
    return String(b.created_at).localeCompare(String(a.created_at));
  };

  /* ───── اقتراح القسم من نوع الخدمة (عربي أو إنجليزي لأن نموذج الموقع يخزّن نص لغة الزائر) ─────
     لا نقترح إلا عند وضوح الدلالة؛ والقرار النهائي للمالك دائمًا. */
  const RULES = [
    ["students", /تخرج|graduat|طالب|طلاب|student/i],
    ["price_lists", /قائمة\s*أسعار|قوائم\s*أسعار|منيو|price\s*list|menu/i],
    ["web", /موقع\s*إلكتروني|متجر\s*إلكتروني|website|web\s*site|e-?commerce|online\s*store/i]
  ];
  X.suggestRole = (service) => { const s = String(service || ""); const r = RULES.find(([, re]) => re.test(s)); return r ? r[0] : ""; };

  /* ───── مسودة رد للزبون (للمراجعة فقط؛ لا يُرسل شيء تلقائيًا) ───── */
  const isEnglish = (s) => /[a-z]/i.test(s) && !/[؀-ۿ]/.test(s);
  X.draftReply = (task, order) => {
    const name = (order && order.name) || "", service = (order && order.service) || task.title;
    const en = isEnglish(service);
    const wait = String(task.waiting_for || "").trim();
    if (en) {
      const hi = `Hello ${name}, this is AG Studio.`;
      if (task.status === "waiting_info" && wait) return `${hi} To continue with your request "${service}" we need the following from you:\n${wait}\nThank you.`;
      if (task.status === "completed") return `${hi} Your request "${service}" has been completed and reviewed. We'll send you the final delivery shortly.`;
      if (task.status === "in_review") return `${hi} Work on your request "${service}" is in final review. We'll update you soon.`;
      return `${hi} We received your request "${service}" and it is being handled. We'll follow up with you soon.`;
    }
    const hi = `مرحبًا ${name}، معك AG Studio.`;
    if (task.status === "waiting_info" && wait) return `${hi} لنتابع العمل على طلبك «${service}» نحتاج منك:\n${wait}\nشكرًا لتعاونك.`;
    if (task.status === "completed") return `${hi} اكتمل العمل على طلبك «${service}» وتمت مراجعته، وسنرسل لك التسليم قريبًا.`;
    if (task.status === "in_review") return `${hi} العمل على طلبك «${service}» في مرحلة المراجعة النهائية، وسنوافيك قريبًا.`;
    return `${hi} استلمنا طلبك «${service}» وهو قيد المتابعة الآن، وسنتواصل معك بالتفاصيل قريبًا.`;
  };

  /* ───── امتدادات الملفات المسموحة وأنواعها (يجب أن تطابق allowed_mime_types في الحاوية) ───── */
  X.FILE_TYPES = { html: "text/html", htm: "text/html", pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
    gif: "image/gif", txt: "text/plain", csv: "text/csv", zip: "application/zip", json: "application/json", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
  X.MAX_FILE = 20 * 1024 * 1024;
  X.fileExt = (name) => { const m = /\.([a-z0-9]{1,8})$/i.exec(String(name || "")); return m ? m[1].toLowerCase() : ""; };
  X.fileSize = (n) => (n == null ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
})();
