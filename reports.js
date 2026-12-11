"use strict";
/* مركز الموظفين — لوحة المالك والتقارير اليومية/الأسبوعية.
   كل الأرقام تُحسب من المهام المسجّلة فعلًا في القاعدة؛ لا شيء مُدخَل يدويًا ولا أرقام تجريبية. */
(() => {
  const X = window.AGX;
  const C = () => X.ctx;

  X.empLabel = (e) => (!e ? "غير مُسنَدة" : `${X.empNo(e.role_key)} · ${e.name ? `${e.title} (${e.name})` : e.title}`);

  /* ───────────── حساب التقرير (دالة نقية قابلة للاختبار) ───────────── */
  X.buildReport = (tasks, employees, from, to, today) => {
    const inRange = (iso) => { if (!iso) return false; const d = X.dayOf(iso); return d >= from && d <= to; };
    const open = tasks.filter(X.isOpen);
    const byDue = (a, b) => String(a.due_date || "9999").localeCompare(String(b.due_date || "9999"));
    const completed = tasks.filter((t) => t.status === "completed" && inRange(t.completed_at));
    const created = tasks.filter((t) => inRange(t.created_at));
    const overdue = open.filter((t) => X.isOverdue(t, today)).sort(byDue);
    const waiting = open.filter((t) => t.status === "waiting_info");
    const review = open.filter((t) => t.status === "in_review");
    const upcoming = open.filter((t) => t.due_date && t.due_date >= today && t.due_date <= X.addDays(today, 7)).sort(byDue);
    const unassigned = open.filter((t) => !t.employee_id);
    const rows = employees.map((e) => {
      const mine = tasks.filter((t) => t.employee_id === e.id);
      return { employee: e, open: mine.filter(X.isOpen).length, completed: completed.filter((t) => t.employee_id === e.id).length,
        overdue: overdue.filter((t) => t.employee_id === e.id).length, waiting: waiting.filter((t) => t.employee_id === e.id).length,
        review: review.filter((t) => t.employee_id === e.id).length };
    });
    return { from, to, today, open, completed, created, overdue, waiting, review, upcoming, unassigned, rows };
  };

  X.reportText = (rep, label, employees) => {
    const emp = (t) => X.empLabel(employees.find((e) => e.id === t.employee_id));
    const line = (t) => `• ${t.title} — ${emp(t)}`;
    const sec = (title, list, extra) => `\n${title} (${list.length}):\n` + (list.length ? list.map((t) => line(t) + (extra ? extra(t) : "")).join("\n") : "—");
    return [`تقرير AG Studio — ${label}`, `الفترة: ${rep.from === rep.to ? rep.from : rep.from + " إلى " + rep.to}`,
      sec("المنجز في الفترة", rep.completed), sec("أُنشئت في الفترة", rep.created),
      sec("المتأخرة", rep.overdue, (t) => ` (الاستحقاق ${t.due_date})`),
      sec("المعوّقات — بانتظار معلومات", rep.waiting, (t) => (t.waiting_for ? `: ${t.waiting_for}` : "")),
      sec("بانتظار مراجعة المالك", rep.review), sec("مواعيد خلال 7 أيام", rep.upcoming, (t) => ` (${t.due_date})`),
      "\nحسب الموظف:", ...rep.rows.map((r) => `- ${r.employee.title}${r.employee.name ? " (" + r.employee.name + ")" : ""}: مفتوحة ${r.open}، منجزة ${r.completed}، متأخرة ${r.overdue}`),
      "\n(أُعدّ آليًا من البيانات المسجّلة في النظام.)"].join("\n");
  };

  /* ───────────── مكوّنات العرض ───────────── */
  function kpi(label, value, cls, href, onclick) {
    const { h } = C();
    const body = [h("small", { text: label }), h("strong", { text: String(value) })];
    return href ? h("a", { class: "card kpi kpi-link " + (cls || ""), href, onclick }, body) : h("div", { class: "card kpi " + (cls || "") }, body);
  }

  X.renderKpis = (root, opts) => {
    const { h, S, UI, rv } = C();
    const tasks = S.tasks, today = X.today();
    const open = tasks.filter(X.isOpen), overdue = open.filter((t) => X.isOverdue(t, today));
    const go = (patch) => () => { UI.tk = Object.assign({ status: "all", emp: "all", pri: "all", when: "all", q: "", view: (UI.tk && UI.tk.view) || "list" }, patch); };
    const newOrders = S.orders.filter((o) => o.status === "new").length;
    const grid = h("div", { class: "kpis k6" },
      kpi("طلبات جديدة بانتظار المراجعة", newOrders, newOrders ? "hotk" : "", "#orders"),
      kpi("مهام مفتوحة", open.length, "", "#tasks", go({})),
      kpi("بانتظار مراجعتك", open.filter((t) => t.status === "in_review").length, "revk", "#tasks", go({ status: "in_review" })),
      kpi("متأخرة", overdue.length, overdue.length ? "neg" : "", "#tasks", go({ status: "overdue" })),
      kpi("بانتظار معلومات", open.filter((t) => t.status === "waiting_info").length, "", "#tasks", go({ status: "waiting_info" })),
      kpi("مكتملة", tasks.length - open.length, "pos", "#tasks", go({ status: "completed" })));
    root.append(rv ? rv(grid, 0) : grid);
  };

  /* قوائم صغيرة قابلة لإعادة الاستخدام */
  const taskLine = (t) => {
    const { h, S } = C();
    const e = S.employees.find((x) => x.id === t.employee_id), st = X.effStatus(t);
    return h("li", { class: "tl" },
      h("button", { type: "button", class: "link", onclick: () => X.openTask(t), text: t.title }),
      h("span", { class: "chip " + (X.STATUS_CHIP[st] || ""), text: X.STATUS[st] }),
      h("span", { class: "muted", text: `${X.empLabel(e)}${t.due_date ? " · " + t.due_date : ""}` }));
  };
  const taskList = (list, emptyText, max) => {
    const { h, empty } = C();
    if (!list.length) return empty(emptyText);
    const ul = h("ul", { class: "tlist" }, list.slice(0, max || 8).map(taskLine));
    if (list.length > (max || 8)) ul.append(h("li", { class: "muted", text: `…و${list.length - (max || 8)} أخرى` }));
    return ul;
  };

  /* لوحة المالك: طلبات تنتظر القرار، طلبات حُوّلت لمهام، مواعيد قريبة */
  X.renderDashboard = (root) => {
    const { h, S, btn, rv, empty, localDay, fmtDate, fmtTime } = C();
    X.renderKpis(root);
    const today = X.today();
    const newOrders = S.orders.filter((o) => o.status === "new");
    const box1 = h("section", { class: "card dash" }, h("h3", { text: "طلبات جديدة بانتظار المراجعة" }));
    if (!newOrders.length) box1.append(empty("لا توجد طلبات جديدة الآن."));
    else {
      const ul = h("ul", { class: "tlist" });
      newOrders.slice(0, 6).forEach((o) => ul.append(h("li", { class: "tl" },
        h("span", { class: "chip navy", text: o.service }), h("span", { text: o.name }),
        h("span", { class: "muted", text: `${fmtTime(o.created_at)} · ${fmtDate(localDay(o.created_at))}` }),
        S.tasks.some((t) => t.order_id === o.id) ? h("span", { class: "chip good", text: "لها مهمة" }) : btn("تحويل إلى مهمة", "sm", () => X.openConvert(o)))));
      box1.append(ul, h("a", { class: "btn plain sm", href: "#orders", text: "كل الطلبات" }));
    }
    const conv = S.tasks.filter((t) => t.order_id).slice(0, 8);
    const box2 = h("section", { class: "card dash" }, h("h3", { text: "طلبات حُوّلت إلى مهام ومن يتولاها" }));
    if (!conv.length) box2.append(empty("لم تُحوَّل أي طلبات إلى مهام بعد."));
    else {
      box2.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" },
        h("thead", {}, h("tr", {}, ["الطلب", "المهمة", "المسؤول", "الحالة"].map((x) => h("th", { text: x })))),
        h("tbody", {}, conv.map((t) => {
          const o = S.orders.find((x) => x.id === t.order_id), e = S.employees.find((x) => x.id === t.employee_id), st = X.effStatus(t);
          return h("tr", {}, h("td", { text: o ? o.service : "(طلب محذوف)" }),
            h("td", {}, h("button", { type: "button", class: "link", onclick: () => X.openTask(t), text: t.title })),
            h("td", { text: X.empLabel(e) }), h("td", {}, h("span", { class: "chip " + (X.STATUS_CHIP[st] || ""), text: X.STATUS[st] })));
        })))));
    }
    const open = S.tasks.filter(X.isOpen);
    const soon = open.filter((t) => t.due_date && t.due_date <= X.addDays(today, 7)).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
    const box3 = h("section", { class: "card dash" }, h("h3", { text: "مواعيد قريبة ومتأخرة (حتى 7 أيام)" }), taskList(soon, "لا مواعيد قريبة.", 8));
    root.append(h("div", { class: "dash-grid" }, [box1, box2, box3].map((b, i) => rv(b, i + 1))));
  };

  /* ───────────── تبويب التقارير ───────────── */
  X.renderReports = (root) => {
    const { h, S, UI, head, btn, rv, toast } = C();
    root.append(head("التقارير"));
    if (!S.office.ready) { X.officeNotice(root); return; }
    UI.rp = UI.rp || "day";
    const today = X.today();
    const kinds = [["day", "اليوم"], ["week", "آخر 7 أيام"]];
    root.append(h("div", { class: "chips" }, kinds.map(([k, t]) => h("button", { type: "button", class: "chip-btn", "aria-pressed": UI.rp === k ? "true" : "false",
      onclick: () => { UI.rp = k; C().redraw(); } }, t))));
    const from = UI.rp === "day" ? today : X.addDays(today, -6);
    const rep = X.buildReport(S.tasks, S.employees, from, today, today);
    const label = UI.rp === "day" ? "ملخص يومي" : "ملخص أسبوعي";
    root.append(rv(h("p", { class: "muted rp-note", text: "أُعدّ هذا التقرير آليًا من المهام المسجّلة في النظام فقط؛ لا يتضمن أي بيانات غير مسجّلة." }), 0));
    const k = h("div", { class: "kpis" });
    [["أُنشئت", rep.created.length, ""], ["أُنجزت", rep.completed.length, "pos"], ["متأخرة الآن", rep.overdue.length, rep.overdue.length ? "neg" : ""],
      ["معوّقات (بانتظار معلومات)", rep.waiting.length, ""], ["بانتظار المراجعة", rep.review.length, ""]]
      .forEach(([l, v, c], i) => k.append(rv(h("div", { class: "card kpi " + c }, h("small", { text: l }), h("strong", { text: String(v) })), i)));
    root.append(k);
    const sect = (title, list, empt) => rv(h("section", { class: "card dash" }, h("h3", { text: `${title} (${list.length})` }), taskList(list, empt, 12)), 2);
    root.append(h("div", { class: "dash-grid" }, [
      sect("المنجز في الفترة", rep.completed, "لا مهام مكتملة في هذه الفترة."),
      sect("المتأخرة", rep.overdue, "لا مهام متأخرة."),
      sect("المعوّقات: بانتظار معلومات", rep.waiting, "لا معوّقات مسجّلة."),
      sect("بانتظار مراجعة المالك", rep.review, "لا شيء ينتظر المراجعة."),
      sect("مواعيد خلال 7 أيام", rep.upcoming, "لا مواعيد قريبة.")]));
    root.append(h("h3", { text: "حسب الموظف" }));
    if (!rep.rows.length) { root.append(C().empty("لا موظفين مسجّلين.")); }
    else root.append(rv(h("div", { class: "card" }, h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ["الدور", "مفتوحة", "منجزة في الفترة", "متأخرة", "بانتظار معلومات", "قيد المراجعة"].map((x) => h("th", { text: x })))),
      h("tbody", {}, rep.rows.map((r) => h("tr", {},
        h("td", { text: X.empLabel(r.employee) }), h("td", { text: String(r.open) }), h("td", { text: String(r.completed) }),
        h("td", {}, r.overdue ? h("span", { class: "chip bad", text: String(r.overdue) }) : "0"), h("td", { text: String(r.waiting) }), h("td", { text: String(r.review) }))))))), 3));
    if (rep.unassigned.length) root.append(h("p", { class: "muted", text: `${rep.unassigned.length} مهمة مفتوحة بلا مسؤول.` }));
    root.append(h("div", { class: "form-actions" }, btn("نسخ التقرير نصًا", "plain", async () => {
      try { await navigator.clipboard.writeText(X.reportText(rep, label, S.employees)); toast("نُسخ التقرير."); }
      catch (_) { toast("تعذّر النسخ تلقائيًا.", true); }
    })));
  };

  X.taskList = taskList;
})();
