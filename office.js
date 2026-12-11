"use strict";
/* مركز الموظفين — المكتب الافتراضي: مبنى مقطوع بثلاثة طوابق + بنتهاوس المالك + مصعد، وصفحة لكل قسم.
   كل ما يظهر في الغرف (الإضاءة والأعداد) محسوب من المهام المسجّلة فعلًا؛ لا بيانات تجريبية.
   ملاحظة أمان: لا innerHTML؛ النصوص عبر textContent، وأيقونات SVG تُبنى بـ createElementNS. */
(() => {
  const X = window.AGX;
  const C = () => X.ctx;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const svg = (d, cls) => {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    if (cls) s.setAttribute("class", cls);
    const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.append(p);
    return s;
  };
  const FLOOR = { 4: "البنتهاوس", 3: "الطابق الثالث", 2: "الطابق الثاني", 1: "الطابق الأول" };
  const LIFT_IDX = { 3: 0, 2: 1, 1: 2 }; // موضع المقصورة داخل عمود المصعد (من الأعلى)
  const roleDef = (key) => X.ROLES.find((r) => r.key === key);
  const empOfRole = (key) => C().S.employees.find((e) => e.role_key === key);
  const titleOf = (key) => { const e = empOfRole(key); return e ? e.title : X.ROLE_TITLES[key]; };

  /* ───────────── إشعار: الميجريشن لم تُطبَّق بعد ───────────── */
  X.officeNotice = (root) => {
    const { h, S } = C();
    root.append(h("div", { class: "card notice", role: "status" },
      h("h3", { text: "مركز الموظفين غير مفعّل بعد" }),
      h("p", { text: "جداول المهام والموظفين لم تُنشأ في قاعدة البيانات بعد، لذلك لا تُعرض بيانات هنا. باقي أقسام اللوحة تعمل كالمعتاد." }),
      h("p", { class: "muted", text: "للتفعيل: افتح Supabase ← SQL Editor ← الصق القسم 10 من supabase/schema.sql وشغّله (التفاصيل في SETUP.md)، ثم حدّث هذه الصفحة." }),
      S.office && S.office.error ? h("p", { class: "muted", dir: "auto", text: "التفاصيل التقنية: " + S.office.error }) : null));
  };

  /* ───────────── إحصاءات غرفة ───────────── */
  function stats(key) {
    const { S } = C();
    const e = empOfRole(key), today = X.today();
    const mine = e ? S.tasks.filter((t) => t.employee_id === e.id) : [];
    const open = mine.filter(X.isOpen);
    return { e, mine, open: open.length, overdue: open.filter((t) => X.isOverdue(t, today)).length,
      review: open.filter((t) => t.status === "in_review").length, waiting: open.filter((t) => t.status === "waiting_info").length };
  }

  /* ───────────── المبنى ───────────── */
  function room(r, cab) {
    const { h, S, UI } = C();
    const st = S.office.ready ? stats(r.key) : null;
    const state = !st ? "s-off" : st.overdue ? "s-bad" : st.review || st.waiting ? "s-warn" : st.open ? "s-lit" : "s-off";
    const title = titleOf(r.key), who = st && st.e && st.e.name ? st.e.name : "لم يُعيَّن بعد";
    const label = st ? `${title}. رقم وظيفي ${X.empNo(r.key)}. ${who}. ${st.open} مهام مفتوحة${st.overdue ? `، ${st.overdue} متأخرة` : ""}${st.review ? `، ${st.review} بانتظار المراجعة` : ""}` : title;
    const moveLift = () => { if (r.floor <= 3) cab.style.setProperty("--lf", String(LIFT_IDX[r.floor])); };
    const el = h("button", { type: "button", class: `room ${state} r-${r.key}`, "data-role": r.key, "aria-label": label,
      onmouseenter: moveLift, onfocus: moveLift,
      onclick: () => {
        const f = Math.min(r.floor, 3);
        UI.lift = f; cab.style.setProperty("--lf", String(LIFT_IDX[f]));
        setTimeout(() => { location.hash = "#office/" + r.key; }, calm ? 0 : 380);
      } },
      h("span", { class: "wins", "aria-hidden": "true" }, h("i"), h("i"), h("i")),
      h("span", { class: "fl", text: FLOOR[r.floor] }),
      svg(r.icon, "rico"),
      h("span", { class: "eno", text: "رقم وظيفي " + X.empNo(r.key), dir: "auto" }),
      h("strong", { text: title }),
      h("span", { class: "who", text: who }),
      st ? h("span", { class: "meta" },
        h("span", { class: "n", text: `${st.open} مفتوحة` }),
        st.overdue ? h("span", { class: "chip bad", text: `${st.overdue} متأخرة` }) : null,
        st.review ? h("span", { class: "chip review", text: `${st.review} مراجعة` }) : null) : null);
    return el;
  }

  function building() {
    const { h, UI } = C();
    const cab = h("div", { class: "lift-cab", "aria-hidden": "true" }, h("i"), h("i"));
    cab.style.setProperty("--lf", String(LIFT_IDX[UI.lift || 1]));
    const shaft = h("div", { class: "shaft", "aria-hidden": "true" },
      h("span", { class: "slot", text: "3" }), h("span", { class: "slot", text: "2" }), h("span", { class: "slot", text: "1" }), cab);
    const by = (k) => X.ROLES.find((r) => r.key === k);
    return h("div", { class: "bld-wrap" },
      h("div", { class: "bld", role: "group", "aria-label": "مبنى المكتب: بنتهاوس المالك وثلاثة طوابق" },
        h("div", { class: "roof" }, h("span", { class: "neon", text: "AG STUDIO" }), h("span", { class: "sub", text: "مكتب الاستوديو" })),
        h("div", { class: "bld-body" },
          room(by("owner"), cab),
          room(by("web"), cab), room(by("cyber"), cab),
          room(by("price_lists"), cab), room(by("students"), cab),
          room(by("ops"), cab), room(by("hr"), cab),
          shaft),
        h("div", { class: "ground" }, h("span", { class: "door" }), h("span", { class: "door" }))),
      h("ul", { class: "legend", "aria-label": "دلالة الإضاءة" },
        h("li", {}, h("i", { class: "k lit" }), "نافذة مضيئة: مهام مفتوحة"),
        h("li", {}, h("i", { class: "k warn" }), "كهرمانية: بانتظار معلومات أو مراجعة"),
        h("li", {}, h("i", { class: "k bad" }), "حمراء: مهام متأخرة"),
        h("li", {}, h("i", { class: "k off" }), "خافتة: لا مهام مفتوحة")));
  }

  /* ───────────── صفحة المكتب (والتوجيه إلى القسم) ───────────── */
  X.renderOffice = (root) => {
    const { h, S, UI, head, btn } = C();
    const key = UI.sub;
    if (key && X.ROLE_KEYS.includes(key)) { renderDept(root, key); return; }
    root.append(head("المكتب", S.office.ready ? btn("＋ مهمة جديدة", "sm", () => X.openTask(null)) : null));
    if (!S.office.ready) X.officeNotice(root); else X.renderKpis(root);
    root.append(building(),
      h("p", { class: "muted office-note", text: "اضغط أي غرفة لفتح قسمها: الدور والمهام وحالة العمل والمراجع. الإضاءة والأعداد محسوبة من المهام المسجّلة فعلًا." }));
  };

  /* ───────────── مساعدات الأقسام ───────────── */
  function lazyBox(title, load, render, cls) {
    const { h, btn } = C();
    const box = h("section", { class: "card dept-sec " + (cls || "") }, h("h3", { text: title }));
    const slot = h("div", { class: "lazy" });
    box.append(slot);
    const run = async () => {
      slot.replaceChildren(h("p", { class: "muted", text: "جارٍ التحميل…" }));
      try { slot.replaceChildren(render(await load())); }
      catch (e) {
        if (e && e.status === 401) { C().act(async () => { throw e; }); return; }
        slot.replaceChildren(h("p", { class: "tnote bad", text: "تعذّر التحميل: " + ((e && e.message) || "") }), btn("إعادة المحاولة", "plain sm", run));
      }
    };
    run();
    return box;
  }
  const goTasks = (patch) => () => { C().UI.tk = Object.assign(X.tkDefault(), { status: "all" }, patch); };

  function deptNav(cur) {
    const { h } = C();
    return h("nav", { class: "chips dept-nav", "aria-label": "أقسام المكتب" }, X.ROLES.map((r) =>
      h("a", { class: "chip-btn", href: "#office/" + r.key, "aria-current": r.key === cur ? "page" : null, text: titleOf(r.key) })));
  }

  /* ───────────── بطاقة الدور وتعديلها ───────────── */
  function roleCard(e, key) {
    const { h, DB, btn, field, openModal, closeModal, toast, act, redraw, clean } = C();
    const duties = String(e.duties || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const card = h("section", { class: "card role-card" },
      h("div", { class: "row" }, h("h3", { text: e.title }), h("span", { class: "chip navy", text: FLOOR[roleDef(key).floor] })),
      h("p", { class: "who-line" }, "الرقم الوظيفي: ", h("b", { text: X.empNo(key) }), " · الاسم: ", h("b", { text: e.name || "لم يُعيَّن بعد" })),
      e.summary ? h("p", { class: "details", text: e.summary }) : null,
      duties.length ? h("div", {}, h("h4", { text: "المسؤوليات" }), h("ul", { class: "duties" }, duties.map((d) => h("li", { text: d })))) : null,
      e.policy ? h("div", { class: "policy" }, h("h4", { text: "سياسة القسم" }), h("p", { text: e.policy })) : null,
      h("div", { class: "btns" }, btn("تعديل بيانات الدور", "plain sm", () => {
        const err = h("p", { class: "form-err", role: "alert" });
        const f = h("form", { novalidate: true, onsubmit: (ev) => {
          ev.preventDefault();
          const row = { title: clean(f.elements.title.value).slice(0, 80), name: clean(f.elements.name.value).slice(0, 120),
            summary: f.elements.summary.value.trim().slice(0, 600), duties: f.elements.duties.value.trim().slice(0, 3000), policy: f.elements.policy.value.trim().slice(0, 2000) };
          if (!row.title) { err.textContent = "اكتب اسم الدور."; return; }
          act(async () => { Object.assign(e, await DB.update("employees", e.id, row)); closeModal(); toast("تم الحفظ."); redraw(); });
        } },
        field("اسم الدور", h("input", { name: "title", maxlength: 80, value: e.title })),
        field("اسم الموظف", h("input", { name: "name", maxlength: 120, value: e.name || "", placeholder: "اتركه فارغًا إن لم يُعيَّن أحد" }), "اختياري، ويمكن تغييره في أي وقت."),
        field("نبذة", h("textarea", { name: "summary", rows: 2, maxlength: 600, text: e.summary || "" })),
        field("المسؤوليات (سطر لكل بند)", h("textarea", { name: "duties", rows: 6, maxlength: 3000, text: e.duties || "" })),
        field("سياسة القسم", h("textarea", { name: "policy", rows: 3, maxlength: 2000, text: e.policy || "" })),
        err, h("div", { class: "form-actions" }, btn("إلغاء", "plain sm", closeModal), h("button", { class: "btn sm", type: "submit", text: "حفظ" })));
        openModal("تعديل بيانات: " + e.title, f);
      })));
    return card;
  }

  /* ───────────── حالة العمل ───────────── */
  function statusStrip(e) {
    const { h, S } = C();
    const mine = S.tasks.filter((t) => t.employee_id === e.id), today = X.today();
    const n = (st) => mine.filter((t) => X.effStatus(t, today) === st).length;
    const items = [["new", "جديدة"], ["in_progress", "قيد التنفيذ"], ["waiting_info", "بانتظار معلومات"], ["in_review", "قيد المراجعة"], ["overdue", "متأخرة"], ["completed", "مكتملة"]];
    return h("div", { class: "kpis status-strip" }, items.map(([k]) => {
      const cls = k === "overdue" && n(k) ? "neg" : k === "completed" ? "pos" : "";
      return h("a", { class: "card kpi kpi-link " + cls, href: "#tasks", onclick: goTasks({ emp: e.id, status: k === "new" ? "new" : k }),
        "aria-label": `${X.STATUS[k]}: ${n(k)}` }, h("small", { text: X.STATUS[k] }), h("strong", { text: String(n(k)) }));
    }));
  }

  /* ───────────── مهام القسم ───────────── */
  function deptTasks(e) {
    const { h, S, btn } = C();
    const today = X.today();
    const mine = S.tasks.filter((t) => t.employee_id === e.id);
    const open = mine.filter(X.isOpen).sort((a, b) => X.taskSort(a, b, today));
    const done = mine.filter((t) => !X.isOpen(t)).sort((a, b) => String(b.completed_at || b.updated_at).localeCompare(String(a.completed_at || a.updated_at)));
    const box = h("section", { class: "dept-sec" },
      h("div", { class: "row" }, h("h3", { text: `المهام المفتوحة (${open.length})` }), btn("＋ مهمة لهذا القسم", "sm", () => X.openTask(null, { employee_id: e.id }))));
    X.renderTaskCards(box, open, "لا مهام مفتوحة لهذا القسم.");
    if (done.length) {
      const d = h("details", { class: "done-box" }, h("summary", { text: `المكتملة (${done.length})` }));
      X.renderTaskCards(d, done.slice(0, 8), "");
      if (done.length > 8) d.append(h("a", { class: "btn plain sm", href: "#tasks", onclick: goTasks({ emp: e.id, status: "completed" }), text: "كل المكتملة" }));
      box.append(d);
    }
    return box;
  }

  /* ───────────── مراجع القسم (ملفات خاصة بروابط موقّعة قصيرة العمر) ───────────── */
  function openUpload(key) {
    const { h, DB, btn, field, sel, openModal, closeModal, toast, act, redraw, clean } = C();
    const err = h("p", { class: "form-err", role: "alert" });
    const fileIn = h("input", { type: "file", name: "file", accept: Object.keys(X.FILE_TYPES).map((x) => "." + x).join(",") });
    const checks = X.ROLES.map((r) => h("label", { class: "check" }, h("input", { type: "checkbox", name: "role", value: r.key, checked: r.key === key ? true : null }), h("span", { text: titleOf(r.key) })));
    const submit = h("button", { class: "btn sm", type: "submit", text: "رفع" });
    const f = h("form", { novalidate: true, onsubmit: (ev) => {
      ev.preventDefault();
      const file = fileIn.files[0];
      const roles = [...f.querySelectorAll('input[name="role"]:checked')].map((i) => i.value);
      const ext = file ? X.fileExt(file.name) : "";
      if (!file) { err.textContent = "اختر ملفًا."; return; }
      if (!X.FILE_TYPES[ext]) { err.textContent = "نوع الملف غير مدعوم. المسموح: " + Object.keys(X.FILE_TYPES).join("، "); return; }
      if (file.size > X.MAX_FILE) { err.textContent = "الحد الأقصى لحجم الملف 20 ميجابايت."; return; }
      if (!roles.length) { err.textContent = "حدّد قسمًا واحدًا على الأقل يرى هذا المرجع."; return; }
      const title = clean(f.elements.title.value).slice(0, 160) || file.name.replace(/\.[^.]+$/, "").slice(0, 160);
      err.textContent = ""; submit.disabled = true; submit.textContent = "جارٍ الرفع…";
      act(async () => {
        const path = `refs/${crypto.randomUUID()}.${ext}`;
        try {
          await DB.uploadStaffFile(path, file, X.FILE_TYPES[ext]);
          try {
            const row = await DB.insert("reference_files", { title, description: f.elements.description.value.trim().slice(0, 600), kind: f.elements.kind.value,
              role_keys: roles, customer_data: f.elements.cust.checked, storage_path: path, file_name: file.name.slice(0, 200), mime: X.FILE_TYPES[ext], size_bytes: file.size });
            C().S.refs.unshift(row);
          } catch (e2) { try { await DB.removeStaffFile(path); } catch (_) { /* لا شيء */ } throw e2; }
          closeModal(); toast("رُفع المرجع."); redraw();
        } finally { submit.disabled = false; submit.textContent = "رفع"; }
      });
    } },
    field("الملف (حتى 20 ميجابايت)", fileIn),
    field("العنوان", h("input", { name: "title", maxlength: 160, placeholder: "اختياري: يُستخدم اسم الملف إن تُرك فارغًا" })),
    h("div", { class: "two" }, field("النوع", sel("kind", Object.entries(X.KIND), "example")), field("وصف قصير", h("input", { name: "description", maxlength: 600 }))),
    h("fieldset", { class: "roles-pick" }, h("legend", { text: "الأقسام التي ترى هذا المرجع" }), checks),
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "cust" }),
      h("span", { text: "يحوي بيانات أو أعمال زبون (اسم، هاتف، روابط تواصل…)" })),
    h("p", { class: "muted", text: "الملفات تُخزَّن في حاوية خاصة ولا تُفتح إلا برابط مؤقت من هذه اللوحة. لا تُعدَّل الملفات الأصلية؛ يُرفع منها نسخة." }),
    err, h("div", { class: "form-actions" }, btn("إلغاء", "plain sm", closeModal), submit));
    openModal("رفع مرجع إلى المكتب", f);
  }

  function refFiles(key) {
    const { h, S, DB, btn, empty, confirmBox, act, toast, redraw } = C();
    const list = S.refs.filter((r) => key === "owner" || (r.role_keys || []).includes(key));
    const box = h("section", { class: "card dept-sec" },
      h("div", { class: "row" }, h("h3", { text: `المراجع والملفات (${list.length})` }), btn("＋ رفع مرجع", "plain sm", () => openUpload(key))));
    if (!list.length) { box.append(empty("لا مراجع مرتبطة بهذا القسم بعد. ارفع قالبًا أو مثالًا سابقًا من «رفع مرجع».")); return box; }
    box.append(h("ul", { class: "refs" }, list.map((r) => h("li", { class: "ref" },
      h("div", { class: "row" }, h("b", { text: r.title }), h("span", { class: "chip navy", text: X.KIND[r.kind] || "ملف" }),
        r.customer_data ? h("span", { class: "chip bad", text: "بيانات زبون — خاص" }) : null),
      r.description ? h("p", { class: "muted", text: r.description }) : null,
      h("p", { class: "muted small" }, `${r.file_name || ""} ${X.fileSize(r.size_bytes) ? "· " + X.fileSize(r.size_bytes) : ""}`.trim(),
        " · متاح لـ: ", (r.role_keys || []).map(titleOf).join("، ") || "المالك فقط"),
      h("div", { class: "btns" },
        btn("تنزيل / فتح", "plain sm", () => X.download(r.storage_path, r.file_name || r.title)),
        btn("حذف", "ghost-danger sm", async () => {
          if (!(await confirmBox(`حذف المرجع «${r.title}»؟ يُحذف الملف نهائيًا من التخزين.`, "حذف", true))) return;
          act(async () => {
            await DB.remove("reference_files", r.id);
            try { await DB.removeStaffFile(r.storage_path); } catch (_) { /* قد يكون محذوفًا */ }
            S.refs = S.refs.filter((x) => x.id !== r.id); toast("حُذف المرجع."); redraw();
          });
        }))))));
    return box;
  }

  /* ───────────── خصوصيات الأقسام ───────────── */
  function cyberExtras(e) {
    const { h, S, DB } = C();
    const mine = S.tasks.filter((t) => t.employee_id === e.id && X.isOpen(t));
    const noAuth = mine.filter((t) => !t.auth_confirmed_at);
    const frag = [h("section", { class: "card dept-sec guard" },
      h("h3", { text: "بوابة التفويض" }),
      h("p", { text: "يعمل هذا القسم على أنظمة مصرَّح بها فقط. لا يبدأ أي تقييم أو اختبار قبل أن يسجّل المالك تفويضًا صريحًا من مالك النظام بنطاق واضح؛ والقاعدة نفسها تمنع نقل المهمة إلى «قيد التنفيذ» أو «قيد المراجعة» أو «مكتملة» بدونه." }),
      h("p", { class: noAuth.length ? "tnote warn" : "tnote ok", text: noAuth.length ? `${noAuth.length} مهمة مفتوحة بلا تفويض مسجّل.` : "لا مهام مفتوحة بلا تفويض." }),
      noAuth.length ? X.taskList(noAuth, "", 5) : null)];
    frag.push(lazyBox("نتائج الفحص المفتوحة", () => DB.select("task_findings", "select=*&order=created_at.desc&limit=500"), (rows) => {
      const ids = new Set(S.tasks.filter((t) => t.employee_id === e.id).map((t) => t.id));
      const open = rows.filter((x) => ids.has(x.task_id) && x.remediation !== "fixed" && x.remediation !== "accepted");
      if (!open.length) return h("p", { class: "muted", text: "لا نتائج مفتوحة مسجّلة." });
      return h("ul", { class: "tlist" }, open.slice(0, 10).map((x) => {
        const t = S.tasks.find((y) => y.id === x.task_id);
        return h("li", { class: "tl" }, h("span", { class: "chip " + X.SEVERITY_CHIP[x.severity], text: X.SEVERITY[x.severity] }),
          h("button", { type: "button", class: "link", onclick: () => t && X.openTask(t), text: x.title }),
          h("span", { class: "muted", text: X.REMEDIATION[x.remediation] }));
      }));
    }));
    return frag;
  }

  function studentsExtras(e) {
    const { h, S, DB } = C();
    return [h("section", { class: "card dept-sec guard" }, h("h3", { text: "النزاهة الأكاديمية" }),
      h("p", { text: "نساعد الطالب على الفهم والتخطيط والتنفيذ والمراجعة، ولا ننجز عنه ما يُقيَّم عليه ولا نكتب عنه فروضًا أو أبحاثًا لتُقدَّم باسمه. التسليمات توثَّق على مراحل (معالم) ويحتفظ الطالب بمسودات عمله." })),
    lazyBox("المعالم القادمة", () => DB.select("task_items", "select=*&kind=eq.milestone&order=due_date.asc&limit=500"), (rows) => {
      const ids = new Set(S.tasks.filter((t) => t.employee_id === e.id).map((t) => t.id));
      const ms = rows.filter((m) => ids.has(m.task_id));
      if (!ms.length) return h("p", { class: "muted", text: "لا معالم مسجّلة بعد. أضفها من داخل المهمة." });
      const today = X.today();
      return h("ul", { class: "tlist" }, ms.slice(0, 12).map((m) => {
        const t = S.tasks.find((y) => y.id === m.task_id);
        return h("li", { class: "tl" }, h("span", { class: "chip " + (m.done ? "good" : m.due_date && m.due_date < today ? "bad" : ""), text: m.done ? "تم" : m.due_date && m.due_date < today ? "فات موعده" : "قادم" }),
          h("button", { type: "button", class: "link", onclick: () => t && X.openTask(t), text: m.title }),
          h("span", { class: "muted", text: `${t ? t.title : ""}${m.due_date ? " · " + m.due_date : ""}` }));
      }));
    })];
  }

  function priceExtras(e) {
    const { h, S, empty, fmtDate, localDay } = C();
    const mine = S.tasks.filter((t) => t.employee_id === e.id);
    const refs = S.refs.filter((r) => (r.role_keys || []).includes("price_lists"));
    const stamps = [...mine.map((t) => t.updated_at), ...refs.map((r) => r.created_at)].filter(Boolean).sort();
    const last = stamps.length ? stamps[stamps.length - 1] : null;
    const review = mine.filter((t) => t.status === "in_review");
    return [h("section", { class: "card dept-sec" }, h("h3", { text: "آخر تحديث لقوائم الأسعار" }),
      last ? h("p", { class: "big-date", text: fmtDate(localDay(last)) }) : empty("لا تحديثات مسجّلة بعد."),
      h("p", { class: "muted", text: "يُحسب من آخر تعديل على مهام القسم أو آخر مرجع أُضيف إليه." })),
    h("section", { class: "card dept-sec" }, h("h3", { text: `بانتظار المراجعة والاعتماد (${review.length})` }),
      review.length ? X.taskList(review, "", 6) : empty("لا قوائم بانتظار اعتمادك."),
      h("p", { class: "muted", text: "افتح المهمة لمراجعة التسليم النهائي ثم اعتمدها أو اطلب تعديلها." }))];
  }

  function hrExtras() {
    const { h, S, btn } = C();
    const today = X.today(), rep = X.buildReport(S.tasks, S.employees, today, today, today);
    const k = h("div", { class: "kpis" });
    [["أُنشئت اليوم", rep.created.length, ""], ["أُنجزت اليوم", rep.completed.length, "pos"], ["متأخرة", rep.overdue.length, rep.overdue.length ? "neg" : ""], ["بانتظار معلومات", rep.waiting.length, ""]]
      .forEach(([l, v, c]) => k.append(h("div", { class: "card kpi " + c }, h("small", { text: l }), h("strong", { text: String(v) }))));
    return [h("section", { class: "card dept-sec" }, h("h3", { text: "ملخص اليوم من البيانات المسجّلة" }), k,
      h("p", { class: "muted", text: "تُبنى التقارير اليومية والأسبوعية آليًا من المهام المسجّلة فقط." }),
      h("div", { class: "btns" }, h("a", { class: "btn sm", href: "#reports", text: "التقارير اليومية والأسبوعية" }), btn("نسخ تقرير اليوم", "plain sm", async () => {
        try { await navigator.clipboard.writeText(X.reportText(rep, "ملخص يومي", S.employees)); C().toast("نُسخ التقرير."); } catch (_) { C().toast("تعذّر النسخ تلقائيًا.", true); }
      })))];
  }

  function opsExtras() {
    const { h, S, empty } = C();
    const un = S.tasks.filter((t) => X.isOpen(t) && !t.employee_id);
    return [h("section", { class: "card dept-sec" }, h("h3", { text: `مهام مفتوحة بلا مسؤول (${un.length})` }),
      un.length ? X.taskList(un, "", 8) : empty("كل المهام المفتوحة مُسنَدة."),
      h("p", { class: "muted", text: "تنسيق الإسناد من مسؤولية هذا القسم تحت إشراف المالك." }))];
  }

  /* ───────────── صفحة القسم ───────────── */
  function renderDept(root, key) {
    const { h, S, DB, head, btn, act, redraw } = C();
    const r = roleDef(key);
    root.append(head(titleOf(key), h("a", { class: "btn plain sm", href: "#office", text: "← العودة إلى المكتب" })), deptNav(key));
    if (!S.office.ready) { X.officeNotice(root); return; }
    const e = empOfRole(key);
    if (!e) {
      root.append(h("div", { class: "card notice" }, h("h3", { text: "لا يوجد سجل لهذا الدور" }),
        h("p", { text: "حُذف سجل هذا الدور من قاعدة البيانات. يمكنك إعادة إنشائه." }),
        btn("إنشاء السجل", "sm", () => act(async () => { S.employees.push(await DB.insert("employees", { role_key: key, title: X.ROLE_TITLES[key] })); redraw(); }))));
      return;
    }
    root.append(h("div", { class: "dept-grid" }, roleCard(e, key), statusStrip(e)));
    if (key === "owner") X.renderDashboard(root);
    const extras = { cyber: cyberExtras, students: studentsExtras, price_lists: priceExtras, hr: hrExtras, ops: opsExtras }[key];
    if (extras) root.append(...extras(e));
    root.append(deptTasks(e), refFiles(key));
    void r;
  }
})();
