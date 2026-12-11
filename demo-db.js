/* قاعدة بيانات تجريبية داخل الصفحة (في الذاكرة فقط) — لمعاينة لوحة الإدارة قبل ربط Supabase.
   لا شبكة، لا تخزين: كل شيء يُمسح عند تحديث الصفحة. تُستخدم من admin-demo.html فقط. */
(function () {
  "use strict";
  const DAY = 864e5, now = Date.now();
  const ago = (d) => new Date(now - d * DAY).toISOString();
  const dd = (d) => ago(d).slice(0, 10);
  let seq = 0;
  const id = () => "00000000-0000-4000-8000-" + String(++seq).padStart(12, "0");

  const db = { orders: [], projects: [], payments: [], expenses: [], invoices: [], menus: [],
    employees: [], tasks: [], task_updates: [], task_items: [], task_findings: [], reference_files: [] };
  /* الأدوار السبعة فقط (إعدادات لا بيانات أشخاص)، كما تزرعها الميجريشن؛ بلا مهام ولا أسماء */
  [["owner", "المالك / المدير"], ["web", "تطوير وإدارة المواقع"], ["cyber", "الأمن السيبراني"], ["ops", "العمليات والإدارة"],
   ["price_lists", "قوائم الأسعار"], ["hr", "الموارد البشرية"], ["students", "مشاريع الطلاب"]].forEach(([k, t]) =>
    db.employees.push({ id: "00000000-0000-4000-9000-" + String(db.employees.length + 1).padStart(12, "0"), created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(), role_key: k, title: t, name: "", summary: "", duties: "", policy: "" }));
  let rcpt = 0, inv = 0;

  const order = (o) => { const r = Object.assign({ id: id(), details: "", source: "site", status: "new", created_at: ago(0) }, o); db.orders.push(r); return r; };
  const project = (o) => { const r = Object.assign({ id: id(), order_id: null, client_phone: "", price: null, currency: "LYD", stage: 1, notes: "", started_at: dd(0), delivered_at: null, created_at: ago(0) }, o); db.projects.push(r); return r; };
  const pay = (p, phase, amount, method, d, note) => db.payments.push({ id: id(), receipt_no: ++rcpt, project_id: p.id, phase, amount, method, paid_at: dd(d), note: note || "", created_at: ago(d) });
  const exp = (title, amount, category, d, p) => db.expenses.push({ id: id(), title, amount, currency: "LYD", category, spent_at: dd(d), project_id: p ? p.id : null, created_at: ago(d) });

  /* طلبات جديدة */
  order({ name: "محمد الشريف", phone: "0912345678", service: "متجر إلكتروني", details: "أبي متجر لبيع الملابس الرجالية، مع دفع عند الاستلام وربط مع شركة توصيل.", source: "site", created_at: ago(0.1) });
  order({ name: "سلمى بن عمران", phone: "0925551234", service: "موقع تعريفي", details: "موقع لعيادة أسنان فيه مواعيد وصور قبل وبعد.", source: "whatsapp", created_at: ago(0.5) });
  order({ name: "أحمد الزروق", phone: "0941112233", service: "تصميم هوية", details: "شعار وألوان وبطاقات لمقهى جديد في طرابلس.", source: "site", created_at: ago(1.2) });
  order({ name: "زبون تجريبي", phone: "0910000000", service: "أخرى", details: "طلب سبق رفضه (للعرض فقط).", source: "site", status: "rejected", created_at: ago(9) });

  /* مشاريع بمراحل مختلفة */
  const o1 = order({ name: "عبدالله المصراتي", phone: "0913334455", service: "متجر إلكتروني", details: "متجر عطور.", status: "accepted", created_at: ago(30) });
  const p1 = project({ order_id: o1.id, client_name: o1.name, client_phone: o1.phone, title: "متجر عطور إلكتروني", price: 3000, stage: 4, started_at: dd(28), delivered_at: dd(3), created_at: ago(30) });
  pay(p1, 1, 500, "cash", 28); pay(p1, 2, 1500, "transfer", 18, "حوالة 7781"); pay(p1, 3, 1000, "cash", 4);

  const o2 = order({ name: "نور الهدى", phone: "0926667788", service: "موقع تعريفي", details: "موقع مكتب محاماة.", status: "accepted", created_at: ago(14) });
  const p2 = project({ order_id: o2.id, client_name: o2.name, client_phone: o2.phone, title: "موقع مكتب محاماة", price: 1800, stage: 3, started_at: dd(12), created_at: ago(14) });
  pay(p2, 1, 300, "cash", 12); pay(p2, 2, 900, "transfer", 7, "حوالة 8120");

  const o3 = order({ name: "يوسف القذافي", phone: "0917778899", service: "متجر إلكتروني", details: "متجر إلكترونيات.", status: "accepted", created_at: ago(6) });
  const p3 = project({ order_id: o3.id, client_name: o3.name, client_phone: o3.phone, title: "متجر إلكترونيات", price: 4200, stage: 2, started_at: dd(5), created_at: ago(6) });
  pay(p3, 1, 600, "cash", 5);

  const o4 = order({ name: "هبة الورفلي", phone: "0928889900", service: "تصميم هوية", details: "هوية بصرية لمخبز.", status: "accepted", created_at: ago(2) });
  project({ order_id: o4.id, client_name: o4.name, client_phone: o4.phone, title: "هوية بصرية لمخبز", price: null, stage: 1, started_at: dd(1), created_at: ago(2), notes: "بانتظار الاتفاق على السعر" });

  /* مصروفات */
  exp("استضافة ودومين", 120, "hosting", 20, p1);
  exp("خط الإنترنت", 90, "other", 10);
  exp("اشتراك أدوات التصميم", 65, "tools", 6, p3);

  /* حوالات قوائم الزبائن */
  const menu = (o) => db.menus.push(Object.assign({ id: id(), created_at: ago(0), slug: "demo", title: "", customer_name: "", phone: "", status: "pending", claims: 1, claimed_at: ago(0.05), decided_at: null, amount: null, paid_at: null, data: [{ name: "قهوة", items: [{ name: "إسبريسو", price: "3", desc: "" }] }], lang: "ar", currency: "LYD" }, o));
  menu({ slug: "nakheel-cafe", title: "مقهى النخيل", customer_name: "سالم", phone: "0911112222" });
  menu({ slug: "burj-grill", title: "مشويات البرج", customer_name: "ليلى", phone: "0923334444", status: "pending", claims: 2 });
  menu({ slug: "old-bakery", title: "مخبز الأمل", customer_name: "علي", phone: "0945556666", status: "paid", amount: 100, paid_at: ago(3) });

  /* فواتير جاهزة */
  const mkInv = (kind, p, d) => { db.invoices.push({ id: id(), number: "AG-" + String(new Date().getFullYear()).slice(2) + "-" + String(++inv).padStart(4, "0"), kind, project_id: p.id, data: {}, created_at: ago(d) }); };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const titleOf = (eid) => { const e = db.employees.find((x) => x.id === eid); return e ? e.title : ""; };
  const log = (task_id, kind, from_value, to_value) => db.task_updates.unshift({ id: id(), created_at: new Date().toISOString(), task_id, for_employee_id: null, kind, from_value: String(from_value || ""), to_value: String(to_value || ""), note: "" });
  const gate = (t) => {
    const e = db.employees.find((x) => x.id === t.employee_id);
    if (e && e.role_key === "cyber" && ["in_progress", "in_review", "completed"].includes(t.status) && (!t.auth_confirmed_at || !String(t.auth_scope).trim())) throw new Error("authorization_required");
  };
  const wait = () => new Promise((r) => setTimeout(r, 120));
  let authed = false;
  const TABLES = Object.keys(db);
  const must = () => { if (!authed) throw new Error("غير مصرّح"); };

  window.AGDB = {
    configured: true,
    demo: true,
    hasSession: () => authed,
    async restore() { return false; },
    async signIn(email, password) {
      await wait();
      if (password !== "demo") throw new Error("رمز الدخول التجريبي هو: demo");
      authed = true;
    },
    async signOut() { authed = false; },
    async isAdmin() { await wait(); return authed; },
    async select(table, query) {
      must(); await wait();
      if (!db[table]) throw Object.assign(new Error("relation not found"), { status: 404 });
      let rows = clone(db[table]);
      /* دعم مرشّحات col=eq.value البسيطة فقط */
      String(query || "").split("&").forEach((p) => { const m = /^([a-z_]+)=eq\.(.+)$/.exec(p); if (m) rows = rows.filter((r) => String(r[m[1]]) === m[2]); });
      return rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },
    async insert(table, row) {
      must(); await wait();
      const r = Object.assign({ id: id(), created_at: new Date().toISOString() }, row);
      if (table === "payments") { r.receipt_no = ++rcpt; r.note = r.note || ""; }
      if (table === "invoices") r.number = "AG-" + String(new Date().getFullYear()).slice(2) + "-" + String(++inv).padStart(4, "0");
      if (table === "projects") Object.assign(r, { stage: 1, currency: "LYD", notes: "", client_phone: "", price: null, delivered_at: null }, row);
      if (table === "tasks") {
        Object.assign(r, { description: "", order_id: null, project_id: null, employee_id: null, due_date: null, priority: "medium", status: "new", waiting_for: "",
          review_note: "", reply_draft: "", completed_at: null, auth_confirmed_at: null, auth_scope: "", auth_note: "", updated_at: r.created_at }, row);
        gate(r);
      }
      if (table === "task_items") Object.assign(r, { url: "", storage_path: "", file_name: "", mime: "", size_bytes: null, due_date: null, done: false, note: "" }, row);
      if (table === "task_findings") Object.assign(r, { description: "", recommendation: "", severity: "medium", remediation: "open", updated_at: r.created_at }, row);
      if (table === "task_updates") Object.assign(r, { for_employee_id: null, from_value: "", to_value: "", note: "" }, row);
      if (table === "reference_files") Object.assign(r, { description: "", kind: "other", role_keys: [], customer_data: false, file_name: "", mime: "", size_bytes: null }, row);
      db[table].unshift(r);
      if (table === "tasks") log(r.id, "created", "", r.title);
      return clone(r);
    },
    async update(table, rid, patch) {
      must(); await wait();
      const r = db[table].find((x) => x.id === rid);
      if (!r) throw new Error("لم يتم التعديل (لا صلاحية أو السجل غير موجود).");
      const before = Object.assign({}, r);
      Object.assign(r, patch);
      if (table === "tasks") {
        try { gate(r); } catch (e) { Object.assign(r, before); throw e; }
        r.updated_at = new Date().toISOString();
        r.completed_at = r.status === "completed" ? (before.completed_at || r.updated_at) : null;
        ["status", "priority", "title"].forEach((k) => { if (before[k] !== r[k]) log(r.id, k, before[k], r[k]); });
        if (before.due_date !== r.due_date) log(r.id, "due", before.due_date || "", r.due_date || "");
        if (before.employee_id !== r.employee_id) log(r.id, "assignee", titleOf(before.employee_id), titleOf(r.employee_id));
      }
      return clone(r);
    },
    /* نسخة مبسّطة من دوال قاعدة البيانات: السجل التلقائي + بوابة تفويض الأمن السيبراني + مراجعة المالك */
    async rpc(fn, a) {
      must(); await wait();
      if (fn !== "review_task") throw new Error("دالة غير معروفة");
      const t = db.tasks.find((x) => x.id === a.p_id);
      if (!t) throw new Error("not_found");
      if (t.status !== "in_review") throw new Error("not_in_review");
      const n = String(a.p_note || "").trim();
      if (a.p_decision === "revise" && !n) throw new Error("note_required");
      const before = t.status;
      t.status = a.p_decision === "approve" ? "completed" : "in_progress"; t.review_note = n;
      t.completed_at = t.status === "completed" ? new Date().toISOString() : null; t.updated_at = new Date().toISOString();
      log(t.id, "status", before, t.status);
      db.task_updates.unshift({ id: id(), created_at: new Date().toISOString(), task_id: t.id, for_employee_id: null, kind: "review", from_value: "", to_value: a.p_decision, note: n });
      return { ok: true, status: t.status };
    },
    async uploadStaffFile() { throw new Error("رفع الملفات غير متاح في العرض التجريبي."); },
    async signStaffFile() { throw new Error("تنزيل الملفات غير متاح في العرض التجريبي."); },
    async removeStaffFile() { /* لا شيء */ },
    async remove(table, rid) {
      must(); await wait();
      db[table] = db[table].filter((x) => x.id !== rid);
      if (table === "projects") db.payments = db.payments.filter((x) => x.project_id !== rid);
    },
    async placeOrder() { /* غير مستخدم في العرض التجريبي */ }
  };
  void TABLES;
})();
