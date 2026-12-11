"use strict";
/* مركز الموظفين — المهام: القائمة واللوحة والمرشّحات، نافذة المهمة (تفاصيل، الطلب الأصلي، مراجعة المالك، التفويض الأمني،
   الروابط والملفات والمعالم، نتائج الفحص، مسودة الرد، سجل التحديثات)، وتحويل الطلبات إلى مهام.
   ملاحظة أمان: لا innerHTML؛ كل نص يدخل الصفحة عبر textContent (دالة h). */
(() => {
  const X = window.AGX;
  const C = () => X.ctx;
  const URL_OK = /^https?:\/\/[^\s]+$/i;
  const COLS = ["new", "in_progress", "waiting_info", "in_review", "completed"];

  /* رسائل قاعدة البيانات المعروفة بالعربية */
  const MSG = {
    authorization_required: "مهام الأمن السيبراني تتطلب تفويضًا مسجّلًا من مالك النظام قبل بدء التنفيذ أو المراجعة أو الإكمال.",
    not_in_review: "المراجعة ممكنة فقط للمهام التي حالتها «قيد المراجعة».",
    note_required: "اكتب ملاحظة التعديل المطلوب.",
    bad_decision: "قرار غير صالح.",
    forbidden: "لا صلاحية لهذه العملية."
  };
  async function run(fn) {
    return C().act(async () => {
      try { return await fn(); }
      catch (e) {
        const k = Object.keys(MSG).find((m) => String((e && e.message) || "").includes(m));
        if (k) throw Object.assign(new Error(MSG[k]), { status: e.status === 401 ? 401 : undefined });
        throw e;
      }
    });
  }

  X.tkDefault = () => ({ status: "open", emp: "all", pri: "all", when: "all", q: "", view: "list" });
  const tk = () => (C().UI.tk = C().UI.tk || X.tkDefault());
  X.sortedEmployees = () => C().S.employees.slice().sort((a, b) => X.ROLE_KEYS.indexOf(a.role_key) - X.ROLE_KEYS.indexOf(b.role_key));
  const empOf = (id) => C().S.employees.find((e) => e.id === id);
  const roleOf = (t) => { const e = empOf(t.employee_id); return e ? e.role_key : ""; };
  const empOpts = (blank) => [["", blank || "— بلا مسؤول —"], ...X.sortedEmployees().map((e) => [e.id, X.empLabel(e)])];
  X.reviewCount = () => { const { S } = C(); return S.office && S.office.ready ? S.tasks.filter((t) => t.status === "in_review").length : 0; };

  /* ───────────── تنزيل ملف عبر رابط موقّع قصير العمر ───────────── */
  X.download = (path, name) => run(async () => {
    const { h, DB } = C();
    const a = h("a", { href: await DB.signStaffFile(path, name), target: "_blank", rel: "noopener noreferrer" });
    document.body.append(a); a.click(); a.remove();
  });

  /* ───────────── بطاقة المهمة ───────────── */
  X.taskCard = (t) => {
    const { h, S } = C();
    const st = X.effStatus(t), e = empOf(t.employee_id), o = t.order_id ? S.orders.find((x) => x.id === t.order_id) : null;
    const due = X.dueText(t);
    const noAuth = roleOf(t) === "cyber" && !t.auth_confirmed_at && X.isOpen(t);
    return h("article", { class: "card tcard" + (st === "overdue" ? " is-overdue" : ""), tabindex: "0", role: "button", "aria-label": `مهمة: ${t.title}`,
      onclick: () => X.openTask(t), onkeydown: (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); X.openTask(t); } } },
      h("div", { class: "row" }, h("h4", { text: t.title }), h("span", { class: "chip " + (X.STATUS_CHIP[st] || ""), text: X.STATUS[st] })),
      h("div", { class: "sub" },
        h("span", { class: "chip navy", text: e ? `${X.empNo(e.role_key)} · ${e.title}` : "غير مُسنَدة" }),
        t.priority !== "medium" ? h("span", { class: "chip " + X.PRIORITY_CHIP[t.priority], text: "أولوية " + X.PRIORITY[t.priority] }) : null,
        due ? h("span", { class: "due" + (st === "overdue" ? " bad" : ""), text: (t.due_date ? t.due_date + " · " : "") + due }) : null,
        noAuth ? h("span", { class: "chip bad", text: "بلا تفويض" }) : null),
      o ? h("p", { class: "muted tmeta", text: "من طلب: " + o.service }) : null,
      t.status === "waiting_info" && t.waiting_for ? h("p", { class: "details", text: "ينقص: " + t.waiting_for }) : null,
      t.status === "in_review" ? h("p", { class: "details rev", text: "بانتظار مراجعتك" }) : null);
  };
  X.renderTaskCards = (root, list, emptyText) => {
    const { h, empty, rv } = C();
    if (!list.length) { root.append(empty(emptyText)); return; }
    const grid = h("div", { class: "list" });
    list.forEach((t, i) => grid.append(rv(X.taskCard(t), i)));
    root.append(grid);
  };

  /* ───────────── تبويب المهام ───────────── */
  X.renderTasks = (root) => {
    const { h, S, head, btn, sel, rv } = C();
    root.append(head("المهام", btn("＋ مهمة جديدة", "sm", () => X.openTask(null))));
    if (!S.office.ready) { X.officeNotice(root); return; }
    const f = tk(), today = X.today();
    const cnt = (fn) => S.tasks.filter(fn).length;
    const chips = [["open", "المفتوحة", (t) => X.isOpen(t)], ["all", "الكل", () => true], ["new", "جديدة", (t) => t.status === "new"],
      ["in_progress", "قيد التنفيذ", (t) => t.status === "in_progress"], ["waiting_info", "بانتظار معلومات", (t) => t.status === "waiting_info"],
      ["in_review", "قيد المراجعة", (t) => t.status === "in_review"], ["overdue", "متأخرة", (t) => X.isOverdue(t, today)],
      ["completed", "مكتملة", (t) => t.status === "completed"]];
    root.append(h("div", { class: "chips" }, chips.map(([k, t, fn]) => {
      const n = cnt(fn), alert = n > 0 && (k === "overdue" || k === "in_review" || k === "waiting_info");
      return h("button", { type: "button", class: "chip-btn" + (alert ? " alert-" + k : ""), "aria-pressed": f.status === k ? "true" : "false",
        onclick: () => { f.status = k; C().redraw(); } }, t, h("b", { text: n }));
    })));
    const pick = (name, opts, key) => { const s = sel(name, opts, f[key]); s.setAttribute("aria-label", name); s.addEventListener("change", () => { f[key] = s.value; C().redraw(); }); return s; };
    const q = h("input", { class: "search", type: "search", placeholder: "بحث في المهام…", value: f.q, "aria-label": "بحث",
      oninput: (e) => { f.q = e.target.value; clearTimeout(q.t); q.t = setTimeout(() => { C().redraw(); const n = document.querySelector("#view-tasks .search"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); } });
    root.append(h("div", { class: "filters" },
      pick("الموظف", [["all", "كل الموظفين"], ["none", "غير مُسنَدة"], ...X.sortedEmployees().map((e) => [e.id, X.empLabel(e)])], "emp"),
      pick("الأولوية", [["all", "كل الأولويات"], ...Object.entries(X.PRIORITY)], "pri"),
      pick("التاريخ", [["all", "كل المواعيد"], ["today", "تستحق اليوم"], ["week", "خلال 7 أيام"], ["overdue", "متأخرة"], ["nodate", "بلا موعد"]], "when"),
      q,
      h("div", { class: "seg", role: "group", "aria-label": "طريقة العرض" }, [["list", "قائمة"], ["board", "لوحة"]].map(([k, t]) =>
        h("button", { type: "button", class: "chip-btn", "aria-pressed": f.view === k ? "true" : "false", onclick: () => { f.view = k; C().redraw(); } }, t)))));

    const term = f.q.trim().toLowerCase();
    const list = S.tasks.filter((t) => {
      const st = X.effStatus(t, today);
      if (f.status === "open" ? !X.isOpen(t) : f.status === "overdue" ? st !== "overdue" : f.status !== "all" && t.status !== f.status) return false;
      if (f.emp === "none" ? t.employee_id : f.emp !== "all" && t.employee_id !== f.emp) return false;
      if (f.pri !== "all" && t.priority !== f.pri) return false;
      if (f.when === "today" && !(X.isOpen(t) && t.due_date === today)) return false;
      if (f.when === "week" && !(X.isOpen(t) && t.due_date && t.due_date >= today && t.due_date <= X.addDays(today, 7))) return false;
      if (f.when === "overdue" && st !== "overdue") return false;
      if (f.when === "nodate" && t.due_date) return false;
      if (term && !`${t.title} ${t.description}`.toLowerCase().includes(term)) return false;
      return true;
    }).sort((a, b) => X.taskSort(a, b, today));

    if (!S.tasks.length) { root.append(C().empty("لا توجد مهام بعد. حوّل طلبًا وارد من تبويب «الطلبيات» أو أنشئ مهمة جديدة.")); return; }
    if (!list.length) { root.append(C().empty("لا مهام تطابق هذه المرشّحات.")); return; }
    if (f.view === "board") {
      const board = h("div", { class: "tboard" });
      COLS.forEach((c, i) => {
        const items = list.filter((t) => t.status === c);
        board.append(h("section", { class: "tcol" }, h("header", {}, h("span", { text: X.STATUS[c] }), h("span", { class: "count", text: items.length })),
          items.length ? items.map((t, k) => rv(X.taskCard(t), k + i)) : h("div", { class: "col-empty", text: "لا مهام" })));
      });
      root.append(board);
    } else X.renderTaskCards(root, list, "لا مهام.");
  };

  /* ───────────── مكوّنات داخل نافذة المهمة ───────────── */
  const sec = (title, ...kids) => C().h("section", { class: "tsec" }, C().h("h3", { text: title }), kids);
  const note = (text, cls) => C().h("p", { class: "tnote " + (cls || ""), text });
  const stamp = (iso) => { const { fmtDate, localDay, fmtTime } = C(); return `${fmtDate(localDay(iso))} ${fmtTime(iso)}`; };

  function orderBlock(t) {
    const { h, S, btn, waHref } = C();
    const o = S.orders.find((x) => x.id === t.order_id);
    if (!o) return sec("الطلب الأصلي", note("الطلب الأصلي لم يعد موجودًا (حُذف)."));
    const secret = h("div", { class: "reveal-box", hidden: true },
      h("div", {}, "الاسم: ", h("b", { text: o.name })), h("div", {}, "الهاتف: ", h("bdi", { dir: "ltr", text: o.phone })),
      h("a", { class: "btn plain sm", href: waHref(o.phone, `مرحبًا ${o.name}، معك AG Studio بخصوص طلبك: ${o.service}.`), target: "_blank", rel: "noopener noreferrer", text: "فتح محادثة واتساب (إرسال يدوي)" }));
    const toggle = btn("إظهار بيانات الزبون", "plain sm", () => { secret.hidden = !secret.hidden; toggle.textContent = secret.hidden ? "إظهار بيانات الزبون" : "إخفاء بيانات الزبون"; });
    return sec("الطلب الأصلي", h("div", { class: "row" }, h("span", { class: "chip navy", text: o.service }),
      h("span", { class: "chip " + (o.source === "whatsapp" ? "wa" : ""), text: o.source === "whatsapp" ? "واتساب" : "الموقع" }),
      h("span", { class: "muted", text: stamp(o.created_at) })),
      o.details ? h("p", { class: "details", text: o.details }) : note("لا تفاصيل مكتوبة في الطلب."),
      note("بيانات الاتصال بالزبون لا تُنسخ إلى المهمة؛ تُقرأ من الطلب الأصلي وتبقى مخفية حتى تحتاجها.", "muted"), toggle, secret);
  }

  function reviewBlock(t, done) {
    const { h, DB, btn, toast } = C();
    if (t.status !== "in_review") return t.review_note ? sec("ملاحظة المالك الأخيرة", h("p", { class: "details", text: t.review_note })) : null;
    const ta = h("textarea", { rows: 3, maxlength: 2000, placeholder: "ملاحظات المراجعة (مطلوبة عند طلب التعديل)", "aria-label": "ملاحظات المراجعة" });
    const go = (decision, msg) => run(async () => {
      await DB.rpc("review_task", { p_id: t.id, p_decision: decision, p_note: ta.value.trim().slice(0, 2000) });
      toast(msg); await done();
    });
    return sec("مراجعة النتيجة", note("راجع التسليمات النهائية أدناه ثم اعتمد النتيجة أو اطلب تعديلها.", "muted"), ta,
      h("div", { class: "form-actions" }, btn("طلب تعديل", "ghost-danger sm", () => go("revise", "أُعيدت المهمة إلى «قيد التنفيذ» مع ملاحظتك.")),
        btn("اعتماد النتيجة", "ok sm", () => go("approve", "اعتُمدت النتيجة وأُغلقت المهمة."))));
  }

  function authBlock(t, done) {
    const { h, DB, btn, toast, field, confirmBox } = C();
    const f = h("form", { novalidate: true, class: "inline-form", onsubmit: (e) => {
      e.preventDefault();
      const scope = f.elements.scope.value.trim().slice(0, 500);
      if (!f.elements.ok.checked || !scope) { err.textContent = "أكّد التفويض واكتب نطاقه (النظام/النطاق المصرَّح به)."; return; }
      run(async () => { Object.assign(t, await DB.update("tasks", t.id, { auth_confirmed_at: new Date().toISOString(), auth_scope: scope, auth_note: f.elements.note.value.trim().slice(0, 1000) })); toast("سُجّل التفويض."); await done(); });
    } });
    const err = h("p", { class: "form-err", role: "alert" });
    f.append(field("نطاق التفويض (الأنظمة والنطاقات المصرَّح باختبارها)", h("input", { name: "scope", maxlength: 500, value: t.auth_scope || "" })),
      field("ملاحظة التفويض (من فوّض، وبأي وسيلة، وبتاريخ)", h("textarea", { name: "note", rows: 2, maxlength: 1000, text: t.auth_note || "" })),
      h("label", { class: "check" }, h("input", { type: "checkbox", name: "ok", checked: t.auth_confirmed_at ? true : null }), h("span", { text: "أؤكد أن مالك النظام فوّض بهذا التقييم صراحةً" })),
      err, h("div", { class: "form-actions" },
        t.auth_confirmed_at ? btn("سحب التفويض", "ghost-danger sm", async () => {
          if (await confirmBox("سحب التفويض؟ لا يمكن سحبه والمهمة قيد التنفيذ أو المراجعة.", "سحب", true))
            run(async () => { Object.assign(t, await DB.update("tasks", t.id, { auth_confirmed_at: null })); toast("سُحب التفويض."); await done(); });
        }) : null, h("button", { class: "btn sm", type: "submit", text: "حفظ التفويض" })));
    return sec("تفويض مالك النظام", t.auth_confirmed_at
      ? h("p", { class: "tnote ok", text: `التفويض مسجّل منذ ${stamp(t.auth_confirmed_at)}.` })
      : note("لا يُنفَّذ أي تقييم أو اختبار أمني قبل تسجيل تفويض صريح من مالك النظام. لن يسمح النظام ببدء التنفيذ بدونه.", "bad"), f);
  }

  /* عناصر المهمة: روابط وملفات وتسليمات ومعالم */
  function itemsBlock(t, items, reload) {
    const { h, DB, btn, field, sel, toast, confirmBox, fmtDate } = C();
    const box = sec("الروابط والملفات والتسليمات والمعالم");
    const holder = h("div", { class: "inline-slot" });
    const add = (kind) => {
      const isFile = kind === "file" || kind === "deliverable-file", isMs = kind === "milestone";
      const err = h("p", { class: "form-err", role: "alert" });
      const fileIn = isFile ? h("input", { type: "file", name: "file", accept: Object.keys(X.FILE_TYPES).map((x) => "." + x).join(",") }) : null;
      const f = h("form", { novalidate: true, class: "inline-form", onsubmit: (e) => {
        e.preventDefault();
        const title = f.elements.title.value.trim().slice(0, 160);
        if (!title && !isFile) { err.textContent = "اكتب العنوان."; return; }
        run(async () => {
          if (isFile) {
            const file = fileIn.files[0];
            if (!file) { err.textContent = "اختر ملفًا."; return; }
            const ext = X.fileExt(file.name);
            if (!X.FILE_TYPES[ext]) { err.textContent = "نوع الملف غير مدعوم."; return; }
            if (file.size > X.MAX_FILE) { err.textContent = "الحد الأقصى لحجم الملف 20 ميجابايت."; return; }
            const path = `tasks/${t.id}/${crypto.randomUUID()}.${ext}`;
            await DB.uploadStaffFile(path, file, X.FILE_TYPES[ext]);
            try {
              await DB.insert("task_items", { task_id: t.id, kind: f.elements.deliv && f.elements.deliv.checked ? "deliverable" : "file", title: title || file.name.slice(0, 160), storage_path: path,
                file_name: file.name.slice(0, 200), mime: X.FILE_TYPES[ext], size_bytes: file.size });
            } catch (e2) { try { await DB.removeStaffFile(path); } catch (_) { /* لا شيء */ } throw e2; }
            await DB.insert("task_updates", { task_id: t.id, kind: "file", to_value: (title || file.name).slice(0, 300) });
          } else {
            const url = isMs ? "" : f.elements.url.value.trim();
            if (!isMs && !URL_OK.test(url)) { err.textContent = "اكتب رابطًا صحيحًا يبدأ بـ https:// أو http://"; return; }
            await DB.insert("task_items", { task_id: t.id, kind: isMs ? "milestone" : kind === "deliverable" ? "deliverable" : "link", title, url,
              due_date: isMs && f.elements.due.value ? f.elements.due.value : null });
            if (!isMs) await DB.insert("task_updates", { task_id: t.id, kind: "link", to_value: title.slice(0, 300) });
          }
          toast("أُضيف."); await reload();
        });
      } });
      f.append(...[isFile ? field("الملف", fileIn) : null,
        field(isMs ? "عنوان المعلم" : "العنوان", h("input", { name: "title", maxlength: 160, placeholder: isFile ? "اختياري: يُستخدم اسم الملف إن تُرك فارغًا" : "" })),
        !isFile && !isMs ? field("الرابط", h("input", { name: "url", dir: "ltr", maxlength: 500, placeholder: "https://…" })) : null,
        isMs ? field("موعد المعلم (اختياري)", h("input", { name: "due", type: "date" })) : null,
        isFile ? h("label", { class: "check" }, h("input", { type: "checkbox", name: "deliv" }), h("span", { text: "هذا تسليم نهائي (للمراجعة)" })) : null,
        err, h("div", { class: "form-actions" }, btn("إلغاء", "plain sm", () => holder.replaceChildren()), h("button", { class: "btn sm", type: "submit", text: "إضافة" }))].filter(Boolean));
      holder.replaceChildren(f);
    };
    box.append(h("div", { class: "btns" }, btn("＋ رابط", "plain sm", () => add("link")), btn("＋ ملف", "plain sm", () => add("file")),
      btn("＋ رابط تسليم نهائي", "plain sm", () => add("deliverable")), btn("＋ معلم", "plain sm", () => add("milestone"))), holder);
    const groups = [["milestone", "المعالم"], ["deliverable", "التسليمات النهائية"], ["file", "الملفات"], ["link", "الروابط"]];
    if (!items.length) box.append(note("لا عناصر بعد.", "muted"));
    groups.forEach(([k, title]) => {
      const list = items.filter((i) => i.kind === k);
      if (!list.length) return;
      box.append(h("h4", { class: "gtitle", text: title }), h("ul", { class: "ilist" }, list.map((i) => {
        const main = i.kind === "milestone"
          ? h("label", { class: "check" }, h("input", { type: "checkbox", checked: i.done ? true : null, onchange: (e) => run(async () => { await DB.update("task_items", i.id, { done: e.target.checked }); await reload(); }) }),
              h("span", { text: i.title + (i.due_date ? " — " + fmtDate(i.due_date) : "") }))
          : i.storage_path ? h("button", { type: "button", class: "link", onclick: () => X.download(i.storage_path, i.file_name || i.title), text: `${i.title} (${X.fileSize(i.size_bytes) || "ملف"})` })
          : URL_OK.test(i.url) ? h("a", { href: i.url, target: "_blank", rel: "noopener noreferrer", text: i.title }) : h("span", { text: i.title });
        return h("li", {}, main, h("button", { type: "button", class: "link bad", onclick: async () => {
          if (!(await confirmBox(`حذف «${i.title}»؟`, "حذف", true))) return;
          run(async () => { await DB.remove("task_items", i.id); if (i.storage_path) { try { await DB.removeStaffFile(i.storage_path); } catch (_) { /* قد يكون محذوفًا */ } } await reload(); });
        }, text: "حذف" }));
      })));
    });
    void sel;
    return box;
  }

  /* نتائج الفحص الأمني وتتبّع المعالجة */
  function findingsBlock(t, list, reload) {
    const { h, DB, btn, field, sel, confirmBox } = C();
    const box = sec("نتائج الفحص والمعالجة");
    const holder = h("div", { class: "inline-slot" });
    const form = (fd) => {
      const v = fd || { title: "", severity: "medium", description: "", recommendation: "", remediation: "open" };
      const err = h("p", { class: "form-err", role: "alert" });
      const f = h("form", { novalidate: true, class: "inline-form", onsubmit: (e) => {
        e.preventDefault();
        const title = f.elements.title.value.trim().slice(0, 160);
        if (!title) { err.textContent = "اكتب عنوان النتيجة."; return; }
        const row = { title, severity: f.elements.severity.value, description: f.elements.description.value.trim().slice(0, 2000),
          recommendation: f.elements.recommendation.value.trim().slice(0, 2000), remediation: f.elements.remediation.value };
        run(async () => { if (fd) await DB.update("task_findings", fd.id, row); else await DB.insert("task_findings", { ...row, task_id: t.id }); holder.replaceChildren(); await reload(); });
      } },
      field("عنوان النتيجة", h("input", { name: "title", maxlength: 160, value: v.title })),
      h("div", { class: "two" }, field("الخطورة", sel("severity", Object.entries(X.SEVERITY), v.severity)), field("حالة المعالجة", sel("remediation", Object.entries(X.REMEDIATION), v.remediation))),
      field("الوصف والأثر", h("textarea", { name: "description", rows: 2, maxlength: 2000, text: v.description })),
      field("التوصية", h("textarea", { name: "recommendation", rows: 2, maxlength: 2000, text: v.recommendation })),
      err, h("div", { class: "form-actions" }, btn("إلغاء", "plain sm", () => holder.replaceChildren()), h("button", { class: "btn sm", type: "submit", text: "حفظ" })));
      holder.replaceChildren(f);
    };
    box.append(h("div", { class: "btns" }, btn("＋ نتيجة جديدة", "plain sm", () => form(null))), holder);
    if (!list.length) box.append(note("لم تُسجَّل نتائج بعد.", "muted"));
    list.forEach((x) => box.append(h("article", { class: "finding" },
      h("div", { class: "row" }, h("b", { text: x.title }), h("span", { class: "chip " + X.SEVERITY_CHIP[x.severity], text: X.SEVERITY[x.severity] }),
        h("span", { class: "chip " + (x.remediation === "fixed" ? "good" : x.remediation === "open" ? "warn" : ""), text: X.REMEDIATION[x.remediation] })),
      x.description ? h("p", { class: "details", text: x.description }) : null,
      x.recommendation ? h("p", { class: "muted", text: "التوصية: " + x.recommendation }) : null,
      h("div", { class: "btns" }, btn("تعديل", "plain sm", () => form(x)),
        btn("حذف", "ghost-danger sm", async () => { if (await confirmBox(`حذف «${x.title}»؟`, "حذف", true)) run(async () => { await DB.remove("task_findings", x.id); await reload(); }); })))));
    return box;
  }

  /* مسودة رد للزبون: تُعدّ للمراجعة فقط ولا تُرسل أبدًا تلقائيًا */
  function replyBlock(t) {
    const { h, S, DB, btn, toast, waHref } = C();
    const o = S.orders.find((x) => x.id === t.order_id);
    if (!o) return null;
    const ta = h("textarea", { rows: 5, maxlength: 2000, "aria-label": "مسودة الرد", placeholder: "لا توجد مسودة محفوظة. اضغط «توليد مسودة» أو اكتب ردك." });
    ta.value = t.reply_draft || "";
    const wa = h("a", { class: "btn plain sm", href: "#", target: "_blank", rel: "noopener noreferrer", text: "فتح في واتساب (ترسله أنت يدويًا)",
      onclick: () => { wa.href = waHref(o.phone, ta.value); } });
    return sec("رد مقترح على الزبون", note("مسودة للمراجعة فقط: لا يُرسل النظام أي رسالة تلقائيًا. عدّل النص ثم أرسله بنفسك إن رأيت ذلك.", "muted"), ta,
      h("div", { class: "form-actions" },
        btn("توليد مسودة", "plain sm", () => { ta.value = X.draftReply(t, o); }),
        btn("نسخ", "plain sm", async () => { try { await navigator.clipboard.writeText(ta.value); toast("نُسخ النص."); } catch (_) { toast("تعذّر النسخ تلقائيًا.", true); } }),
        wa,
        btn("حفظ المسودة", "sm", () => run(async () => { Object.assign(t, await DB.update("tasks", t.id, { reply_draft: ta.value.trim().slice(0, 2000) })); toast("حُفظت المسودة."); }))));
  }

  /* سجل التحديثات: من غيّر ماذا ومتى */
  function historyText(u) {
    const S = X.STATUS, P = X.PRIORITY;
    switch (u.kind) {
      case "created": return "أُنشئت المهمة: " + u.to_value;
      case "status": return `الحالة: ${S[u.from_value] || u.from_value} ← ${S[u.to_value] || u.to_value}`;
      case "priority": return `الأولوية: ${P[u.from_value] || u.from_value} ← ${P[u.to_value] || u.to_value}`;
      case "assignee": return `المسؤول: ${u.from_value || "—"} ← ${u.to_value || "—"}`;
      case "due": return `الاستحقاق: ${u.from_value || "—"} ← ${u.to_value || "—"}`;
      case "title": return `العنوان: «${u.from_value}» ← «${u.to_value}»`;
      case "authorization": return u.to_value === "revoked" ? "سُحب تفويض مالك النظام" : "سُجّل تفويض مالك النظام: " + (u.note || "");
      case "review": return (u.to_value === "approve" ? "اعتمد المالك النتيجة" : "طلب المالك تعديلات") + (u.note ? ": " + u.note : "");
      case "file": return "أُضيف ملف: " + u.to_value;
      case "link": return "أُضيف رابط: " + u.to_value;
      default: return u.note;
    }
  }
  function historyBlock(t, updates, reload) {
    const { h, DB, btn, sel, field, toast } = C();
    const ta = h("textarea", { rows: 2, maxlength: 2000, placeholder: "أضف ملاحظة إلى سجل المهمة…", "aria-label": "ملاحظة" });
    const who = sel("who", [["", "بصفتي (حساب الإدارة)"], ...X.sortedEmployees().map((e) => [e.id, "نيابةً عن: " + X.empLabel(e)])], "");
    const box = sec("سجل التحديثات", h("div", { class: "inline-form" }, ta, field("مُسجَّلة", who),
      h("div", { class: "form-actions" }, btn("إضافة ملاحظة", "sm", () => {
        const text = ta.value.trim().slice(0, 2000);
        if (!text) return;
        run(async () => { await DB.insert("task_updates", { task_id: t.id, kind: "note", note: text, for_employee_id: who.value || null }); toast("أُضيفت الملاحظة."); await reload(); });
      }))));
    const list = updates.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    box.append(list.length ? h("ul", { class: "hist" }, list.map((u) => {
      const e = u.for_employee_id ? empOf(u.for_employee_id) : null;
      return h("li", {}, h("span", { class: "hwho", text: `${stamp(u.created_at)} — حساب الإدارة (المالك)${e ? " نيابةً عن " + X.empNo(e.role_key) + " · " + e.title : ""}` }),
        h("span", { class: "chip", text: X.UPDATE_KIND[u.kind] || u.kind }), h("span", { class: "htxt", text: historyText(u) }));
    })) : note("لا سجل بعد.", "muted"));
    return box;
  }

  /* ───────────── نافذة المهمة ───────────── */
  X.openTask = (t, preset) => {
    const { h, S, DB, btn, field, sel, openModal, closeModal, toast, confirmBox, redraw, clean } = C();
    const isNew = !t;
    const v = t || Object.assign({ title: "", description: "", employee_id: "", due_date: "", priority: "medium", status: "new", waiting_for: "" }, preset || {});
    const err = h("p", { class: "form-err", role: "alert" });
    const f = h("form", { novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const title = clean(f.elements.title.value).slice(0, 160);
      if (!title) { err.textContent = "اكتب عنوان المهمة."; return; }
      const row = { title, description: f.elements.description.value.trim().slice(0, 4000), employee_id: f.elements.emp.value || null, due_date: f.elements.due.value || null,
        priority: f.elements.pri.value, status: f.elements.status.value, waiting_for: f.elements.waiting.value.trim().slice(0, 1000) };
      run(async () => {
        if (isNew) { const r = await DB.insert("tasks", { ...row, ...(preset && preset.order_id ? { order_id: preset.order_id } : {}) }); S.tasks.unshift(r); toast("أُنشئت المهمة."); redraw(); X.openTask(r); }
        else { Object.assign(t, await DB.update("tasks", t.id, row)); toast("تم الحفظ."); redraw(); X.openTask(t); }
      });
    } },
    field("عنوان المهمة", h("input", { name: "title", required: true, maxlength: 160, value: v.title })),
    field("الوصف", h("textarea", { name: "description", rows: 4, maxlength: 4000, text: v.description })),
    h("div", { class: "two" }, field("المسؤول (الدور/الموظف)", sel("emp", empOpts(), v.employee_id || "")), field("موعد التسليم", h("input", { name: "due", type: "date", value: v.due_date || "" }))),
    h("div", { class: "two" }, field("الأولوية", sel("pri", Object.entries(X.PRIORITY), v.priority)), field("الحالة", sel("status", COLS.map((c) => [c, X.STATUS[c]]), v.status))),
    field("ما الناقص لإنهاء العمل؟ (معلومات أو ملفات مطلوبة)", h("textarea", { name: "waiting", rows: 2, maxlength: 1000, text: v.waiting_for || "" }), "«متأخرة» تُحسب تلقائيًا من موعد التسليم."),
    err, h("div", { class: "form-actions" }, !isNew ? btn("حذف المهمة", "ghost-danger sm", async () => {
      if (!(await confirmBox(`حذف المهمة «${t.title}» وكل سجلها وملفاتها؟`, "حذف", true))) return;
      run(async () => {
        const files = await DB.select("task_items", `select=storage_path&task_id=eq.${t.id}`);
        await DB.remove("tasks", t.id);
        for (const fl of files) if (fl.storage_path) { try { await DB.removeStaffFile(fl.storage_path); } catch (_) { /* تجاهل */ } }
        S.tasks = S.tasks.filter((x) => x.id !== t.id); closeModal(); redraw(); toast("حُذفت المهمة.");
      });
    }) : null, btn("إلغاء", "plain sm", closeModal), h("button", { class: "btn sm", type: "submit", text: isNew ? "إنشاء المهمة" : "حفظ" })));

    const body = h("div", { class: "tmodal" });
    body.append(sec("تفاصيل المهمة", f));
    if (isNew) { openModal(preset && preset.order_id ? "مهمة من طلب" : "مهمة جديدة", body, true); return; }

    const slot = h("div", { class: "tchildren" }, h("p", { class: "muted", text: "جارٍ تحميل السجل والمرفقات…" }));
    const isCyber = roleOf(t) === "cyber";
    async function reload() {
      try {
        const [items, updates, findings] = await Promise.all([
          DB.select("task_items", `select=*&task_id=eq.${t.id}&order=created_at.asc`),
          DB.select("task_updates", `select=*&task_id=eq.${t.id}&order=created_at.asc`),
          isCyber ? DB.select("task_findings", `select=*&task_id=eq.${t.id}&order=created_at.asc`) : Promise.resolve([])]);
        slot.replaceChildren(...[itemsBlock(t, items, reload), isCyber ? findingsBlock(t, findings, reload) : null, replyBlock(t), historyBlock(t, updates, reload)].filter(Boolean));
      } catch (e) {
        if (e && e.status === 401) { C().act(async () => { throw e; }); return; }
        slot.replaceChildren(note("تعذّر تحميل السجل والمرفقات: " + (e.message || ""), "bad"), btn("إعادة المحاولة", "plain sm", reload));
      }
    }
    /* بعد مراجعة أو تفويض: حدّث القائمة وأعد فتح المهمة */
    const refresh = async () => { const fresh = await DB.select("tasks", `select=*&id=eq.${t.id}`); if (fresh[0]) Object.assign(t, fresh[0]); redraw(); X.openTask(t); };
    body.prepend(...[t.order_id ? orderBlock(t) : null, reviewBlock(t, refresh), isCyber ? authBlock(t, refresh) : null].filter(Boolean));
    body.append(slot);
    openModal("المهمة", body, true);
    reload();
  };

  /* ───────────── تحويل طلب إلى مهمة ───────────── */
  X.openConvert = (o) => {
    const { h, S, DB, field, sel, btn, openModal, closeModal, toast, redraw } = C();
    if (!S.office.ready) { toast("ميزة المهام غير مفعّلة: شغّل قسم مركز الموظفين من schema.sql أولًا.", true); return; }
    const suggested = X.suggestRole(o.service), sugEmp = S.employees.find((e) => e.role_key === suggested);
    const existing = S.tasks.filter((t) => t.order_id === o.id);
    const err = h("p", { class: "form-err", role: "alert" });
    const f = h("form", { novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const title = f.elements.title.value.trim().slice(0, 160);
      if (!title) { err.textContent = "اكتب عنوان المهمة."; return; }
      run(async () => {
        const r = await DB.insert("tasks", { title, description: f.elements.description.value.trim().slice(0, 4000), order_id: o.id, employee_id: f.elements.emp.value || null,
          due_date: f.elements.due.value || null, priority: f.elements.pri.value, status: "new" });
        S.tasks.unshift(r); closeModal(); redraw();
        toast(o.status === "new" ? "أُنشئت المهمة. الطلب ما زال «جديدًا»: اضغط «قبول» إن أردت إنشاء مشروع له." : "أُنشئت المهمة وربطت بالطلب.");
        X.openTask(r);
      });
    } },
    existing.length ? h("p", { class: "tnote warn", text: `لهذا الطلب ${existing.length} مهمة مرتبطة بالفعل؛ ستُضاف مهمة أخرى.` }) : null,
    h("p", { class: "tnote muted", text: "ينتقل نص الطلب (الخدمة والتفاصيل) إلى المهمة. بيانات الاتصال بالزبون لا تُنسخ وتبقى في الطلب الأصلي." }),
    field("عنوان المهمة", h("input", { name: "title", required: true, maxlength: 160, value: ("طلب: " + o.service).slice(0, 160) })),
    field("الوصف (من الطلب)", h("textarea", { name: "description", rows: 4, maxlength: 4000, text: o.details || "" })),
    field("إسناد إلى", sel("emp", empOpts("— اختر لاحقًا —"), sugEmp ? sugEmp.id : ""),
      sugEmp ? `اقتراح تلقائي حسب نوع الخدمة: ${sugEmp.title}. القرار النهائي لك.` : "لا يوجد اقتراح تلقائي واضح لهذه الخدمة؛ اختر القسم المناسب."),
    h("div", { class: "two" }, field("موعد التسليم", h("input", { name: "due", type: "date" })), field("الأولوية", sel("pri", Object.entries(X.PRIORITY), "medium"))),
    err, h("div", { class: "form-actions" }, btn("إلغاء", "plain", closeModal), h("button", { class: "btn", type: "submit", text: "إنشاء المهمة" })));
    openModal("تحويل الطلب إلى مهمة", f);
  };

  /* ───────────── إضافات بطاقة الطلب في تبويب الطلبيات ───────────── */
  X.orderTasks = (o, buttons) => {
    const { h, S, btn } = C();
    if (!S.office || !S.office.ready) return null;
    const mine = S.tasks.filter((t) => t.order_id === o.id);
    if (o.status !== "rejected") buttons.push(btn(mine.length ? "مهمة أخرى" : "تحويل إلى مهمة", "plain sm", () => X.openConvert(o)));
    if (!mine.length) return null;
    return h("div", { class: "otasks" }, mine.map((t) => {
      const e = empOf(t.employee_id), st = X.effStatus(t);
      return h("button", { type: "button", class: "chip-btn otask " + (X.STATUS_CHIP[st] || ""), onclick: () => X.openTask(t), text: `${e ? X.empNo(e.role_key) + " · " + e.title : "غير مُسنَدة"} · ${X.STATUS[st]}` });
    }));
  };
})();
